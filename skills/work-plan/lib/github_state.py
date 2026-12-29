"""Query GitHub via `gh`."""
import json
import re
import subprocess
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Iterable, Optional

from lib import rate_limit
from lib.in_progress import IN_PROGRESS_LABEL

PRIORITY_LABELS = ("priority/P0", "priority/P1", "priority/P2", "priority/P3")
DEFAULT_PRIORITY = "P3"

MAX_FETCH_WORKERS = 8

_GH_ISSUE_FIELDS = "number,state,labels,title,milestone,url,closedAt,body,updatedAt,assignees"

_REPO_RE = re.compile(r"^[\w.-]+/[\w.-]+$")
GQL_CHUNK = 100  # issues per GraphQL query; GitHub GraphQL complexity budget ~5000 pts/query, 100 issueOrPullRequest nodes is well within it

# Bound every `gh` subprocess so a network stall can't hang the CLI (or the
# VS Code extension that spawns it) indefinitely (#196). The concurrent fetch
# paths compound an unbounded stall across a thread pool, so this matters.
GH_TIMEOUT = 30

# Hard ceiling on simultaneous `gh` subprocesses across every pool in the
# export fetch phase (repos x chunks x fallback x open-issues x visibility).
# Nested pools of 8 used to reach dozens of live processes; GitHub throttles
# bursts like that (#631). 4 keeps a 63-track export fast (calls are network
# bound, a few in flight saturate it) while staying well under the concurrent
# request limits GitHub documents for secondary rate limits.
GH_MAX_CONCURRENT = 4
_GH_SLOTS = threading.BoundedSemaphore(GH_MAX_CONCURRENT)

# Per-run cap on single-issue `gh issue view` fallback calls in
# fetch_export_issues. A healthy export needs a handful (issues GraphQL really
# cannot return: deleted, transferred, no access). 40 covers that with room
# to spare; a measured failing run made 1,578 such calls. Numbers beyond the
# cap stay unavailable instead of being fetched.
EXPORT_FALLBACK_CAP = 40

_RATE_LIMIT_RE = re.compile(
    r"rate[ _-]?limit|abuse detection|HTTP 429|too many requests", re.IGNORECASE)
_NOT_RATE_LIMIT_RE = re.compile(
    r"could not resolve to a|HTTP 404|\bnot found\b|resource not accessible",
    re.IGNORECASE)


def _gh_run(args):
    """subprocess.run for `gh` under the shared concurrency limit."""
    with _GH_SLOTS:
        return subprocess.run(args, capture_output=True, text=True, timeout=GH_TIMEOUT)


def _text_is_rate_limited(text) -> bool:
    if not isinstance(text, str) or not text:
        return False
    return bool(_RATE_LIMIT_RE.search(text)) and not _NOT_RATE_LIMIT_RE.search(text)


def _errors_are_rate_limited(errors) -> bool:
    if not isinstance(errors, list):
        return False
    for err in errors:
        if not isinstance(err, dict):
            continue
        if err.get("type") == "RATE_LIMIT" or err.get("code") == "graphql_rate_limit":
            return True
        if _text_is_rate_limited(err.get("message")):
            return True
    return False


def _is_rate_limited(proc_or_json) -> bool:
    """True when a `gh` result says GitHub throttled us.

    Accepts a CompletedProcess-like object or an already-parsed GraphQL JSON
    dict. JSON `errors` of type RATE_LIMIT / code graphql_rate_limit count; so
    does rate-limit wording (secondary limits, abuse detection, HTTP 429) in
    stderr or in non-JSON stdout of a failed call. Unrelated failures (unknown
    repo, 404, no access) do not. A successful call's stdout is never scanned
    as text: issue titles can say "rate limit"."""
    if isinstance(proc_or_json, dict):
        return _errors_are_rate_limited(proc_or_json.get("errors"))
    if getattr(proc_or_json, "returncode", 0) == 0:
        return False
    stdout = getattr(proc_or_json, "stdout", "")
    parsed = None
    if isinstance(stdout, str) and stdout.strip():
        try:
            parsed = json.loads(stdout)
        except ValueError:
            parsed = None
    if isinstance(parsed, dict):
        if _errors_are_rate_limited(parsed.get("errors")):
            return True
    elif _text_is_rate_limited(stdout):
        return True
    return _text_is_rate_limited(getattr(proc_or_json, "stderr", ""))


class _GqlResult(dict):
    """{number: issue} from fetch_repo_issues_graphql, plus whether any chunk
    was rate limited. Plain-dict compatible for every existing caller."""
    rate_limited = False


class ExportIssueMap(dict):
    """{(repo, number): issue} from fetch_export_issues. `unavailable_repos`
    lists repos that lost issues to a rate limit or the fallback cap, so the
    export can report them in github_fetch_errors."""
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.unavailable_repos: list = []


def _valid_repo(repo: str) -> bool:
    """True when `repo` looks like `owner/name`. Callers that pass it to `gh`
    should gate on this so a malformed config slug fails fast rather than
    reaching the network (and never lands in argv as something flag-like)."""
    return bool(repo) and _REPO_RE.match(repo) is not None


