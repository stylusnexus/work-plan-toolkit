"""Discover tracks under notes_root and shared .work-plan/ dirs."""
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

from lib.frontmatter import parse_file
from lib.config import (
    resolve_github_for_folder,
    resolve_local_path_for_folder,
    is_valid_git_repo,
)
from lib.plan_worktree import shared_tier_dir
from lib.git_state import parse_iso_timestamp

_PRIORITY_RANK = {"P0": 0, "P1": 1, "P2": 2, "P3": 3}


def priority_rank(meta: dict) -> int:
    """Rank a track's launch_priority for ascending sort: P0<P1<P2<P3<anything.

    Unknown / missing values (e.g. "—" or absent) sort after all known ranks.
    """
    return _PRIORITY_RANK.get(meta.get("launch_priority"), len(_PRIORITY_RANK))


def recency_sort_key(meta: dict) -> float:
    """Sort key for last_touched recency (most recent first when sorted ascending).

    Returns the negative POSIX timestamp so that a plain ascending sort puts the
    most-recently-touched track first. Tracks with no (or unparseable)
    last_touched return +inf, sorting them LAST.
    """
    raw = meta.get("last_touched")
    if not raw:
        return float("inf")
    try:
        return -parse_iso_timestamp(raw).timestamp()
    except (ValueError, TypeError):
        return float("inf")


@dataclass
class Track:
    path: Path
    name: str
    has_frontmatter: bool
    needs_init: bool
    needs_filing: bool
    repo: Optional[str] = None
    folder: Optional[str] = None
    local_path: Optional[Path] = None
    meta: dict = field(default_factory=dict)
    body: str = ""
    tier: Optional[str] = None


def discover_tracks(cfg: dict, collisions: Optional[list] = None) -> list[Track]:
    """Walk notes_root for active (non-archived) .md files, then union with
    shared tracks from each configured repo's .work-plan/ directory.
    Shared wins on (repo, name) collisions.

    `collisions` (#425): an optional list that receives each (shared, private)
    pair the merge dropped, so a caller that also wants duplicates (export) reuses
    the tracks already parsed here instead of rescanning both tiers.
    """
    private = _discover_private_tracks(cfg, include_archive=False)
    shared = _discover_shared_tracks(cfg, include_archive=False)

    # Build lookup for shared tracks keyed by (repo, name)
    shared_keys: dict = {}
    for t in shared:
        key = (t.repo, t.name)
        shared_keys[key] = t

    # Merge: private tracks that have no colliding shared track are kept
    merged = list(shared)
    for t in private:
        key = (t.repo, t.name)
        if key in shared_keys:
            hint = f" --repo={t.folder}" if t.folder else ""
            print(
                f"WARN: track {t.name!r} (repo={t.repo!r}) exists in both shared"
                f" ({shared_keys[key].path}) and private ({t.path}); using shared."
                f" → resolve with `/work-plan dedupe-tiers{hint}`.",
                file=sys.stderr,
            )
            if collisions is not None:
                collisions.append((shared_keys[key], t))
        else:
            merged.append(t)

    return merged


def issue_refs(track: "Track") -> set:
    """All GitHub issue numbers a track references: the union of its frontmatter
    `github.issues` list, its frontmatter `github.references` list (cross-track
    coordination refs), and every `#NNNN` token in its body. Used by
    dedupe-tiers as the no-data-loss invariant — a private copy is only safe to
    drop when its issue refs are a subset of the shared twin's.
    """
    refs: set = set()
    github = track.meta.get("github") or {}
    for key in ("issues", "references"):
        for n in github.get(key) or []:
            try:
                refs.add(int(n))
            except (TypeError, ValueError):
                continue
    for m in re.finditer(r"#(\d+)", track.body or ""):
        refs.add(int(m.group(1)))
    return refs


def _github_int_list(meta: dict, key: str) -> list:
    """The frontmatter's `github.<key>` list coerced to ints, in declared order,
    dropping malformed entries (the file may be hand-edited)."""
    out = []
    github = meta.get("github") or {}
    for n in github.get(key) or []:
        try:
            out.append(int(n))
        except (TypeError, ValueError):
            continue
    return out


