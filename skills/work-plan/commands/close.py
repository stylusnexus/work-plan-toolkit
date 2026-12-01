"""close subcommand — non-interactive, flag-driven."""
import json
import shutil
from pathlib import Path

from lib import archive as archive_lib
from lib.config import load_config, ConfigError
from lib.tracks import discover_tracks, find_track_by_name, parse_track_repo_arg, AmbiguousTrackError
from lib.frontmatter import write_file
from lib.write_guard import needs_confirm, make_token, valid_token
from lib.prompts import parse_flags

VALID_STATES = {"shipped", "parked", "abandoned"}


def run(args: list[str]) -> int:
    # --confirm uses equals form: --confirm=<token>
    # --state and --note also use equals form: --state=shipped, --note=...
    # --repo uses equals form: --repo=<key>
    flags, positional = parse_flags(args, {"--state", "--note", "--confirm", "--repo"})

    if not positional:
        print("usage: work_plan.py close <track-name> --state=shipped|parked|abandoned [--note=<text>] [--confirm=<token>] [--repo=<key>]")
        return 2

    track_arg = positional[0]
    name_from_arg, repo_from_arg = parse_track_repo_arg(track_arg)
    track_name = name_from_arg
    repo_qualifier = repo_from_arg or (flags.get("--repo") if flags.get("--repo") is not True else None)

    # Validate --state (required)
    end_state = flags.get("--state")
    if not end_state or end_state not in VALID_STATES:
        if not end_state:
            print("ERROR: --state is required (shipped|parked|abandoned).")
        else:
            print(f"ERROR: --state={end_state!r} is not valid (allowed: abandoned, parked, shipped).")
        return 2

    try:
        cfg = load_config()
    except ConfigError as e:
        print(f"ERROR: {e}")
        return 1

    tracks = discover_tracks(cfg)
    try:
        track = find_track_by_name(track_name, tracks, repo=repo_qualifier)
    except AmbiguousTrackError as e:
        print(str(e))
        return 1
    if not track:
        print(f"No track matching '{track_name}'.")
        return 1

    # Public-repo confirm gate (the extension surfaces this as a modal).
    # Placed after track resolution but before any write/move.
    confirm = flags.get("--confirm")
    if track.repo and needs_confirm(track.repo, cfg) and not (
        isinstance(confirm, str) and valid_token(confirm, track.repo, track.name)
    ):
        print(json.dumps({
            "needs_confirm": True,
            "reason": (
                f"{track.repo} is PUBLIC (or visibility unknown); "
                f"closing '{track.name}' will be written there."
            ),
            "token": make_token(track.repo, track.name),
        }))
        return 0

    notes_root = Path(cfg["notes_root"])
    folder = track.path.parent
    archive_dir = folder / "archive" / end_state
    dest = archive_dir / track.path.name
    if end_state != "parked":
        # Tier root: notes_root for private tracks, else the shared `.work-plan/`
        # dir the track lives in. Refuse a symlinked path or a collision BEFORE
        # touching the file (no status change, nothing created); the track stays
        # exactly as it was. (#617)
        try:
            track.path.relative_to(notes_root)
            tier_root = notes_root
        except ValueError:
            tier_root = next((p for p in track.path.parents if p.name == ".work-plan"), folder)
        gate = archive_lib.check_move(tier_root, track.path, dest)
        if gate is not None:
            why = ("a path component is a symlink or leaves the tier root"
                   if gate == "unsafe" else "a file already exists at the destination")
            print(f"ERROR: '{track.name}' not closed: {why} ({dest}). "
                  f"The track file was left unchanged at {track.path}.")
            return 1

    # Apply state and optional wrap-up note.
    track.meta["status"] = end_state
    new_body = track.body
    note = flags.get("--note")
    if note and isinstance(note, str) and note.strip():
        new_body += f"\n\n## Wrap-up\n\n{note}\n"

    write_file(track.path, track.meta, new_body)

    if end_state == "parked":
        print(f"✓ '{track.name}' marked parked. Stays in place.")
        return 0

    archive_dir.mkdir(parents=True, exist_ok=True)
    shutil.move(str(track.path), str(dest))
    # Use relative path from tier root; fall back to absolute if outside notes_root
    try:
        display = dest.relative_to(notes_root)
    except ValueError:
        display = dest
    print(f"✓ '{track.name}' marked {end_state}, moved to {display}")
    if getattr(track, "tier", None) == "shared":
        print("  ↑ shared track — commit + push to share this archive with teammates.")
    return 0
