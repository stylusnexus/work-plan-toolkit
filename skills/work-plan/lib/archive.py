"""The archive move primitive: collision-checked move of a doc into
archive/<kind>/. For tracked files the move is a history-preserving `git mv`
(staged rename); for untracked/gitignored files it falls back to a plain
filesystem move. Eligibility (is-this-shipped) is the caller's job — this
only moves files."""
import os
import shutil
from pathlib import Path, PurePosixPath

from lib import git_state
from lib import reconcile_actions


def is_contained(root, path) -> bool:
    """True when `path` sits under `root` with no symlink between them.

    Every component below `root` down to `path`'s parent must be a real
    directory (not a symlink), and the resolved parent must stay under the
    resolved `root`. `root` itself may be a symlink (e.g. a symlinked
    checkout location). Nothing is created or touched. (#617)
    """
    root, path = Path(root), Path(path)
    try:
        rel_parent = path.parent.relative_to(root)
    except ValueError:
        return False
    cur = root
    for part in rel_parent.parts:
        cur = cur / part
        if cur.is_symlink():
            return False
    try:
        path.parent.resolve().relative_to(root.resolve())
    except (ValueError, OSError, RuntimeError):
        return False
    return True


def check_move(root, src, dest):
    """Gate a move of `src` to `dest` under `root`. Returns None when safe,
    "skipped_collision" when `dest` already exists (including a dangling
    symlink; never overwrite), or "unsafe" when either path escapes `root`
    through a symlinked component. Callers map "unsafe" to a hard failure."""
    if not (is_contained(root, dest) and is_contained(root, src)):
        return "unsafe"
    if os.path.lexists(str(dest)):
        return "skipped_collision"
    return None


def move_to_archive(rel: str, repo_root, kind: str):
    """Move `rel` into archive/<kind>/. Returns:
      "archived"          tracked file: history-preserving `git mv` (staged rename),
      "archived_local"    untracked/gitignored file: plain filesystem move,
      "skipped_collision" destination already exists (never overwrite),
      None                hard failure (git mv failed on a tracked file, OSError
                          on an untracked file, or the source/destination path
                          passes through a symlink or escapes repo_root; nothing
                          is moved or created in that case).
    """
    dest = reconcile_actions.archive_dest(rel, kind)
    gate = check_move(repo_root, Path(repo_root) / rel, Path(repo_root) / dest)
    if gate == "unsafe":
        return None
    if gate == "skipped_collision":
        return "skipped_collision"
    if git_state.is_tracked(rel, Path(repo_root)):
        if git_state.git_mv(rel, dest, repo_root):
            return "archived"
        return None
    # Untracked / gitignored — plain filesystem move.
    src_path = Path(repo_root) / rel
    dst_path = Path(repo_root) / dest
    try:
        dst_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(src_path), str(dst_path))
        return "archived_local"
    except OSError:
        return None


def restore_from_archive(rel: str, repo_root):
    """Inverse of move_to_archive: move an archived doc back OUT of
    `.../archive/<kind>/<name>` to its original directory (`.../name`). Returns:
      "restored"          tracked file: history-preserving `git mv` (staged),
      "restored_local"    untracked/gitignored file: plain filesystem move,
      "skipped_collision" a live doc already exists at the destination,
      None                `rel` isn't under archive/<kind>/, a hard move failure, or
                          the path passes through a symlink / escapes repo_root.
    Shared by unarchive-track (#328) and plan-unarchive (#388).
    """
    p = PurePosixPath(rel)
    # Expect .../archive/<kind>/<name>; the grandparent dir must be "archive".
    if p.parent.parent.name != "archive":
        return None
    dest = str(p.parent.parent.parent / p.name)
    gate = check_move(repo_root, Path(repo_root) / rel, Path(repo_root) / dest)
    if gate == "unsafe":
        return None
    if gate == "skipped_collision":
        return "skipped_collision"
    if git_state.is_tracked(rel, Path(repo_root)):
        if git_state.git_mv(rel, dest, repo_root):
            return "restored"
        return None
    # Untracked / gitignored — plain filesystem move.
    src_path = Path(repo_root) / rel
    dst_path = Path(repo_root) / dest
    try:
        dst_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(src_path), str(dst_path))
        return "restored_local"
    except OSError:
        return None