def close_issue(repo: str, number: int, reason=None, comment=None) -> tuple:
    """Close a GitHub issue via `gh issue close` — one of the toolkit's
    GitHub-mutating calls (also `set_issue_in_progress`, `create_issue`).
    Everything else here is read-only.

    Returns (ok, message). `reason` ∈ {completed, not_planned} maps to
    `--reason`; `comment` (if given) posts a closing comment. The issue number
    is coerced to str for argv (never shell-interpolated), and `repo` is
    validated as owner/name first, so neither can inject. Never raises — a gh
    failure (already-closed, no write access, network, not-found) comes back as
    (False, <gh stderr>)."""
    if not _valid_repo(repo):
        return (False, f"invalid repo '{repo}'")
    args = ["gh", "issue", "close", str(int(number)), "--repo", repo]
    if reason in ("completed", "not_planned"):
        args += ["--reason", reason]
    if comment:
        args += ["--comment", str(comment)]
    try:
        proc = subprocess.run(args, capture_output=True, text=True, timeout=GH_TIMEOUT)
    except Exception as e:
        return (False, f"gh issue close failed: {e}")
    if proc.returncode != 0:
        return (False, (proc.stderr or proc.stdout or "gh issue close failed").strip())
    return (True, (proc.stdout or f"closed #{number}").strip())


def set_issue_in_progress(repo: str, number: int, clear: bool = False) -> tuple:
    """Add or remove the work-plan:in-progress label on a GitHub issue (#271).

    The toolkit's second GitHub-mutating call (close_issue is the first). On add,
    the label is created first (`--force` is idempotent: updates color/description
    if it already exists) so `--add-label` can't fail on a missing label. Both gh
    calls are --repo-qualified — issue numbers are repo-scoped. Returns (ok, message);
    never raises. number->str for argv, repo validated owner/name, so neither injects.
    """
    if not _valid_repo(repo):
        return (False, f"invalid repo '{repo}'")
    try:
        if not clear:
            create = ["gh", "label", "create", IN_PROGRESS_LABEL, "--repo", repo,
                      "--color", "FBCA04",
                      "--description", "Actively being worked (work-plan)", "--force"]
            proc = subprocess.run(create, capture_output=True, text=True, timeout=GH_TIMEOUT)
            if proc.returncode != 0:
                return (False, (proc.stderr or proc.stdout or "gh label create failed").strip())
        flag = "--remove-label" if clear else "--add-label"
        edit = ["gh", "issue", "edit", str(int(number)), "--repo", repo, flag, IN_PROGRESS_LABEL]
        proc = subprocess.run(edit, capture_output=True, text=True, timeout=GH_TIMEOUT)
    except Exception as e:
        return (False, f"gh in-progress write failed: {e}")
    if proc.returncode != 0:
        return (False, (proc.stderr or proc.stdout or "gh issue edit failed").strip())
    verb = "cleared" if clear else "marked"
    return (True, (proc.stdout or f"{verb} #{number} in-progress").strip())


# `gh auth status` says this — and only this — when no credentials are
# configured at all. Every OTHER non-zero exit means "gh has credentials but
# couldn't confirm them", which is NOT a logout (#485). Both the current and the
# legacy phrasings begin the same way.
_NO_CREDENTIALS_RE = re.compile(r"not logged in ?to any (?:GitHub )?hosts?", re.I)


def gh_auth_status() -> dict:
    """Probe `gh` authentication so callers can fast-fail instead of silently
    degrading (#auth). Returns:

        {"gh_present": bool, "authenticated": bool, "probe_ok": bool,
         "user": str | None, "error": str | None}

    Distinguishes the failure modes the UI must handle differently:
    `gh` not installed (`gh_present` False — fix is "install gh") vs installed
    but not logged in (`authenticated` False — fix is "gh auth login") vs the
    probe never reaching a verdict at all (`probe_ok` False — fix is "wait /
    retry", NOT a sign-in prompt).

    `probe_ok` is the trust flag, and it is the whole reason this function is
    more than an exit-code check (#485). `gh auth status` performs a LIVE
    token-validation request, so a momentary network failure — waking from
    sleep, a reconnecting VPN — exits non-zero and actively misreports the cause
    as "The token in keyring is invalid." Treating that as a logout wipes the
    viewer's tree and tells an already-signed-in user to sign in again. It also
    exits non-zero when ANY configured account fails validation, so one stale
    second account would otherwise read as a logout of a healthy active one.

    So only two verdicts are authoritative: exit 0 (signed in), and the explicit
    "not logged into any hosts" message (signed out). Everything else — a
    validation failure, a timeout, an OS error, an exit code we don't recognise
    — is indeterminate, and callers should keep whatever state they last had.

    Never raises. `gh` prints its human status to STDERR; we parse a best-effort
    `user` from that text."""
    try:
        proc = subprocess.run(
            ["gh", "auth", "status"],
            capture_output=True, text=True, timeout=GH_TIMEOUT,
        )
    except FileNotFoundError:
        # Authoritative: the binary genuinely isn't there.
        return {"gh_present": False, "authenticated": False, "probe_ok": True,
                "user": None, "error": "gh CLI not found on PATH"}
    except Exception as e:  # timeout / OS error — gh present but unusable now
        return {"gh_present": True, "authenticated": False, "probe_ok": False,
                "user": None, "error": f"gh auth status failed: {e}"}

    blob = f"{proc.stdout}\n{proc.stderr}"
    authenticated = proc.returncode == 0
    # Authoritative only for a clean success or an explicit no-credentials
    # message. Anything else is a probe that failed to reach a verdict.
    probe_ok = authenticated or bool(_NO_CREDENTIALS_RE.search(blob))
    # `gh auth status` prints e.g. "✓ Logged in to github.com account USER" or
    # the older "Logged in to github.com as USER". Match either phrasing.
    m = re.search(r"Logged in to \S+ (?:account|as) (\S+)", blob)
    user = m.group(1) if (authenticated and m) else None
    error = None if authenticated else (blob.strip() or "not logged in to GitHub")
    return {"gh_present": True, "authenticated": authenticated,
            "probe_ok": probe_ok, "user": user, "error": error}


