"""list-prs subcommand — emit a configured repo's open pull requests as JSON.

The read surface for the VS Code viewer's Pull Requests view (#663). One `gh`
GraphQL query per call, derived live. Read-only. Never writes anything.
"""
import json
import sys

from lib import rate_limit
from lib.config import load_config, resolve_github_for_folder
from lib.github_state import fetch_open_prs
from lib.prompts import parse_flags


def run(args: list[str]) -> int:
    flags, _ = parse_flags(args, {"--repo", "--json", "--include-closed"})

    key = flags.get("--repo")
    if not key or key is True:
        return _fail({}, "config", "list-prs requires --repo=<key>", 2)

    repo = resolve_github_for_folder(key, load_config())
    base = {"repo_key": key, "repo": repo}
    if not repo:
        return _fail(base, "config", "no configured repo with key '%s'" % key, 2)

    rate_limit.reset_seen()
    result, kind = fetch_open_prs(repo, include_closed="--include-closed" in flags)
    if kind == "config":
        return _fail(base, kind, "'%s' is not an owner/name repo" % repo, 2)
    if kind == "rate_limit":
        budget = rate_limit.read_graphql_budget()
        message = rate_limit.format_message(budget["reset_epoch"] if budget else None)
        print(message, file=sys.stderr)
        return _fail(base, kind, message, 1, rate_limit.export_field(budget, True))
    if result is None:
        return _fail(base, "fetch", "could not fetch pull requests from GitHub (gh call failed)", 1)

    print(json.dumps(dict(base, error=None, error_kind=None, **result), indent=2))
    return 0


def _fail(base: dict, kind: str, message: str, code: int, budget=None) -> int:
    print(json.dumps(dict(
        base, prs=[], total_count=0, truncated=False,
        error=message, error_kind=kind, github_rate_limit=budget,
    ), indent=2))
    return code
