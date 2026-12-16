"""Tests for the list-prs subcommand (#663).

Mocks every `gh` call — runs offline, never touches the network.
"""
import io
import json
import subprocess
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch

SKILL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILL_ROOT))

import work_plan
from commands import list_prs
from lib import github_state

CFG = {"repos": {"wp": {"github": "o/r"}, "bad": {"github": "--evil"}}}


def _node(number=1, **over):
    node = {
        "number": number, "title": "T", "url": "https://github.com/o/r/pull/%d" % number,
        "author": {"login": "eve"}, "isDraft": False, "headRefName": "feat/x",
        "baseRefName": "dev", "updatedAt": "2026-12-16T10:00:00Z",
        "reviewDecision": None, "mergeable": "UNKNOWN", "body": "",
        "closingIssuesReferences": {"nodes": []},
        "commits": {"nodes": [{"commit": {"statusCheckRollup": None}}]},
    }
    node.update(over)
    return node


def _rollup(state):
    return {"nodes": [{"commit": {"statusCheckRollup": {"state": state}}}]}


def _payload(nodes, total=None, rate=None):
    return json.dumps({"data": {
        "rateLimit": rate,
        "repository": {"pullRequests": {
            "totalCount": len(nodes) if total is None else total,
            "nodes": nodes,
        }},
    }})


def _proc(stdout="", returncode=0, stderr=""):
    return subprocess.CompletedProcess([], returncode, stdout=stdout, stderr=stderr)


def _run(args, proc=None, budget=None, side_effect=None):
    with patch.object(list_prs, "load_config", return_value=CFG), \
            patch.object(github_state, "_gh_run", return_value=proc,
                         side_effect=side_effect) as gh, \
            patch.object(list_prs.rate_limit, "read_graphql_budget", return_value=budget):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            rc = list_prs.run(args)
    return rc, json.loads(out.getvalue()), gh


ARGS = ["--repo=wp", "--json"]


class ListPrsTest(unittest.TestCase):
    def test_emits_one_row_per_pull_request(self):
        rc, out, gh = _run(ARGS, _proc(_payload([_node(7)])))
        self.assertEqual(rc, 0)
        self.assertEqual((out["repo_key"], out["repo"]), ("wp", "o/r"))
        self.assertEqual(out["prs"], [{
            "number": 7, "title": "T", "url": "https://github.com/o/r/pull/7",
            "author": "eve", "is_draft": False, "head_ref": "feat/x", "base_ref": "dev",
            "updated_at": "2026-12-16T10:00:00Z", "review_decision": None,
            "checks": None, "mergeable": "UNKNOWN", "closes_issues": [],
        }])
        self.assertFalse(out["truncated"])
        self.assertIsNone(out["error"])
        self.assertIsNone(out["error_kind"])
        argv = gh.call_args[0][0]
        self.assertEqual(argv[:3], ["gh", "api", "graphql"])
        self.assertIn("owner=o", argv)
        self.assertIn("name=r", argv)
        self.assertEqual(gh.call_count, 1)

    def test_check_rollup_is_normalised(self):
        cases = {"SUCCESS": "passing", "FAILURE": "failing", "ERROR": "failing",
                 "PENDING": "running", "EXPECTED": "running"}
        for state, want in cases.items():
            _, out, _ = _run(ARGS, _proc(_payload([_node(commits=_rollup(state))])))
            self.assertEqual(out["prs"][0]["checks"], want, state)

    def test_deleted_author_is_null(self):
        _, out, _ = _run(ARGS, _proc(_payload([_node(author=None)])))
        self.assertIsNone(out["prs"][0]["author"])

    def test_closes_issues_merges_github_links_and_body(self):
        node = _node(
            body="Fixes #3 and closes: other/repo#4. See #9. Resolves O/R#5",
            closingIssuesReferences={"nodes": [
                {"number": 3, "repository": {"nameWithOwner": "o/r"}}]})
        _, out, _ = _run(ARGS, _proc(_payload([node])))
        self.assertEqual(out["prs"][0]["closes_issues"], [
            {"repo": "o/r", "number": 3},
            {"repo": "other/repo", "number": 4},
            {"repo": "o/r", "number": 5},
        ])

    def test_truncated_and_rate_limit_reported(self):
        rate = {"limit": 5000, "remaining": 100, "resetAt": "2026-12-16T11:00:00Z"}
        _, out, _ = _run(ARGS, _proc(_payload([_node()], total=80, rate=rate)))
        self.assertTrue(out["truncated"])
        self.assertEqual(out["total_count"], 80)
        self.assertEqual(out["github_rate_limit"], {
            "limit": 5000, "remaining": 100, "reset_epoch": 1797418800,
            "reset_iso": "2026-12-16T11:00:00Z", "skipped": False})

    def test_no_open_pull_requests_is_success(self):
        rc, out, _ = _run(ARGS, _proc(_payload([])))
        self.assertEqual((rc, out["prs"], out["error"]), (0, [], None))

    def test_failures_are_errors_not_empty_success(self):
        failures = [
            _proc(returncode=1, stderr="gh: boom"),
            _proc("not json"),
            _proc(json.dumps({"data": {"repository": None}})),
            _proc(json.dumps({"data": {"repository": None},
                              "errors": [{"message": "Could not resolve"}]})),
        ]
        for proc in failures:
            rc, out, _ = _run(ARGS, proc)
            self.assertEqual(rc, 1)
            self.assertEqual(out["error_kind"], "fetch")
            self.assertTrue(out["error"])

    def test_gh_timeout_is_a_fetch_error(self):
        rc, out, _ = _run(ARGS, side_effect=subprocess.TimeoutExpired("gh", 30))
        self.assertEqual((rc, out["error_kind"]), (1, "fetch"))

    def test_rate_limit_error_carries_reset_time(self):
        proc = _proc(returncode=1, stderr="gh: API rate limit already exceeded")
        rc, out, _ = _run(ARGS, proc, budget={"remaining": 0, "limit": 5000,
                                              "reset_epoch": 1797418800})
        self.assertEqual((rc, out["error_kind"]), (1, "rate_limit"))
        self.assertEqual(out["github_rate_limit"]["reset_epoch"], 1797418800)
        self.assertIn("resets at", out["error"])

    def test_unknown_key_and_bad_slug_never_call_gh(self):
        for args in (["--repo=nope"], ["--repo=bad"], []):
            rc, out, gh = _run(args)
            self.assertEqual((rc, out["error_kind"]), (2, "config"))
            gh.assert_not_called()

    def test_registered_everywhere(self):
        self.assertEqual(work_plan.SUBCOMMANDS["list-prs"], "commands.list_prs")
        self.assertIn("list-prs", [d[0] for d in work_plan.DESCRIPTIONS])
        self.assertIn("list-prs", work_plan._READONLY_SUBCOMMANDS)


if __name__ == "__main__":
    unittest.main()