def fetch_issue(repo: str, number: int, stop=None) -> Optional[dict]:
    """Fetch a single issue via gh. Returns parsed dict on success, None on failure.
    Never raises — a missing `gh` binary, a timeout, or a bad repo yields None.
    `stop` (a threading.Event) is set when gh reports a rate limit, so a caller
    running many fetches can quit early."""
    if not _valid_repo(repo):
        return None
    try:
        proc = _gh_run(
            ["gh", "issue", "view", str(number),
             "--repo", repo,
             "--json", _GH_ISSUE_FIELDS])
    except Exception:
        return None
    if proc.returncode != 0:
        if stop is not None and _is_rate_limited(proc):
            stop.set()
        return None
    try:
        return json.loads(proc.stdout)
    except json.JSONDecodeError:
        return None


def fetch_issues(repo: str, issue_numbers: Iterable[int]) -> list[dict]:
    """Fetch state of multiple issues via batched GraphQL (full field set).
    Falls back to per-issue `gh issue view` for any numbers the GraphQL query
    didn't return (preserves existing behaviour for transient failures).
    Returns a list in the same order as `issue_numbers` (skips not-found)."""
    nums = list(issue_numbers)
    if not nums:
        return []
    # Fast path: batched GraphQL with full field set
    gql_results = fetch_repo_issues_graphql(repo, nums, fields=_GQL_FIELDS_FULL)
    # Fall back to per-issue fetch for anything GraphQL missed, unless GitHub
    # has said we are rate limited (more calls would only make it worse).
    stop = threading.Event()
    if getattr(gql_results, "rate_limited", False):
        stop.set()
    results = []
    for num in nums:
        issue = gql_results.get(num)
        if issue is None and not stop.is_set():
            issue = fetch_issue(repo, num, stop=stop)
        if issue is not None:
            results.append(issue)
    return results


def fetch_issues_concurrent(jobs: Iterable[tuple], max_workers: int = MAX_FETCH_WORKERS,
                            stop=None) -> dict:
    """Fetch multiple (repo, number) pairs concurrently.

    Dedupes jobs (first-seen order preserved). Returns a dict keyed by
    (repo, number) containing only successful fetches (None results omitted).
    Empty jobs -> {}. When `stop` (a threading.Event) is given, jobs not yet
    started are skipped once it is set, and a rate-limited call sets it.
    """
    unique_jobs = list(dict.fromkeys(jobs))
    if not unique_jobs:
        return {}
    workers = min(max_workers, len(unique_jobs))
    result: dict[tuple, dict] = {}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        if stop is None:
            futures = {pool.submit(fetch_issue, repo, num): (repo, num)
                       for repo, num in unique_jobs}
        else:
            def _one(repo, num):
                if stop.is_set():
                    return None
                return fetch_issue(repo, num, stop=stop)
            futures = {pool.submit(_one, repo, num): (repo, num)
                       for repo, num in unique_jobs}
        for future, key in futures.items():
            issue = future.result()
            if issue is not None:
                result[key] = issue
    return result


# A closing keyword followed by this issue's reference, as GitHub reads it.
_CLOSING_KEYWORD = r"\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\b:?\s+"
_CLOSING_RE = _CLOSING_KEYWORD + r"(?:{repo}\b)?#{num}\b"
# The same keywords followed by any reference: `#12` or `owner/name#12`.
_CLOSING_ANY_RE = re.compile(
    _CLOSING_KEYWORD + r"([\w.-]+/[\w.-]+)?#(\d+)\b", re.IGNORECASE)


def _has_review_pr(node: dict) -> bool:
    """True when an open, non-draft PR is linked to this issue (#555).

    A PR counts if a person linked it by hand (ConnectedEvent), or if it lives
    in the issue's repo and its body says Fixes/Closes/Resolves for this issue.
    A PR that only cites the issue ("see #N") does not count, and neither does a
    draft or a closed one.
    """
    repo = (node.get("repository") or {}).get("nameWithOwner") or ""
    num = node.get("number")
    closing = None
    if num is not None:
        closing = re.compile(
            _CLOSING_RE.format(repo=re.escape(repo) if repo else "", num=int(num)),
            re.IGNORECASE)
    for ev in (node.get("timelineItems") or {}).get("nodes") or []:
        linked = ev.get("__typename") == "ConnectedEvent"
        pr = ev.get("subject") if linked else ev.get("source")
        pr = pr or {}
        if pr.get("__typename") != "PullRequest":
            continue
        if (pr.get("state") or "").upper() != "OPEN" or pr.get("isDraft"):
            continue
        if linked:
            return True
        same_repo = ((pr.get("repository") or {}).get("nameWithOwner") or "") == repo
        if same_repo and closing is not None and closing.search(pr.get("body") or ""):
            return True
    return False


