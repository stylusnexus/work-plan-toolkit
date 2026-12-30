"""Last-seen repo visibility, so the resume note can read it without `gh`."""
import json
import os
import tempfile
import time
from pathlib import Path
from typing import Optional

MAX_AGE_SECONDS = 30 * 86400


def _path() -> Path:
    return Path.home() / ".claude" / "work-plan" / "cache" / "visibility.json"


def _load() -> dict:
    try:
        data = json.loads(_path().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def remember(seen: dict) -> None:
    """Save definite answers ({slug: 'PUBLIC'|'PRIVATE'|None}). Never raises."""
    known = {k: v for k, v in seen.items() if v}
    if not known:
        return
    try:
        data = _load()
        now = time.time()
        data.update({k.lower(): {"visibility": v, "at": now} for k, v in known.items()})
        path = _path()
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(data, handle)
        os.replace(tmp, path)
    except OSError:
        pass


def lookup(slug: Optional[str]) -> Optional[str]:
    """The saved visibility, or None when unknown or older than 30 days."""
    entry = _load().get((slug or "").lower())
    if not isinstance(entry, dict):
        return None
    try:
        if time.time() - float(entry["at"]) > MAX_AGE_SECONDS:
            return None
    except (KeyError, TypeError, ValueError):
        return None
    return entry.get("visibility")