def reference_numbers(meta: dict) -> list:
    """A track's cross-track `github.references` as ints, in declared order,
    excluding any number also present in `github.issues`.

    Ownership wins: a number appearing in both lists is an OWNED issue, not
    merely a reference — so it is dropped here to keep the two views disjoint.
    A convergence track (`issues: []`) references issues owned by specialist
    tracks; this is the additive cross-track scope it surfaces without claiming
    ownership. Mirrors the dedup `commands/export.py` already applies (#458).
    """
    owned = set(_github_int_list(meta, "issues"))
    return [n for n in _github_int_list(meta, "references") if n not in owned]


def scope_issue_numbers(meta: dict) -> list:
    """Every issue in a track's tracked SCOPE: owned `github.issues` first
    (declared order), then cross-track `github.references` (deduped against the
    owned list).

    This is the set whose live GitHub state a track legitimately surfaces in
    rollups / handoff / orient. It is strictly a READ view — ownership stays in
    `github.issues`; nothing here promotes a reference into an owned issue.
    """
    return _github_int_list(meta, "issues") + reference_numbers(meta)


def find_tier_duplicates(cfg: dict, active: Optional[list] = None,
                         archived: Optional[list] = None) -> list:
    """Return (shared, private) Track pairs that collide on (repo, name) across
    BOTH the active and archived tiers. Unlike discover_tracks, this does NOT
    print a warning and does NOT drop the private side — it hands both copies to
    the caller (dedupe-tiers) so the orphan can be inspected and removed.

    `active` / `archived` (#425): pairs already collected by discover_tracks /
    discover_archived_tracks via their `collisions` arg. A supplied tier is not
    rescanned (each rescan re-parses every file through `yq`); None scans it.
    """
    pairs: list = []

    # A duplicate requires a PRIVATE copy, which lives under notes_root. With no
    # notes_root configured there can be no private tier and thus no duplicates —
    # return early (also keeps the helper safe to call with a bare cfg).
    if not cfg.get("notes_root"):
        return pairs

    if active is not None:
        pairs.extend(active)
    else:
        shared_active = {(t.repo, t.name): t
                         for t in _discover_shared_tracks(cfg, include_archive=False)}
        for t in _discover_private_tracks(cfg, include_archive=False):
            s = shared_active.get((t.repo, t.name))
            if s is not None:
                pairs.append((s, t))

    if archived is not None:
        pairs.extend(archived)
        return pairs

    shared_arch = {(t.repo, t.name): t
                   for t in _discover_shared_tracks(cfg, include_archive=True,
                                                    archive_only=True)}
    notes_root = Path(cfg["notes_root"]).expanduser()
    if notes_root.exists():
        for md_path in sorted(notes_root.rglob("*.md")):
            if "archive" not in md_path.parts:
                continue
            if md_path.name.startswith((".", "_", "-")):
                continue
            t = _build_track(md_path, notes_root, cfg)
            s = shared_arch.get((t.repo, t.name))
            if s is not None:
                pairs.append((s, t))

    return pairs


def filter_tracks_by_repo(tracks: list[Track], key: str) -> list[Track]:
    """Filter tracks by repo. Matches the config-key folder name OR the
    `org/repo` GitHub slug, so users can pass either. Case-insensitive."""
    k = key.lower()
    return [t for t in tracks
            if (t.folder and t.folder.lower() == k)
            or (t.repo and t.repo.lower() == k)]


class AmbiguousTrackError(Exception):
    """Raised when a track name matches more than one track across repos."""

    def __init__(self, name: str, candidates: list[Track]):
        self.name = name
        self.candidates = candidates
        repos = [f"  {t.name} (repo: {t.repo or t.folder!r})" for t in candidates]
        super().__init__(
            f"Track {name!r} is ambiguous — found in {len(candidates)} repos:\n"
            + "\n".join(repos)
            + f"\nUse --repo=<key> or '{name}@<repo>' to disambiguate."
        )


def parse_track_repo_arg(arg: str) -> tuple:
    """Split 'trackname@repokey' into (trackname, repokey); return (arg, None) if no @."""
    if "@" in arg:
        name, _, repo = arg.rpartition("@")
        return (name, repo) if name else (arg, None)
    return (arg, None)