def _normalize_gql_node(node) -> Optional[dict]:
    """Reshape a GraphQL issueOrPullRequest node into the REST-ish shape callers
    expect (labels as [{name}], assignees as [{login}], milestone as {title}|None).
    None for a null node.
    On success returns a dict with keys: number, title, state, labels, milestone,
    closedAt, body, url, updatedAt, assignees, blocked_by, blocking,
    deps_truncated."""
    if not node:
        return None
    labels = [{"name": lbl.get("name")} for lbl in
              ((node.get("labels") or {}).get("nodes") or []) if lbl.get("name")]
    assignees = [{"login": a.get("login")} for a in
                 ((node.get("assignees") or {}).get("nodes") or []) if a.get("login")]
    ms = node.get("milestone")

    def _deps(key):
        conn = node.get(key) or {}
        nodes = conn.get("nodes") or []
        open_edges = [{"number": n.get("number"),
                       "repo": (n.get("repository") or {}).get("nameWithOwner"),
                       "title": n.get("title", "")}
                      for n in nodes if (n.get("state") or "").upper() == "OPEN"]
        truncated = (conn.get("totalCount") or 0) > len(nodes)
        return open_edges, truncated
    blocked_by, _bb_trunc = _deps("blockedBy")
    blocking, _bl_trunc = _deps("blocking")
    deps_truncated = _bb_trunc or _bl_trunc

    in_review = _has_review_pr(node)

    return {
        "number": node.get("number"),
        "title": node.get("title", ""),
        "state": node.get("state", "OPEN"),
        "in_review": in_review,
        "labels": labels,
        "milestone": {"title": ms["title"]} if ms and ms.get("title") else None,
        "closedAt": node.get("closedAt"),
        "body": node.get("body", ""),
        "url": node.get("url", ""),
        "updatedAt": node.get("updatedAt"),
        "assignees": assignees,
        "blocked_by": blocked_by,
        "blocking": blocking,
        "deps_truncated": deps_truncated,
    }


# Shared GQL field set used by both export (lean) and fetch_issues (full).
# Kept as a module-level constant so _gql_query can parameterize at the call site.
_GQL_FIELDS_FULL = (
    "number title state"
    " labels(first: 50) { nodes { name } }"
    " milestone { title }"
    " closedAt body url updatedAt"
    " assignees(first: 10) { nodes { login } }"
)

_GQL_FIELDS_LEAN = (
    "number title state"
    " labels(first: 50) { nodes { name } }"
    " assignees(first: 10) { nodes { login } }"
    " milestone { title }"
)

# Issue dependency edges (#257). Issue-ONLY: PullRequest has no blockedBy/blocking,
# and _gql_query shares the base field set across both fragments — so these are
# appended only to the `... on Issue` fragment. No server-side state filter exists
# (the connection takes only orderBy + cursor args), so OPEN-filtering is done in
# _normalize_gql_node; totalCount detects first:50 truncation (confirmed live field).
_GQL_ISSUE_DEPS = (
    " blockedBy(first: 50) { totalCount nodes { number state title repository { nameWithOwner } } }"
    " blocking(first: 50) { totalCount nodes { number state title repository { nameWithOwner } } }"
    # Open PRs that link the issue, for the viewer's "in review" status (#555).
    # Timeline cross-references, not closedByPullRequestsReferences or
    # willCloseTarget: both only count PRs targeting the default branch, and PRs
    # here target dev. So the PR body is read and checked for a closing keyword.
    " repository { nameWithOwner }"
    " timelineItems(first: 50, itemTypes: [CROSS_REFERENCED_EVENT, CONNECTED_EVENT]) {"
    " nodes { __typename"
    " ... on CrossReferencedEvent { source { __typename"
    " ... on PullRequest { state isDraft body repository { nameWithOwner } } } }"
    " ... on ConnectedEvent { subject { __typename ... on PullRequest { state isDraft } } } } }"
)


def _gql_query(owner: str, name: str, numbers: list,
               fields: str = _GQL_FIELDS_LEAN) -> str:
    """Build a batched GraphQL query for issueOrPullRequest nodes.
    `fields` selects the GQL field set; _GQL_FIELDS_LEAN for export, _GQL_FIELDS_FULL
    for fetch_issues (which needs labels, closedAt, body, url, updatedAt).
    _GQL_ISSUE_DEPS is appended to the Issue fragment only — PullRequest does not
    expose blockedBy/blocking fields."""
    aliases = "\n".join(
        f'  i{n}: issueOrPullRequest(number: {int(n)}) {{ '
        f'... on Issue {{ {fields}{_GQL_ISSUE_DEPS} }} '
        f'... on PullRequest {{ {fields} }} }}'
        for n in numbers
    )
    return f'query {{ repository(owner: "{owner}", name: "{name}") {{\n{aliases}\n}} }}'


