"""GitHub GraphQL rate-limit awareness (#630, CLI half).

`gh issue/pr/repo ...` and `gh api graphql` spend the 5,000 points/hour GraphQL
budget. `gh api rate_limit` is a REST call that does not spend those points, so
it is safe to read before expensive work. Nothing here retries, sleeps or waits.
"""
from __future__ import annotations

import re
import subprocess
from datetime import datetime, timezone
from typing import Optional

GH_TIMEOUT = 30

# A full export measures ~34-55 GraphQL points (about 59 gh calls) after #631.
# Skip the GitHub phases when fewer than 250 remain: that is about 5 exports of
# headroom, so a normal export goes through, but one that would likely exhaust
# the budget mid-run (and then burst per-issue fallback calls) is stopped up front.
LOW_BUDGET_THRESHOLD = 250

# What gh actually prints (verified against a live exhausted budget):
#   GraphQL: API rate limit already exceeded for user ID 123.
#   gh: API rate limit already exceeded for user ID 123.
#   HTTP 403: API rate limit exceeded for 1.2.3.4 (https://api.github.com/...)
#   HTTP 403: You have exceeded a secondary rate limit. Please wait ...
#   {"errors":[{"type":"RATE_LIMIT","code":"graphql_rate_limit",...}]}
_RATE_LIMIT_RE = re.compile(
    r"rate[ _-]?limit|abuse detection|HTTP 429|too many requests",
    re.IGNORECASE,
)

# Set by read helpers when a gh call fails with a rate-limit error, so a command
# can report it in plain words without every helper changing its return shape.
_seen_rate_limit = False


def is_rate_limit_error(text) -> bool:
    """True when gh output (stderr or stdout) describes a rate-limit failure."""
    if not text or not isinstance(text, str):
        return False
    return _RATE_LIMIT_RE.search(text) is not None


def note_gh_failure(text) -> None:
    """Remember that a gh call failed with a rate-limit error."""
    global _seen_rate_limit
    if is_rate_limit_error(text):
        _seen_rate_limit = True


def rate_limit_seen() -> bool:
    return _seen_rate_limit


def reset_seen() -> None:
    global _seen_rate_limit
    _seen_rate_limit = False


def read_graphql_budget() -> Optional[dict]:
    """Current GraphQL budget as {remaining, limit, reset_epoch}, or None when it
    cannot be read. Uses the free REST `rate_limit` endpoint. Never raises."""
    try:
        proc = subprocess.run(
            ["gh", "api", "rate_limit", "--jq",
             ".resources.graphql | [.remaining, .limit, .reset] | @tsv"],
            capture_output=True, text=True, timeout=GH_TIMEOUT,
        )
    except Exception:
        return None
    if proc.returncode != 0:
        return None
    parts = (proc.stdout or "").strip().split("\t")
    if len(parts) != 3:
        return None
    try:
        remaining, limit, reset = (int(p) for p in parts)
    except ValueError:
        return None
    return {"remaining": remaining, "limit": limit, "reset_epoch": reset}


def is_low(budget: Optional[dict], threshold: int = LOW_BUDGET_THRESHOLD) -> bool:
    return bool(budget) and budget["remaining"] < threshold


def _local_clock(reset_epoch: int) -> str:
    # %I/%p are portable; %-I is not (fails on Windows), so strip the zero by hand.
    dt = datetime.fromtimestamp(reset_epoch)
    return dt.strftime("%I:%M %p").lstrip("0")


def format_message(reset_epoch: Optional[int] = None) -> str:
    """Plain-words message with the reset time in the user's local time."""
    if not isinstance(reset_epoch, int):
        return "GitHub's request limit is used up. Try again later."
    return "GitHub's request limit is used up. It resets at %s." % _local_clock(reset_epoch)


def export_field(budget: Optional[dict], skipped: bool) -> Optional[dict]:
    """The additive `github_rate_limit` export field, or None when unreadable."""
    if not budget:
        return None
    reset = budget["reset_epoch"]
    return {
        "remaining": budget["remaining"],
        "limit": budget["limit"],
        "reset_epoch": reset,
        "reset_iso": datetime.fromtimestamp(reset, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "skipped": skipped,
    }