def find_track_by_name(
    name: str, tracks: list[Track],
    *, active_only: bool = False, repo: Optional[str] = None
) -> Optional[Track]:
    """Find a single Track matching `name` (filename stem OR frontmatter `track`).

    If repo is given, first filter to tracks matching that repo (folder key or
    GitHub slug, case-insensitive). Then find a single name match.

    If active_only=True, only considers tracks with status active/in-progress/blocked.

    Returns the single match or None (0 matches).
    Raises AmbiguousTrackError if 2+ matches remain after filtering.
    """
    candidates = tracks
    if repo:
        candidates = filter_tracks_by_repo(candidates, repo)
    if active_only:
        candidates = [t for t in candidates if t.has_frontmatter
                      and t.meta.get("status") in ("active", "in-progress", "blocked")]
    matching = [t for t in candidates if t.has_frontmatter
                and (t.name == name or t.meta.get("track") == name)]
    if len(matching) <= 1:
        return matching[0] if matching else None
    raise AmbiguousTrackError(name, matching)


def active_owning_tracks(issue_num: int, repo: Optional[str], exclude_name: str,
                          tracks: list[Track]) -> list[Track]:
    """Active tracks in `repo` (excluding `exclude_name`) whose frontmatter
    `github.issues` already lists `issue_num`.

    Shared home for the "who else owns this issue" lookup — `slot.py` and
    `batch_slot.py` keep their own private `_find_prior_owners` copies
    (pre-existing, unrelated to this addition); `demote_to_reference.py` uses
    this shared version for its orphan-owner preflight check.
    """
    owners = []
    for t in tracks:
        if not t.has_frontmatter or t.name == exclude_name or t.repo != repo:
            continue
        if t.meta.get("status") not in ("active", "in-progress", "blocked"):
            continue
        if issue_num in (t.meta.get("github", {}).get("issues") or []):
            owners.append(t)
    return owners


def discover_archived_tracks(cfg: dict, collisions: Optional[list] = None) -> list[Track]:
    """Walk notes_root for archived .md files, and also scan each repo's
    .work-plan/archive/ for shared archived tracks.

    Deduplicates by (repo, name): shared wins over private, same as
    discover_tracks for active tracks. `collisions` collects the dropped
    (shared, private) pairs, as in discover_tracks (#425).
    """
    notes_root = Path(cfg["notes_root"]).expanduser()
    private_archived: list[Track] = []
    if notes_root.exists():
        for md_path in sorted(notes_root.rglob("*.md")):
            if "archive" not in md_path.parts:
                continue
            # '-' prefix rejected so a `--repo.md` file can't become a `--repo`
            # track that the CLI misparses as a flag (#194).
            if md_path.name.startswith((".", "_", "-")):
                continue
            private_archived.append(_build_track(md_path, notes_root, cfg))

    shared_archived = _discover_shared_tracks(cfg, include_archive=True,
                                              archive_only=True)

    # Build lookup for shared tracks keyed by (repo, name)
    shared_keys: dict = {}
    for t in shared_archived:
        key = (t.repo, t.name)
        shared_keys[key] = t

    # Merge: shared wins on collision
    merged = list(shared_archived)
    for t in private_archived:
        key = (t.repo, t.name)
        if key in shared_keys:
            hint = f" --repo={t.folder}" if t.folder else ""
            print(
                f"WARN: archived track {t.name!r} (repo={t.repo!r}) exists in"
                f" both shared ({shared_keys[key].path}) and private"
                f" ({t.path}); using shared."
                f" → resolve with `/work-plan dedupe-tiers{hint}`.",
                file=sys.stderr,
            )
            if collisions is not None:
                collisions.append((shared_keys[key], t))
        else:
            merged.append(t)

    return merged


# ---------------------------------------------------------------------------
# Private helpers
# ---------------------------------------------------------------------------

def _discover_private_tracks(cfg: dict, include_archive: bool) -> list[Track]:
    notes_root = Path(cfg["notes_root"]).expanduser()
    if not notes_root.exists():
        return []
    return _walk(notes_root, cfg, include_archive=include_archive)


def is_contained_track_file(md_path: Path, root: Path) -> bool:
    """True when `md_path` is a regular file living under `root` for real.

    False for a symlinked file, a path with a symlinked directory between
    `root` and the file, or anything whose resolved location is outside the
    resolved `root` (#618). Track content is copied into new files on rename
    and can later be pushed, so a link out of the tier must never be read.
    """
    try:
        root_real = Path(root).resolve()
        rel = Path(md_path).relative_to(root)
        cur = Path(root)
        for part in rel.parts:
            cur = cur / part
            if cur.is_symlink():
                return False
        Path(md_path).resolve().relative_to(root_real)
    except (ValueError, OSError):
        return False
    return True