def fetch_repo_issues_graphql(repo: str, numbers, chunk: int = GQL_CHUNK,
                              max_workers: int = MAX_FETCH_WORKERS,
                              fields: str = _GQL_FIELDS_LEAN) -> dict:
    """Fetch exactly `numbers` from `repo` via batched GraphQL (issueOrPullRequest, so
    PRs are included). Returns {number: normalized_issue} for those found. Never raises;
    missing/null/errored numbers are simply omitted (caller may fall back per-issue).

    `fields` selects the GQL field set; _GQL_FIELDS_LEAN (default) for export,
    _GQL_FIELDS_FULL for fetch_issues (which needs labels, closedAt, body, url)."""
    try:
        nums = list(dict.fromkeys(int(n) for n in numbers))
    except (ValueError, TypeError):
        return {}
    if not nums or not _REPO_RE.match(repo or ""):
        return {}
    owner, name = repo.split("/", 1)
    chunks = [nums[i:i + chunk] for i in range(0, len(nums), chunk)]

    def _run(batch):
        """Returns ({number: issue}, rate_limited). gh exits 1 when the response
        carries `errors`, but `data` may still hold most issues, so stdout is
        parsed whatever the exit code and every non-null node is kept."""
        try:
            proc = _gh_run(
                ["gh", "api", "graphql", "-f", "query=" + _gql_query(owner, name, batch, fields=fields)])
        except Exception:
            return {}, False
        limited = _is_rate_limited(proc)
        if not proc.stdout.strip():
            return {}, limited
        try:
            data = json.loads(proc.stdout)
        except json.JSONDecodeError:
            return {}, limited
        if not isinstance(data, dict):
            return {}, limited
        limited = limited or _is_rate_limited(data)
        repo_obj = ((data.get("data") or {}).get("repository") or {})
        out = {}
        for node in repo_obj.values():
            norm = _normalize_gql_node(node)
            if norm and norm.get("number") is not None:
                out[norm["number"]] = norm
        return out, limited

    result = _GqlResult()
    with ThreadPoolExecutor(max_workers=min(max_workers, len(chunks))) as ex:
        for part, limited in ex.map(_run, chunks):
            result.update(part)
            if limited:
                result.rate_limited = True
    return result


def fetch_export_issues(repo_to_numbers: dict, max_workers: int = MAX_FETCH_WORKERS) -> dict:
    """Fetch referenced issues for the viewer export with minimal gh calls: batched
    GraphQL per repo (only the referenced numbers; includes PRs), run concurrently
    across repos, with a per-issue fallback for anything GraphQL didn't return.
    Returns {(repo, number): issue_dict}. Never raises."""
    repos = [r for r, nums in repo_to_numbers.items() if r and nums]
    if not repos:
        return {}
    try:
        with ThreadPoolExecutor(max_workers=min(max_workers, len(repos))) as ex:
            gql_by_repo = dict(zip(repos, ex.map(
                lambda r: fetch_repo_issues_graphql(r, repo_to_numbers[r], max_workers=max_workers),
                repos)))
    except Exception:
        gql_by_repo = {r: {} for r in repos}
    result, missing = ExportIssueMap(), []
    unavailable: list = []
    rate_limited_run = False
    for repo, numbers in repo_to_numbers.items():
        if not repo or not numbers:
            continue
        got = gql_by_repo.get(repo, {})
        repo_limited = bool(getattr(got, "rate_limited", False))
        if repo_limited:
            rate_limited_run = True
            unavailable.append(repo)
        for n in numbers:
            if n in got:
                result[(repo, n)] = got[n]
            elif not repo_limited:
                missing.append((repo, n))
    # Rate limits are account-wide: once any chunk was throttled, no repo
    # gets per-issue calls. Otherwise cap the fallback for the whole run.
    if missing and not rate_limited_run:
        attempted = missing[:EXPORT_FALLBACK_CAP]
        stop = threading.Event()
        result.update(fetch_issues_concurrent(
            attempted, max_workers=max_workers, stop=stop))
        lost = missing[EXPORT_FALLBACK_CAP:]
        if stop.is_set():  # throttled mid-fallback: unfetched numbers are unknown
            lost = lost + [k for k in attempted if k not in result]
        for repo in dict.fromkeys(r for r, _ in lost):
            if repo not in unavailable:
                unavailable.append(repo)
    result.unavailable_repos = unavailable
    return result


def fetch_open_issues(repo: str, limit: int = 1000) -> Optional[list[dict]]:
    """All OPEN issues for `repo` as gh rows ({number,title,assignees,milestone,state,labels}).
    One `gh issue list` call. Never raises.

    Returns `None` when the fetch could not be completed — bad repo slug shape,
    `gh` missing/erroring, timeout, non-zero exit, empty stdout, or malformed
    JSON — so callers can distinguish "GitHub confirmed zero open issues" from
    "we don't actually know." Returns `[]` (or a populated list) only when `gh`
    genuinely reported success.
    """
    if not _REPO_RE.match(repo or ""):
        return None
    try:
        proc = _gh_run(
            ["gh", "issue", "list", "--repo", repo,
             "--state", "open",
             "--json", "number,title,state,assignees,milestone,labels",
             "--limit", str(limit)])
    except Exception:
        return None
    if proc.returncode != 0:
        rate_limit.note_gh_failure((proc.stderr or "") + (proc.stdout or ""))
        return None
    if not proc.stdout.strip():
        return None
    try:
        return json.loads(proc.stdout)
    except json.JSONDecodeError:
        return None


