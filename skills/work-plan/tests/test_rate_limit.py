"""Tests for GitHub rate-limit detection (#630, CLI half). Offline: gh is mocked."""
import io
import json
import sys
import unittest
from contextlib import redirect_stdout, redirect_stderr
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

SKILL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILL_ROOT))

from lib import rate_limit
import commands.export as export_cmd
from commands import list_open_issues


def _proc(rc=0, out="", err=""):
    return SimpleNamespace(returncode=rc, stdout=out, stderr=err)


class ReadBudgetTest(unittest.TestCase):
    def test_parses_normal_output(self):
        with patch("lib.rate_limit.subprocess.run", return_value=_proc(0, "4200\t5000\t1796158368\n")) as m:
            b = rate_limit.read_graphql_budget()
        self.assertEqual(b, {"remaining": 4200, "limit": 5000, "reset_epoch": 1796158368})
        cmd = m.call_args[0][0]
        self.assertEqual(cmd[:3], ["gh", "api", "rate_limit"])
        self.assertIn("timeout", m.call_args[1])

    def test_malformed_output_is_none(self):
        for out in ["", "garbage", "1\t2", "a\tb\tc", "null\tnull\tnull"]:
            with patch("lib.rate_limit.subprocess.run", return_value=_proc(0, out)):
                self.assertIsNone(rate_limit.read_graphql_budget(), out)

    def test_gh_failure_is_none(self):
        with patch("lib.rate_limit.subprocess.run", return_value=_proc(1, "", "boom")):
            self.assertIsNone(rate_limit.read_graphql_budget())

    def test_exception_is_none(self):
        with patch("lib.rate_limit.subprocess.run", side_effect=FileNotFoundError):
            self.assertIsNone(rate_limit.read_graphql_budget())


class IsRateLimitErrorTest(unittest.TestCase):
    def test_matches_real_gh_output(self):
        for text in [
            "GraphQL: API rate limit already exceeded for user ID 169007677.",
            "gh: API rate limit already exceeded for user ID 169007677.",
            "HTTP 403: API rate limit exceeded for 1.2.3.4. (https://api.github.com/graphql)",
            "HTTP 403: You have exceeded a secondary rate limit. Please wait a few minutes before you try again.",
            '{"errors":[{"type":"RATE_LIMIT","code":"graphql_rate_limit","message":"x"}]}',
            "You have triggered an abuse detection mechanism",
            "HTTP 429: Too Many Requests",
        ]:
            self.assertTrue(rate_limit.is_rate_limit_error(text), text)

    def test_near_misses_do_not_match(self):
        for text in [
            "GraphQL: Could not resolve to a Repository with the name 'a/b'.",
            "HTTP 404: Not Found",
            "HTTP 403: Resource not accessible by integration",
            "gh: not logged in",
            "", None,
        ]:
            self.assertFalse(rate_limit.is_rate_limit_error(text), text)


class FormatMessageTest(unittest.TestCase):
    def test_includes_clock_time_without_leading_zero(self):
        msg = rate_limit.format_message(1796158368)
        self.assertRegex(msg, r"^GitHub's request limit is used up\. It resets at [1-9]\d?:\d\d (AM|PM)\.$")

    def test_unknown_reset(self):
        self.assertEqual(rate_limit.format_message(None),
                         "GitHub's request limit is used up. Try again later.")


def _track():
    return SimpleNamespace(
        name="alpha", repo="org/r", tier="private", path=Path("alpha.md"),
        folder="myrepo", has_frontmatter=True,
        meta={"status": "active", "launch_priority": "P2", "milestone_alignment": "v1",
              "blockers": [], "next_up": [], "github": {"repo": "org/r", "issues": [1]}},
    )


_ISSUE = {"number": 1, "title": "A", "state": "OPEN", "assignees": [], "milestone": None}


