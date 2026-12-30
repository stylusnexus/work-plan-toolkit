"""where-was-i / orient subcommand.

Two modes:

1. With a track name (`/work-plan orient ux-redesign`):
   Prints a tight ~15-line paste-ready block summarizing where the track stands.
   Header rule, priority + milestone + repo, track + local paths, last session
   timestamp + one-line summary, the next pick by issue number + title, up to 3
   issues behind it, current local-git state, and (if any) new related issues
   filed since last handoff.

2. With no track name (`/work-plan orient`):
   Snapshot of the current working directory — branch, ahead-of-upstream count,
   uncommitted file count, last 3 commits, modified files. Use this when you're
   working on something that doesn't yet belong to a track.

Add `--pick` to force the interactive track picker instead of cwd-snapshot mode.

No closed/merged dump — that's what the GitHub issue list is for.
"""
import json
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from typing import Optional

from lib.config import load_config, ConfigError
from lib.tracks import discover_tracks, find_track_by_name, parse_track_repo_arg, AmbiguousTrackError
from lib.prompts import prompt_input, parse_flags
from lib.github_state import fetch_issues, short_milestone
from lib.git_state import (
    parse_iso_timestamp,
    current_branch, uncommitted_file_count, commits_ahead,
    hot_issue_numbers,
)
from lib.in_progress import issue_in_progress
from lib.new_issues import build_slug_labels, find_new_issues_for_tracks


RULE_CHAR = "─"
RULE_WIDTH = 57


def _resume(hook: bool) -> int:
    """Session-start note. Always exits 0: a session must never fail on it."""
    try:
        from lib.config import DEFAULT_CONFIG_PATH
        from lib.resume_note import build_note
        if not DEFAULT_CONFIG_PATH.exists():  # loading would seed one
            return 0
        start = Path.cwd()
        if hook and not sys.stdin.isatty():
            raw = getattr(sys.stdin, "buffer", None)  # Claude Code sends UTF-8
            payload = json.loads((raw.read().decode("utf-8") if raw else sys.stdin.read()) or "{}")
            start = Path(payload.get("cwd") or start)
        note = build_note(load_config(), start)
        if note and hook:
            print(json.dumps({
                "systemMessage": "work-plan: resume note added to this session.",
                "hookSpecificOutput": {"hookEventName": "SessionStart",
                                       "additionalContext": note}}))
        elif note:
            encoding = sys.stdout.encoding or "utf-8"
            print(note.encode(encoding, "replace").decode(encoding))
    except Exception:
        pass
    return 0


def run(args: list[str]) -> int:
    if "--resume" in args:
        return _resume("--hook" in args)
    flags, positional = parse_flags(args, {"--pick", "--repo"})
    track_arg = positional[0] if positional else None
    repo_flag = flags.get("--repo") if flags.get("--repo") is not True else None

    # Resolve track name and repo qualifier from <track>@<repo> syntax
    track_name = track_arg
    repo_qualifier = repo_flag
    if track_arg:
        name_from_arg, repo_from_arg = parse_track_repo_arg(track_arg)
        track_name = name_from_arg
        if repo_from_arg:
            repo_qualifier = repo_from_arg

    try:
        cfg = load_config()
    except ConfigError as e:
        print(f"ERROR: {e}")
        return 1

    # Mode 1 (track named): orient on that track.
    # Mode 2 (--pick): interactive track picker (preserves old default behavior).
    # Mode 3 (no args, no flag): cwd snapshot.
    if not track_name and "--pick" not in flags:
        return _orient_cwd()

    tracks = discover_tracks(cfg)

    if not track_name:
        # --pick: interactive
        active = [t for t in tracks if t.has_frontmatter
                  and t.meta.get("status") in ("active", "in-progress", "blocked")]
        if not active:
            print("No active tracks.")
            return 1
        print("Active tracks:")
        for i, t in enumerate(active, 1):
            print(f"  [{i}] {t.name} ({t.meta.get('launch_priority','P3')})")
        choice = prompt_input("\nWhich track? (number or name):")
        if not choice:
            print("No selection. Cancelled.")
            return 1
        if choice.isdigit():
            idx = int(choice) - 1
            if not (0 <= idx < len(active)):
                print("Out of range.")
                return 1
            track = active[idx]
        else:
            try:
                track = find_track_by_name(choice, tracks, repo=repo_qualifier)
            except AmbiguousTrackError as e:
                print(str(e))
                return 1
            if not track:
                print(f"No track matching '{choice}'.")
                return 1
    else:
        try:
            track = find_track_by_name(track_name, tracks, repo=repo_qualifier)
        except AmbiguousTrackError as e:
            print(str(e))
            return 1
        if not track:
            print(f"No track matching '{track_name}'.")
            return 1

    return _orient_track(track)