# One query per repo; measured at 1 rate-limit point (#663).
_GQL_PR_FIELDS = (
    " number title url author { __typename login } state isDraft headRefName baseRefName"
    " updatedAt reviewDecision mergeable body"
    " closingIssuesReferences(first: 20) { nodes { number repository { nameWithOwner } } }"
    " commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }"
)

CLOSED_PR_DAYS = 14


def _open_prs_query(include_closed: bool) -> str:
    """One query for the open PRs, who is asked to review them and, on request,
    the recently closed ones (#706). `@me` covers team review requests."""
    closed_var = ", $closed: String!" if include_closed else ""
    closed = (
        " closed: search(query: $closed, type: ISSUE, first: 50) {"
        " issueCount nodes { ... on PullRequest {" + _GQL_PR_FIELDS + " } } }"
    ) if include_closed else ""
    return (
        "query($owner: String!, $name: String!, $requested: String!" + closed_var + ") {"
        " rateLimit { limit remaining resetAt }"
        " viewer { login }"
        " requested: search(query: $requested, type: ISSUE, first: 100) {"
        " nodes { ... on PullRequest { number } } }"
        + closed +
        " repository(owner: $owner, name: $name) {"
        " nameWithOwner"
        " pullRequests(states: OPEN, first: 50, orderBy: {field: UPDATED_AT, direction: DESC}) {"
        " totalCount nodes {" + _GQL_PR_FIELDS + " } } } }"
    )


_CHECK_STATES = {"SUCCESS": "passing", "FAILURE": "failing", "ERROR": "failing",
                 "PENDING": "running", "EXPECTED": "running"}


def _closes_issues(node: dict, repo: str) -> list:
    """Issues a PR closes, as [{repo, number}]. GitHub links them only for PRs
    into the default branch, so the body is parsed too (PRs into `dev`)."""
    refs = [((ref.get("repository") or {}).get("nameWithOwner") or repo, ref.get("number"))
            for ref in (node.get("closingIssuesReferences") or {}).get("nodes") or [] if ref]
    refs += [(m.group(1) or repo, int(m.group(2)))
             for m in _CLOSING_ANY_RE.finditer(node.get("body") or "")]
    seen, out = set(), []
    for ref_repo, number in refs:
        key = (ref_repo.lower(), number)
        if number is None or key in seen:
            continue
        seen.add(key)
        out.append({"repo": repo if ref_repo.lower() == repo.lower() else ref_repo,
                    "number": number})
    return out


def _normalize_pr(node: dict, repo: str, viewer: str = "", requested=()) -> dict:
    commits = (node.get("commits") or {}).get("nodes") or []
    rollup = ((commits[0] or {}).get("commit") or {}).get("statusCheckRollup") if commits else None
    return {
        "number": node.get("number"),
        "title": node.get("title") or "",
        "url": node.get("url"),
        "author": (node.get("author") or {}).get("login"),
        "author_is_bot": (node.get("author") or {}).get("__typename") == "Bot",
        "state": (node.get("state") or "OPEN").lower(),
        "mine": node.get("number") in requested
                or bool(viewer) and (node.get("author") or {}).get("login") == viewer,
        "is_draft": bool(node.get("isDraft")),
        "head_ref": node.get("headRefName"),
        "base_ref": node.get("baseRefName"),
        "updated_at": node.get("updatedAt"),
        "review_decision": node.get("reviewDecision"),
        "checks": _CHECK_STATES.get((rollup or {}).get("state")),
        "mergeable": node.get("mergeable"),
        "closes_issues": _closes_issues(node, repo),
    }


def _rate_limit_field(raw) -> Optional[dict]:
    """The query's own `rateLimit` block in the export's `github_rate_limit` shape."""
    try:
        reset = datetime.strptime(raw["resetAt"], "%Y-%m-%dT%H:%M:%SZ")
        budget = {"remaining": int(raw["remaining"]), "limit": int(raw["limit"]),
                  "reset_epoch": int(reset.replace(tzinfo=timezone.utc).timestamp())}
    except (KeyError, TypeError, ValueError):
        return None
    return rate_limit.export_field(budget, False)


