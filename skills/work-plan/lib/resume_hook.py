"""Add, find and remove the one SessionStart entry in Claude Code's settings."""
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

MATCHER = "startup|clear|compact"
ARGS = ["where-was-i", "--resume", "--hook"]
TIMEOUT = 10


class SettingsError(Exception):
    pass


def settings_path() -> Path:
    base = os.environ.get("CLAUDE_CONFIG_DIR")
    return (Path(base) if base else Path.home() / ".claude") / "settings.json"


def entry() -> dict:
    script = Path(__file__).resolve().parents[1] / "work_plan.py"
    return {"matcher": MATCHER, "hooks": [{
        "type": "command", "command": sys.executable,
        "args": [str(script), *ARGS], "timeout": TIMEOUT}]}


def _is_ours(hook) -> bool:
    args = hook.get("args") if isinstance(hook, dict) else None
    return isinstance(args, list) and all(a in args for a in ARGS)


def _is_unedited(group: dict) -> bool:
    """Ours as written. An upgrade may move python or the script, not rename them."""
    hooks = group.get("hooks")
    if set(group) != {"matcher", "hooks"} or group["matcher"] != MATCHER or len(hooks) != 1:
        return False
    hook = hooks[0]
    return (set(hook) == {"type", "command", "args", "timeout"}
            and hook["type"] == "command" and hook["timeout"] == TIMEOUT
            and hook["args"][1:] == ARGS
            and _basename(hook["command"]).startswith(("python", "pypy"))
            and _basename(hook["args"][0]) == "work_plan.py")


def _basename(value) -> str:
    return str(value).replace("\\", "/").rsplit("/", 1)[-1].lower()


def _read(path: Path) -> dict:
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8") or "{}")
    except (OSError, ValueError) as error:
        raise SettingsError(f"cannot read {path}: {error}. Nothing was changed.")
    hooks = data.get("hooks", {}) if isinstance(data, dict) else None
    if not isinstance(hooks, dict) or not isinstance(hooks.get("SessionStart", []), list):
        raise SettingsError(f"{path} has an unexpected shape. Nothing was changed.")
    return data


def _groups(data: dict) -> list:
    return data.get("hooks", {}).get("SessionStart", [])


def _ours(data: dict) -> list:
    return [g for g in _groups(data)
            if isinstance(g, dict) and isinstance(g.get("hooks"), list)
            and any(_is_ours(h) for h in g["hooks"])]


def state() -> str:
    """'off', 'on', 'stale' (points at a missing script) or 'edited'."""
    mine = _ours(_read(settings_path()))
    if not mine:
        return "off"
    if len(mine) > 1 or not _is_unedited(mine[0]):
        return "edited"
    hook = mine[0]["hooks"][0]
    return "on" if Path(hook["args"][0]).is_file() else "stale"


def _write(path: Path, data: dict, backup_suffix: str) -> None:
    try:
        payload = (json.dumps(data, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    except UnicodeEncodeError:
        raise SettingsError(f"{path} holds text that cannot be saved as UTF-8. "
                            "Nothing was changed.")
    # resolve() also follows a symlink whose target does not exist yet.
    target = path.resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    mode = 0o600
    if target.exists():
        shutil.copy2(target, target.with_name(target.name + backup_suffix))
        mode = target.stat().st_mode & 0o777
    fd, tmp = tempfile.mkstemp(dir=target.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(payload)
        os.chmod(tmp, mode)
        os.replace(tmp, target)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def enable() -> str:
    """'enabled', 'unchanged' or 'edited' (left alone)."""
    path = settings_path()
    data = _read(path)
    mine = _ours(data)
    if mine and (len(mine) > 1 or not _is_unedited(mine[0])):
        return "edited"
    wanted = entry()
    if mine == [wanted]:
        return "unchanged"
    kept = [g for g in _groups(data) if g not in mine]
    data.setdefault("hooks", {})["SessionStart"] = [*kept, wanted]
    _write(path, data, ".work-plan-backup")
    return "enabled"


def disable() -> str:
    """'disabled', 'off' or 'edited' (left alone)."""
    path = settings_path()
    data = _read(path)
    mine = _ours(data)
    if not mine:
        return "off"
    if len(mine) > 1 or not _is_unedited(mine[0]):
        return "edited"
    kept = [g for g in _groups(data) if g not in mine]
    if kept:
        data["hooks"]["SessionStart"] = kept
    else:
        del data["hooks"]["SessionStart"]
        if not data["hooks"]:
            del data["hooks"]
    _write(path, data, ".work-plan-backup-before-disable")
    return "disabled"