class ExportBudgetTest(unittest.TestCase):
    def _run(self, budget):
        with patch("commands.export.load_config", return_value={}), \
             patch("commands.export.discover_tracks", return_value=[_track()]), \
             patch("commands.export.rate_limit.read_graphql_budget", return_value=budget), \
             patch("commands.export.fetch_export_issues", return_value={("org/r", 1): _ISSUE}) as fei, \
             patch("commands.export.fetch_visibility_concurrent", return_value={"org/r": "PUBLIC"}) as fv, \
             patch("commands.export.fetch_open_issues_concurrent", return_value={"org/r": []}) as fo, \
             patch("commands.export.hot_issue_numbers", return_value=set()), \
             patch("lib.rate_limit.subprocess.run", side_effect=AssertionError("no gh")), \
             patch("lib.github_state.subprocess.run", side_effect=AssertionError("no gh")):
            buf = io.StringIO()
            with redirect_stdout(buf):
                rc = export_cmd.run(["--json"])
        return rc, json.loads(buf.getvalue()), (fei, fv, fo)

    def test_low_budget_skips_every_github_phase(self):
        rc, out, mocks = self._run({"remaining": 12, "limit": 5000, "reset_epoch": 1796158368})
        self.assertEqual(rc, 0)
        for m in mocks:
            m.assert_not_called()
        self.assertEqual(out["schema"], 1)
        self.assertEqual(out["tracks"][0]["name"], "alpha")
        self.assertEqual(out["tracks"][0]["issues"], [])
        self.assertEqual(out["github_fetch_errors"], ["org/r"])
        self.assertEqual(out["github_rate_limit"], {
            "remaining": 12, "limit": 5000, "reset_epoch": 1796158368,
            "reset_iso": "2026-12-01T20:52:48Z", "skipped": True})

    def test_threshold_boundary(self):
        rc, out, mocks = self._run({"remaining": rate_limit.LOW_BUDGET_THRESHOLD, "limit": 5000, "reset_epoch": 1})
        self.assertFalse(out["github_rate_limit"]["skipped"])
        mocks[0].assert_called_once()

    def test_threshold_is_250(self):
        self.assertEqual(rate_limit.LOW_BUDGET_THRESHOLD, 250)
        rc, out, mocks = self._run({"remaining": 249, "limit": 5000, "reset_epoch": 1})
        self.assertTrue(out["github_rate_limit"]["skipped"])
        mocks[0].assert_not_called()

    def test_healthy_budget_exports_as_before_with_budget_field(self):
        rc, out, mocks = self._run({"remaining": 4000, "limit": 5000, "reset_epoch": 1796158368})
        self.assertEqual(rc, 0)
        for m in mocks:
            m.assert_called_once()
        self.assertEqual([i["number"] for i in out["tracks"][0]["issues"]], [1])
        self.assertEqual(out["github_fetch_errors"], [])
        self.assertFalse(out["github_rate_limit"]["skipped"])
        self.assertEqual(out["github_rate_limit"]["remaining"], 4000)

    def test_unreadable_budget_behaves_as_before(self):
        rc, out, mocks = self._run(None)
        self.assertEqual(rc, 0)
        for m in mocks:
            m.assert_called_once()
        self.assertEqual(out["github_fetch_errors"], [])
        self.assertIsNone(out["github_rate_limit"])


class ListOpenIssuesRateLimitTest(unittest.TestCase):
    def _run(self, gh_result, budget=None):
        err, out = io.StringIO(), io.StringIO()
        with patch("lib.github_state.subprocess.run", return_value=gh_result), \
             patch("commands.list_open_issues.rate_limit.read_graphql_budget", return_value=budget), \
             redirect_stdout(out), redirect_stderr(err):
            rc = list_open_issues.run(["--repo=org/r"])
        return rc, out.getvalue(), err.getvalue()

    def test_rate_limit_failure_prints_plain_message(self):
        rc, out, err = self._run(
            _proc(1, "", "GraphQL: API rate limit already exceeded for user ID 1."),
            budget={"remaining": 0, "limit": 5000, "reset_epoch": 1796158368})
        self.assertEqual(rc, 1)
        self.assertRegex(err, r"GitHub's request limit is used up\. It resets at ")
        body = json.loads(out)
        self.assertTrue(body["rate_limited"])
        self.assertEqual(body["reset_epoch"], 1796158368)
        self.assertEqual(body["issues"], [])
        self.assertIn("request limit", body["error"])

    def test_rate_limit_with_unreadable_budget(self):
        rc, out, err = self._run(_proc(1, "", "HTTP 403: API rate limit exceeded"))
        self.assertEqual(rc, 1)
        self.assertIn("Try again later", err)
        self.assertIsNone(json.loads(out)["reset_epoch"])

    def test_other_failure_unchanged(self):
        rc, out, err = self._run(_proc(1, "", "GraphQL: Could not resolve to a Repository"))
        self.assertEqual(rc, 1)
        self.assertEqual(err, "")
        body = json.loads(out)
        self.assertNotIn("rate_limited", body)
        self.assertEqual(body["error"], "could not fetch open issues from GitHub (gh call failed)")

    def test_success_unchanged(self):
        rc, out, err = self._run(_proc(0, json.dumps([{"number": 5, "title": "t", "state": "OPEN",
                                                       "assignees": [], "milestone": None}])))
        self.assertEqual(rc, 0)
        self.assertEqual(err, "")
        self.assertEqual(json.loads(out)["issues"][0]["number"], 5)


if __name__ == "__main__":
    unittest.main()
