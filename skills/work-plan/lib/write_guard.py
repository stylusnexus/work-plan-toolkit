"""Confirm-token gate so non-interactive callers (the VS Code extension) can
surface the public-repo heads-up as their own dialog instead of a TTY prompt.

needs_confirm() fails CLOSED: PUBLIC or unknown visibility both require confirm.
Unknown visibility can be opted out of via cfg["assume_private_when_unknown"]=True
(for all-private teams that want to avoid the prompt on transient gh failures).
PUBLIC is never suppressed by this flag — the leak guarantee is unconditional.

The token is a deterministic hash of (repo, track) — no randomness (3.9 stdlib,
and stable so the re-invocation matches). It is not a security boundary; it just
proves the caller saw the heads-up for THIS write."""
import hashlib
from lib.github_state import repo_visibility


def needs_confirm(repo: str, cfg: dict = None) -> bool:
    """True when a write to `repo` needs the public-repo confirm heads-up.

    PUBLIC  → always True (never suppressed — the leak guarantee).
    PRIVATE → False.
    Unknown visibility (gh couldn't say / offline) → True (fail CLOSED) UNLESS
    cfg opts out via `assume_private_when_unknown: true`, which lets an
    all-private team avoid the prompt on transient gh-lookup failures. PUBLIC is
    never affected by this flag."""
    vis = repo_visibility(repo)
    if vis == "PUBLIC":
        return True
    if vis == "PRIVATE":
        return False
    # vis is None → unknown / offline. Fail closed unless explicitly opted out.
    if cfg and cfg.get("assume_private_when_unknown"):
        return False
    return True

def make_token(repo: str, track: str) -> str:
    return hashlib.sha256(f"{repo}::{track}".encode("utf-8")).hexdigest()[:16]

def valid_token(token: str, repo: str, track: str) -> bool:
    return bool(token) and token == make_token(repo, track)


PENDING_LIST_CAP = 10


def make_pending_token(dest: str, command: str, track: str, branch: str,
                       shas) -> str:
    """Token bound to the destination (verified slug or redacted URL), the
    command, the track, the branch AND the exact outgoing commit list (#616,
    #619): approving one thing never covers another command, destination or a
    commit added afterwards."""
    digest = hashlib.sha256("\n".join(shas).encode("utf-8")).hexdigest()[:16]
    return make_token(dest, f"{command}::{track}::{branch}::{digest}")


def push_approval_gate(dest: str, command: str, track: str, branch: str,
                       commits, confirm, *, unverified: bool = False,
                       is_public: bool = False, action: str = "this command"):
    """Approval gate for a push that needs explicit consent: its destination
    cannot be verified as the configured github.com repo (`unverified`, `dest`
    is then the credential-redacted push URL, #619) and/or it would also
    publish commits other than the command's own (`commits` =
    `[(sha, subject), ...]`, #616). Returns None when `confirm` is the valid
    token for exactly this destination + command + track + commit list,
    otherwise the needs_confirm JSON string to print (outgoing subjects capped,
    verified destination included)."""
    import json
    token = make_pending_token(dest, command, track, branch,
                               [c[0] for c in commits])
    if isinstance(confirm, str) and confirm and confirm == token:
        return None
    parts = []
    if unverified:
        parts.append(
            f"The push destination of 'origin' is {dest}, which cannot be "
            "verified as the repository configured for this plan, so its "
            f"visibility is unknown. Pushing '{branch}' publishes the plan "
            "branch there.")
    else:
        parts.append(f"Pushing '{branch}' to {dest} publishes the plan branch.")
    shown = [c[1] for c in commits[:PENDING_LIST_CAP]]
    if commits:
        n = len(commits)
        lines = "\n".join(f"  - {s}" for s in shown)
        if n > len(shown):
            lines += f"\n  ... and {n - len(shown)} more"
        parts.append(
            f"It will also publish {n} other unpushed commit"
            f"{'s' if n != 1 else ''} already on that branch, not just the "
            f"change {action} makes:\n{lines}")
    if is_public and not unverified:
        parts.append(f"{dest} is PUBLIC (or its visibility is unknown): that "
                     "means anyone on the internet, in git history for good.")
    return json.dumps({
        "needs_confirm": True,
        "reason": "\n".join(parts),
        "token": token,
        "destination": dest,
        "commit_count": len(commits),
        "commits": shown,
    })


def unverified_destination_gate(url: str, command: str, name: str, branch: str,
                                confirm):
    """`push_approval_gate` for an unverifiable destination with no extra
    commits (plan-branch push publishes its own list by design)."""
    return push_approval_gate(url, command, name, branch, [], confirm,
                              unverified=True)