def _orient_track(track) -> int:
    """Render the track paste-block (mode 1)."""
    slug = track.meta.get("track", track.name)
    priority = track.meta.get("launch_priority", "P3")
    milestone = track.meta.get("milestone_alignment", "—")
    repo = track.repo or "—"
    next_up = track.meta.get("next_up") or []
    last_handoff_iso = track.meta.get("last_handoff")

    issue_nums = track.meta.get("github", {}).get("issues") or []
    titles_by_num: dict[int, str] = {}
    states_by_num: dict[int, str] = {}
    milestones_by_num: dict[int, str] = {}
    inprog_by_num: dict = {}
    blocked_by_num: dict = {}
    if track.repo and next_up:
        wanted = next_up[:4]
        fetched = fetch_issues(track.repo, wanted)
        for i in fetched:
            titles_by_num[i["number"]] = i.get("title", "")
            states_by_num[i["number"]] = (i.get("state") or "").upper()
            milestones_by_num[i["number"]] = short_milestone(i.get("milestone"))
        hot = hot_issue_numbers(track.local_path) if track.local_path else set()
        manual_blockers = set(track.meta.get("blockers") or [])
        for i in fetched:
            inprog_by_num[i["number"]] = issue_in_progress(i, hot)
            disp = []
            for e in (i.get("blocked_by") or []):
                same = e.get("repo") == track.repo
                if same and e.get("number") in manual_blockers:
                    continue
                disp.append(f"#{e['number']}" if same else f"{e['repo']}#{e['number']}")
            if disp:
                blocked_by_num[i["number"]] = disp

    print(_top_rule(slug))
    print(f"Priority: {priority}  ·  Milestone: {milestone}  ·  Repo: {repo}")
    print(f"Track:  {track.path}")
    if track.local_path:
        print(f"Local:  {track.local_path}")
    print()

    last_ts, last_summary = _last_session_summary(track.body)
    if last_ts:
        print(f"Last session ({last_ts}):")
        print(f"  {last_summary}")
    else:
        print("Last session: (none yet)")
    print()

    if next_up:
        pick_num = next_up[0]
        pick_title = titles_by_num.get(pick_num, "")
        pick_suffix = _state_suffix(states_by_num.get(pick_num))
        pick_ms = _milestone_prefix(milestones_by_num.get(pick_num))
        print(f"Next pick: #{pick_num}  {pick_ms}{pick_title}{pick_suffix}"
              f"{_inprog_suffix(inprog_by_num.get(pick_num, False))}"
              f"{_blocked_suffix(blocked_by_num.get(pick_num))}".rstrip())
        if _is_closed(states_by_num.get(pick_num)):
            print(f"  ⚠  next_up:[0] has shipped — run `/work-plan handoff {slug}` to rotate")
        rest = next_up[1:4]
        if rest:
            print()
            print("Behind it:")
            for num in rest:
                title = titles_by_num.get(num, "")
                suffix = _state_suffix(states_by_num.get(num))
                ms = _milestone_prefix(milestones_by_num.get(num))
                print(f"  #{num}  {ms}{title}{suffix}"
                      f"{_inprog_suffix(inprog_by_num.get(num, False))}"
                      f"{_blocked_suffix(blocked_by_num.get(num))}".rstrip())
    else:
        print("Next pick: (none set — run `/work-plan handoff` to set one)")

    if track.local_path:
        cur = current_branch(track.local_path)
        if cur:
            ahead = commits_ahead(cur, "dev", track.local_path)
            uc = uncommitted_file_count(track.local_path)
            print()
            print(f"Local: on {cur} ({ahead} ahead of dev, {uc} uncommitted)")

    new_unlisted = _new_issues_since_handoff(track, last_handoff_iso, slug, issue_nums)
    if new_unlisted:
        print()
        print(f"New issues since last handoff ({len(new_unlisted)}):")
        for i in new_unlisted[:6]:
            print(f"  #{i['number']}  {i['title']}")

    print(_bottom_rule())
    return 0


