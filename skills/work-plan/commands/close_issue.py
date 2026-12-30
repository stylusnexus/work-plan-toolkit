"""close-issue — close a GitHub issue via `gh`, optionally with a comment (#305).

⚠️ A GitHub-mutating command (the others: `in-progress`, and `plan-status --issues`).
Most of the toolkit is read-only on GitHub. PRs merged to `dev` don't auto-close issues (GitHub only
auto-closes from the default branch, `main`), so done-but-OPEN issues pile up;
this closes one explicitly.

The gate is the caller's: the VS Code viewer shows a mandatory "Close on GitHub?"
modal before every close. There is no needs_confirm token here — unlike the plan
frontmatter writers, closing doesn't leak private content to a public repo (the
issue already lives there), so the unconditional UI modal is the right guard
rather than the public-only token dance.

`--verify "<cmd>"` closes only when the command exits 0, run from the repo's
local clone. Because it runs a command and posts it in a comment, a public or
unknown repo needs a confirm token first.

Usage:
    work_plan.py close-issue --repo=<key|slug> [--reason=completed|not_planned] [--comment=<text>]
                             [--verify "<cmd>"] [--confirm=<token>] -- <number>
"""
import json
import sys
from pathlib import Path

from lib import config as config_mod
from lib import github_state
from lib.prompts import parse_flags
from lib.verify_command import run_check, VerifyError, TIMEOUT_SECONDS
from lib.write_guard import needs_confirm, make_token, valid_token

VALID_REASONS = {"completed", "not_planned"}
KNOWN = {"--repo", "--reason", "--comment", "--json", "--verify", "--confirm"}


def _resolve_slug(repo: str, cfg: dict):
    """A `--repo` value may be a github slug (owner/name) or a config folder key.
    A slug is used directly; a key is resolved to its slug via config."""
    if "/" in repo:
        return repo
    return config_mod.resolve_github_for_folder(repo, cfg)


def _join_verify(args: list) -> list:
    """Accept `--verify "<cmd>"` as well as `--verify=<cmd>`, before any `--`."""
    out, rest = [], list(args)
    while rest:
        arg = rest.pop(0)
        if arg == "--":
            return out + [arg] + rest
        if arg == "--verify" and rest and not rest[0].startswith("--"):
            arg = f"--verify={rest.pop(0)}"
        out.append(arg)
    return out


def _local_path(slug: str, cfg: dict):
    """The one configured clone for `slug`, or None."""
    found = [e["local"] for e in (cfg.get("repos") or {}).values()
             if e and e.get("local") and (e.get("github") or "").lower() == slug.lower()]
    path = Path(found[0]).expanduser() if len(found) == 1 else None
    return path if path and path.is_dir() else None


def _verify(command: str, slug: str, number: int, cfg: dict, confirm) -> tuple:
    """(exit code for the CLI, comment line). Code 0 with a line means close."""
    path = _local_path(slug, cfg)
    if not path:
        print(f"ERROR: --verify needs one configured local clone for {slug}. "
              "Nothing was checked or closed.", file=sys.stderr)
        return 1, None
    if needs_confirm(slug, cfg):
        token = make_token(slug, f"close-issue::{number}::{command}")
        if not (isinstance(confirm, str) and valid_token(
                confirm, slug, f"close-issue::{number}::{command}")):
            print(json.dumps({
                "needs_confirm": True, "token": token,
                "reason": f"{slug} is public or its visibility is unknown. This runs "
                          f"`{command}` on this machine and, if it passes, posts the "
                          "command in a comment."}))
            return 0, None
    try:
        code, tail = run_check(command, path)
    except VerifyError as e:
        print(f"ERROR: {e}. {slug}#{number} stays open.", file=sys.stderr)
        return 1, None
    if code != 0:
        why = f"timed out after {TIMEOUT_SECONDS}s" if code is None else f"exit {code}"
        if tail:
            encoding = sys.stdout.encoding or "utf-8"
            print(tail.encode(encoding, "replace").decode(encoding))
        print(f"ERROR: check failed ({why}). {slug}#{number} stays open.", file=sys.stderr)
        return 1, None
    fence = "`"
    while fence in command:
        fence += "`"
    pad = " " if len(fence) > 1 else ""
    return 0, f"Verified: {fence}{pad}{command}{pad}{fence} (exit 0)"


def run(args: list) -> int:
    flags, positional = parse_flags(_join_verify(args), KNOWN)

    repo = flags.get("--repo")
    if not repo or repo is True:
        print("ERROR: --repo=<key|slug> is required.", file=sys.stderr)
        return 2
    if not positional:
        print("usage: work_plan.py close-issue --repo=<key|slug> "
              "[--reason=completed|not_planned] [--comment=<text>] "
              "[--verify \"<cmd>\"] -- <number>",
              file=sys.stderr)
        return 2
    # Anything extra may be a misplaced or misspelled --verify. Never close past it.
    if len(positional) > 1:
        print(f"ERROR: unexpected {' '.join(positional[1:])!r}. Flags go before `--`. "
              "Nothing was closed.", file=sys.stderr)
        return 2
    try:
        number = int(positional[0])
    except (TypeError, ValueError):
        print(f"ERROR: issue number must be an integer (got {positional[0]!r}).",
              file=sys.stderr)
        return 2

    reason = flags.get("--reason")
    if reason is True or (reason is not None and reason not in VALID_REASONS):
        print("ERROR: --reason must be 'completed' or 'not_planned'.", file=sys.stderr)
        return 2
    comment = flags.get("--comment")
    comment = comment if isinstance(comment, str) else None
    command = flags.get("--verify")
    if command is True or (command is not None and not command.strip()):
        print("ERROR: --verify needs a command.", file=sys.stderr)
        return 2

    try:
        cfg = config_mod.load_config()
    except config_mod.ConfigError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        return 1

    slug = _resolve_slug(repo, cfg)
    if not slug:
        print(f"ERROR: could not resolve a github slug for --repo={repo!r}.", file=sys.stderr)
        return 1

    if command:
        status, verified = _verify(command, slug, number, cfg, flags.get("--confirm"))
        if verified is None:
            return status
        comment = f"{comment}\n\n{verified}" if comment else verified

    ok, message = github_state.close_issue(slug, number, reason=reason, comment=comment)
    if not ok:
        print(f"ERROR: failed to close {slug}#{number}: {message}", file=sys.stderr)
        return 1

    suffix = " with comment" if comment else ""
    print(json.dumps({"closed": number, "repo": slug, "reason": reason or "completed"})
          if flags.get("--json")
          else f"✓ closed {slug}#{number}{suffix}.")
    return 0