def fetch_open_prs(repo: str, include_closed: bool = False) -> tuple:
    """The 50 most recently updated OPEN pull requests of `repo`, plus up to 50
    merged or closed in the last CLOSED_PR_DAYS when asked. Never raises.

    Returns (result, None) on success, else (None, kind) with kind one of
    "config" (bad slug), "rate_limit" or "fetch" — a failure is never an empty
    list. Any GraphQL error fails the whole call: a partly filled answer could
    show a failing pull request as merely "Open".
    """
    if not _valid_repo(repo):
        return None, "config"
    owner, name = repo.split("/", 1)
    scope = "repo:%s is:pr " % repo
    argv = ["gh", "api", "graphql", "-f", "query=" + _open_prs_query(include_closed),
            "-f", "owner=" + owner, "-f", "name=" + name,
            "-f", "requested=" + scope + "is:open review-requested:@me"]
    if include_closed:
        since = datetime.now(timezone.utc) - timedelta(days=CLOSED_PR_DAYS)
        argv += ["-f", "closed=%sis:closed closed:>=%s sort:updated-desc"
                 % (scope, since.strftime("%Y-%m-%d"))]
    try:
        proc = _gh_run(argv)
        if _is_rate_limited(proc):
            return None, "rate_limit"
        data = json.loads(proc.stdout)
        if _is_rate_limited(data):
            return None, "rate_limit"
        if proc.returncode != 0 or data.get("errors"):
            return None, "fetch"
        # `repository` follows a rename but `repo:` search does not: ask again
        # under the new name rather than list nothing.
        real = data["data"]["repository"].get("nameWithOwner") or repo
        if real.lower() != repo.lower():
            return fetch_open_prs(real, include_closed)
        conn = data["data"]["repository"]["pullRequests"]
        viewer = (data["data"].get("viewer") or {}).get("login") or ""
        requested = {n.get("number") for n in
                     (data["data"].get("requested") or {}).get("nodes") or [] if n}
        prs = [_normalize_pr(n, repo, viewer, requested) for n in conn["nodes"] if n]
        total = int(conn["totalCount"])
        closed = data["data"]["closed"] if include_closed else {"nodes": [], "issueCount": 0}
        # The search index lags: a just-reopened PR can be in both lists.
        listed = {p["number"] for p in prs}
        prs += [_normalize_pr(n, repo, viewer) for n in closed["nodes"]
                if n and n.get("number") not in listed]
        closed_truncated = int(closed["issueCount"]) > len(closed["nodes"])
    except Exception:
        return None, "fetch"
    return {
        "prs": prs,
        "total_count": total,
        "truncated": total > len(conn["nodes"]),
        "closed_days": CLOSED_PR_DAYS if include_closed else None,
        "closed_truncated": closed_truncated,
        "github_rate_limit": _rate_limit_field(data["data"].get("rateLimit")),
    }, None


def fetch_milestones(repo: str) -> Optional[list[dict]]:
    """All milestones for `repo` as [{title, due_on, state}], open and closed.
    One `gh api` call. Never raises.

    Returns `None` when the fetch could not be completed (bad slug, `gh`
    missing/erroring, timeout, malformed JSON), so callers can tell "this repo
    has no milestones" from "we don't know" — the same contract as
    `fetch_open_issues`. An inversion report built on an unknown milestone set
    would be worse than no report.
    """
    if not _REPO_RE.match(repo or ""):
        return None
    try:
        proc = subprocess.run(
            ["gh", "api", f"repos/{repo}/milestones",
             "--paginate", "-X", "GET", "-f", "state=all",
             "--jq", "[.[] | {title, due_on, state}]"],
            capture_output=True, text=True, timeout=GH_TIMEOUT,
        )
    except Exception:
        return None
    if proc.returncode != 0 or not proc.stdout.strip():
        return None
    rows: list = []
    # --paginate with --jq emits one JSON array per page, newline-separated.
    for line in proc.stdout.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            page = json.loads(line)
        except json.JSONDecodeError:
            return None
        if isinstance(page, list):
            rows.extend(page)
        elif isinstance(page, dict):
            rows.append(page)
    return rows


def milestone_rank(milestones: Optional[list[dict]]) -> dict:
    """Map milestone title -> sort rank (lower ships sooner).

    Ordered by `due_on` ascending, with undated milestones last, ties broken on
    title so the result is stable. A repo whose milestones carry no due dates
    therefore falls back to title order, which for `vX.Y.Z - Name` conventions
    is already chronological.

    Returns {} when `milestones` is None or empty — callers must treat an empty
    rank map as "cannot compare" rather than "everything is equal".
    """
    if not milestones:
        return {}
    def key(m: dict):
        due = m.get("due_on") or ""
        return (0, due, m.get("title") or "") if due else (1, "", m.get("title") or "")
    ordered = sorted((m for m in milestones if m.get("title")), key=key)
    return {m["title"]: i for i, m in enumerate(ordered)}


def fetch_open_issues_concurrent(repos: Iterable[str], max_workers: int = MAX_FETCH_WORKERS) -> dict:
    """Fetch fetch_open_issues() for each of `repos` concurrently, deduped
    (first-seen order irrelevant — result is keyed by repo). Returns
    {repo: list[dict] | None} — None for a repo whose fetch failed (see
    fetch_open_issues), so callers can distinguish a failed fetch from a
    confirmed-empty repo. Empty/falsy repos filtered; empty input -> {}.
    Never raises — fetch_open_issues() is itself fail-soft per repo."""
    unique_repos = list(dict.fromkeys(r for r in repos if r))
    if not unique_repos:
        return {}
    with ThreadPoolExecutor(max_workers=min(max_workers, len(unique_repos))) as ex:
        results = list(ex.map(fetch_open_issues, unique_repos))
    return dict(zip(unique_repos, results))


def fetch_recent_issues(repo: str, since_iso: str, extra_labels: Optional[list[str]] = None) -> list[dict]:
    """Fetch issues created since `since_iso` (date YYYY-MM-DD)."""
    if not _valid_repo(repo):
        return []
    search = f"created:>={since_iso}"
    cmd = ["gh", "issue", "list", "--repo", repo,
           "--state", "all",
           "--search", search,
           "--limit", "50",
           "--json", "number,title,labels,createdAt,milestone,url"]
    if extra_labels:
        for lab in extra_labels:
            cmd.extend(["--label", lab])
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=GH_TIMEOUT)
    except Exception:
        return []
    if proc.returncode != 0:
        return []
    return json.loads(proc.stdout) if proc.stdout.strip() else []