def _discover_shared_tracks(cfg: dict, include_archive: bool = False,
                             archive_only: bool = False) -> list[Track]:
    """Walk each configured repo's local clone .work-plan/ directory."""
    out: list[Track] = []
    repos = cfg.get("repos", {})
    for folder_key, entry in repos.items():
        if not entry or not entry.get("local"):
            continue
        local_path = Path(entry["local"]).expanduser()
        if not is_valid_git_repo(local_path):
            continue
        github_repo = entry.get("github")
        # The shared tier is the working tree's .work-plan/ — UNLESS the repo
        # pins a `plan_branch`, in which case it's read from a worktree checked
        # out at that branch so planning never rides on code branches (#260).
        notes_dir = shared_tier_dir(entry)
        if notes_dir is None or not notes_dir.is_dir():
            continue
        for md_path in sorted(notes_dir.rglob("*.md")):
            # Skip dotfiles, README, and dash-led names (a `--repo.md` file
            # would otherwise become a `--repo` track the CLI misparses, #194).
            if md_path.name.startswith((".", "-")) or md_path.name == "README.md":
                continue
            if not is_contained_track_file(md_path, notes_dir):
                continue
            in_archive = "archive" in md_path.relative_to(notes_dir).parts
            if archive_only and not in_archive:
                continue
            if not include_archive and in_archive:
                continue
            out.append(_build_shared_track(
                md_path, folder_key, github_repo, local_path
            ))
    return out


def _build_shared_track(md_path: Path, folder_key: str,
                         github_repo: Optional[str], local_path: Path) -> Track:
    """Build a Track from a shared .work-plan/ markdown file."""
    meta, body = parse_file(md_path)
    has_fm = bool(meta)

    # Single-owner rule: if frontmatter disagrees with folder config, warn and
    # use the folder's configured github repo (never the frontmatter value).
    if has_fm and meta.get("github", {}).get("repo"):
        fm_repo = meta["github"]["repo"]
        if fm_repo != github_repo:
            print(
                f"WARN: shared track {md_path.name!r} frontmatter github.repo"
                f" differs from folder config; using folder {github_repo!r}",
                file=sys.stderr,
            )

    return Track(
        path=md_path,
        name=md_path.stem,
        has_frontmatter=has_fm,
        needs_init=False,
        needs_filing=False,
        repo=github_repo,
        folder=folder_key,
        local_path=local_path,
        meta=meta,
        body=body,
        tier="shared",
    )


def iter_private_track_paths(notes_root: Path, include_archive: bool) -> list:
    """Eligible track markdown paths under `notes_root`, in sorted order.

    Recursive. Skips `archive/` subtrees unless `include_archive` is True.
    Skips filenames starting with '.', '_', or '-' (dotfiles, drafts, and
    dash-led names that would otherwise misparse as a CLI flag, #194). This is
    the single shared definition of "which private track files count" — both
    `_walk` (track discovery) and `doctor` (drift scanning) call this, so they
    cannot diverge on which files are in scope.
    """
    out = []
    for md_path in sorted(notes_root.rglob("*.md")):
        if not include_archive and "archive" in md_path.parts:
            continue
        if md_path.name.startswith((".", "_", "-")):
            continue
        out.append(md_path)
    return out


def _walk(notes_root: Path, cfg: dict, include_archive: bool) -> list[Track]:
    out = []
    for md_path in iter_private_track_paths(notes_root, include_archive):
        out.append(_build_track(md_path, notes_root, cfg))
    return out


def _build_track(md_path: Path, notes_root: Path, cfg: dict) -> "Track":
    meta, body = parse_file(md_path)
    has_fm = bool(meta)
    rel = md_path.relative_to(notes_root)
    in_subfolder = len(rel.parts) > 1
    folder_name = rel.parts[0] if in_subfolder else None

    repo = None
    if has_fm and meta.get("github", {}).get("repo"):
        repo = meta["github"]["repo"]
    elif folder_name:
        repo = resolve_github_for_folder(folder_name, cfg)

    local = resolve_local_path_for_folder(folder_name, cfg) if folder_name else None

    return Track(
        path=md_path,
        name=md_path.stem,
        has_frontmatter=has_fm,
        needs_init=in_subfolder and not has_fm,
        needs_filing=not in_subfolder,
        repo=repo,
        folder=folder_name,
        local_path=local,
        meta=meta,
        body=body,
        tier="private",
    )