def _orient_cwd() -> int:
    """Render the cwd snapshot (mode 3) — for non-track-bound work."""
    cwd = Path.cwd()
    if not _is_git_repo(cwd):
        print("ERROR: not inside a git repository.")
        print("       cwd-snapshot mode of orient needs git state to display.")
        print("       Use `/work-plan orient <track>` for a track paste-block instead,")
        print("       or `/work-plan orient --pick` for the interactive track picker.")
        return 1

    branch = _git(["rev-parse", "--abbrev-ref", "HEAD"], cwd)
    upstream, ahead = _ahead_of_upstream(cwd)
    modified = _modified_files(cwd)
    commits = _recent_commits(cwd, n=3)
    now = datetime.now().strftime("%Y-%m-%d %H:%M")

    print(_top_rule("current directory"))
    print(f"Path:   {cwd}")
    if upstream:
        print(f"Branch: {branch}  ({ahead} ahead of {upstream}, {len(modified)} uncommitted)")
    else:
        print(f"Branch: {branch}  (no upstream tracked, {len(modified)} uncommitted)")

    if commits:
        print()
        print("Last 3 commits:")
        for sha, msg in commits:
            print(f"  {sha} {msg}")

    if modified:
        print()
        print("Modified:")
        for entry in modified[:20]:
            print(f"  {entry}")
        if len(modified) > 20:
            print(f"  … and {len(modified) - 20} more")

    print()
    print(f"Snapshot: {now}")
    print(_bottom_rule())
    return 0


def _is_closed(state: Optional[str]) -> bool:
    return (state or "").upper() in ("CLOSED", "MERGED")


def _state_suffix(state: Optional[str]) -> str:
    return "  (closed)" if _is_closed(state) else ""


def _inprog_suffix(flag: bool) -> str:
    return "  ▶ in-progress" if flag else ""


def _blocked_suffix(disp: Optional[list]) -> str:
    return ("  ⊘ blocked by " + ", ".join(disp)) if disp else ""


def _milestone_prefix(ms: Optional[str]) -> str:
    return f"[{ms}] " if ms else ""


def _top_rule(slug: str) -> str:
    label = f" {slug} "
    left = RULE_CHAR * 3
    used = len(left) + len(label)
    right = RULE_CHAR * max(3, RULE_WIDTH - used)
    return f"{left}{label}{right}"


def _bottom_rule() -> str:
    return RULE_CHAR * RULE_WIDTH


def _last_session_summary(body: str) -> tuple[Optional[str], str]:
    """Return (timestamp, one-line summary) of the most recent session block."""
    if "### Session — " not in body:
        return (None, "")
    idx = body.rfind("### Session — ")
    rest = body[idx:]
    end = len(rest)
    for marker in ("\n### ", "\n## "):
        m = rest.find(marker, 1)
        if m != -1 and m < end:
            end = m
    block = rest[:end]

    lines = block.split("\n")
    header = lines[0]
    ts_match = re.match(r"### Session — (.+?)\s*$", header)
    ts = ts_match.group(1).strip() if ts_match else None

    summary = ""
    for line in lines[1:]:
        s = line.strip()
        if not s:
            continue
        if s.startswith("- "):
            s = s[2:].strip()
        summary = s
        break
    return (ts, summary)


def _new_issues_since_handoff(track, last_handoff_iso: Optional[str],
                              slug: str, listed_nums: list[int]) -> list[dict]:
    if not (track.repo and last_handoff_iso):
        return []
    try:
        last_dt = parse_iso_timestamp(last_handoff_iso)
    except ValueError:
        return []
    days = max(1, int((datetime.now() - last_dt).total_seconds() / 86400))
    slug_labels = build_slug_labels([track])
    new_map = find_new_issues_for_tracks(track.repo, [slug], slug_labels=slug_labels, since_days=days)
    listed = set(listed_nums)
    return [i for i in new_map.get(slug, []) if i["number"] not in listed]


# === Helpers for cwd-snapshot mode ===

def _is_git_repo(cwd: Path) -> bool:
    proc = subprocess.run(
        ["git", "rev-parse", "--is-inside-work-tree"],
        cwd=str(cwd), capture_output=True, text=True,
    )
    return proc.returncode == 0 and proc.stdout.strip() == "true"


def _git(args: list[str], cwd: Path) -> str:
    proc = subprocess.run(
        ["git", *args], cwd=str(cwd), capture_output=True, text=True,
    )
    return proc.stdout.strip() if proc.returncode == 0 else ""


def _ahead_of_upstream(cwd: Path) -> tuple[str, int]:
    upstream = _git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"], cwd)
    if not upstream:
        return ("", 0)
    ahead_str = _git(["rev-list", "--count", f"{upstream}..HEAD"], cwd)
    try:
        return (upstream, int(ahead_str or "0"))
    except ValueError:
        return (upstream, 0)


def _modified_files(cwd: Path) -> list[str]:
    out = _git(["status", "--porcelain"], cwd)
    if not out:
        return []
    return [line for line in out.split("\n") if line.strip()]


def _recent_commits(cwd: Path, n: int = 3) -> list[tuple[str, str]]:
    out = _git(["log", f"-{n}", "--pretty=format:%h %s"], cwd)
    if not out:
        return []
    pairs = []
    for line in out.split("\n"):
        if " " in line:
            sha, msg = line.split(" ", 1)
            pairs.append((sha, msg))
    return pairs