_VIS_CACHE: dict = {}


def repo_visibility(repo: str) -> Optional[str]:
    """Best-effort repo visibility ('PUBLIC'/'PRIVATE') via gh; None if unknown.
    Memoized per process. Never raises — unknown visibility is a valid answer."""
    if not repo:
        return None
    if repo in _VIS_CACHE:
        return _VIS_CACHE[repo]
    if not _valid_repo(repo):
        _VIS_CACHE[repo] = None
        return None
    try:
        proc = _gh_run(["gh", "repo", "view", repo, "--json", "visibility"])
    except Exception:
        # Timeout / spawn failure → unknown visibility. needs_confirm() fails
        # CLOSED on None (it still prompts), so this never weakens the gate.
        _VIS_CACHE[repo] = None
        return None
    vis = None
    if proc.returncode == 0 and proc.stdout.strip():
        try:
            vis = json.loads(proc.stdout).get("visibility")
        except json.JSONDecodeError:
            vis = None
    _VIS_CACHE[repo] = vis
    return vis


def fetch_visibility_concurrent(repos: Iterable[str], max_workers: int = MAX_FETCH_WORKERS) -> dict:
    """Fetch repo_visibility() for each of `repos` concurrently, deduped.
    Returns {repo: 'PUBLIC'|'PRIVATE'|None}. Empty/falsy repos filtered;
    empty input -> {}. Never raises — repo_visibility() is itself fail-soft.
    repo_visibility()'s own _VIS_CACHE dict may see a benign redundant gh
    call under a race on first-ever lookup for a repo (plain dict, no lock)
    — never incorrect data, just a duplicate subprocess in the rare case two
    threads both miss the cache for the same repo simultaneously."""
    unique_repos = list(dict.fromkeys(r for r in repos if r))
    if not unique_repos:
        return {}
    with ThreadPoolExecutor(max_workers=min(max_workers, len(unique_repos))) as ex:
        results = list(ex.map(repo_visibility, unique_repos))
    return dict(zip(unique_repos, results))


def repo_full_name(slug: str) -> Optional[str]:
    """Live GitHub identity check via `gh api repos/<slug> --jq .full_name`.

    Returns the repo's current canonical `owner/repo` — following GitHub's own
    rename redirect if `slug` was renamed and the redirect is still live — or
    None on any failure (404, no access, rate-limited, offline, bad slug
    shape). Never raises. Used by `doctor` to detect a GitHub-confirmed rename;
    NOT a stable identity check (see doctor's own docs) — a slug that was
    reused by an unrelated repo after the redirect lapses is indistinguishable
    from a genuine rename here.
    """
    if not _valid_repo(slug):
        return None
    try:
        proc = subprocess.run(
            ["gh", "api", f"repos/{slug}", "--jq", ".full_name"],
            capture_output=True, text=True, timeout=GH_TIMEOUT,
        )
    except Exception:
        return None
    if proc.returncode != 0:
        return None
    return proc.stdout.strip() or None


def extract_priority(labels: list[dict]) -> str:
    label_names = {lbl["name"] for lbl in labels}
    for p in PRIORITY_LABELS:
        if p in label_names:
            return p.split("/")[1]
    return DEFAULT_PRIORITY


def short_milestone(milestone) -> str:
    """Extract a compact milestone tag from a gh milestone object.

    gh returns milestone as `{"title": "v0.4.0 — MVP Go-Live Gate", ...}` or null.
    The leading token (e.g. `v0.4.0`) is what tracks declare in
    `milestone_alignment:`, so it's the natural form to show in tight per-issue
    lines. Returns "" when milestone is missing or has no title.
    """
    if not milestone:
        return ""
    title = milestone.get("title") if isinstance(milestone, dict) else None
    if not title:
        return ""
    return title.split()[0] if title.split() else ""


def format_assignees(issue: dict) -> str:
    """Render a canonical-table assignee cell from an issue's assignees.

    Returns `@login, @login` for one or more assignees, or `—` when there are
    none (or the issue dict is missing). Matches the placeholder used by
    canonicalize so appended rows are visually consistent.
    """
    assignees = (issue or {}).get("assignees") or []
    logins = [f"@{a['login']}" for a in assignees if a.get("login")]
    return ", ".join(logins) if logins else "—"


def state_to_status_label(state: str) -> str:
    """Map a GitHub issue/PR state to a human-readable status label.

    CLOSED and MERGED both map to ✅ Shipped (gh treats PRs as a kind of
    issue, so issue-API responses can return MERGED for PR refs).
    """
    s = (state or "OPEN").upper()
    if s in ("CLOSED", "MERGED"):
        return "✅ Shipped"
    return "🔲 Open"


def create_issue(repo: str, title: str, body: str) -> Optional[str]:
    """Open a GitHub issue via `gh issue create`. Returns the issue URL, or None
    on failure. Reuses the user's `gh` auth; never touches tokens."""
    if not _valid_repo(repo):
        return None
    try:
        proc = subprocess.run(
            ["gh", "issue", "create", "--repo", repo, "--title", title, "--body", body],
            capture_output=True, text=True, timeout=GH_TIMEOUT,
        )
    except Exception:
        return None
    if proc.returncode != 0:
        return None
    return proc.stdout.strip() or None
