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


def unverified_destination_gate(url: str, command: str, name: str, branch: str,
                                confirm):
    """Approval gate for a push whose destination cannot be verified as the
    configured github.com repo (#619). `url` is the credential-redacted push
    URL. The token is bound to that exact URL, the command and the track /
    branch, so approving one destination never covers another. Returns None
    when `confirm` is the valid token, else the needs_confirm JSON string."""
    token = make_token(url, f"{command}::{name}::{branch}")
    if isinstance(confirm, str) and confirm and confirm == token:
        return None
    import json
    return json.dumps({
        "needs_confirm": True,
        "reason": (
            f"The push destination of 'origin' is {url}, which cannot be "
            "verified as the repository configured for this plan, so its "
            f"visibility is unknown. Pushing '{branch}' will publish the plan "
            "branch there. Continue only if that is the right place."
        ),
        "token": token,
        "destination": url,
    })
