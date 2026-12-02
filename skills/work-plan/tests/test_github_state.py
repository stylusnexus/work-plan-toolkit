"""Tests for GitHub state — uses mocks (gh requires auth)."""
import json
import unittest
from unittest.mock import patch, MagicMock, call
import sys
from pathlib import Path

SKILL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILL_ROOT))

from lib.github_state import (
    fetch_issues, fetch_issue, fetch_issues_concurrent,
    fetch_repo_issues_graphql, fetch_export_issues, _normalize_gql_node,
    extract_priority, fetch_recent_issues, short_milestone,
    repo_visibility, _VIS_CACHE, fetch_open_issues, repo_full_name,
    fetch_visibility_concurrent, fetch_open_issues_concurrent,
    gh_auth_status,
    _GQL_FIELDS_LEAN, _GQL_FIELDS_FULL,
    _gql_query, _GQL_ISSUE_DEPS,
    _is_rate_limited, GH_MAX_CONCURRENT, EXPORT_FALLBACK_CAP,
)


class ExtractPriorityTest(unittest.TestCase):
    def test_p0_label(self):
        labels = [{"name": "priority/P0"}, {"name": "bug"}]
        self.assertEqual(extract_priority(labels), "P0")

    def test_no_priority_label_returns_p3(self):
        self.assertEqual(extract_priority([{"name": "bug"}]), "P3")

    def test_p2_label(self):
        self.assertEqual(extract_priority([{"name": "priority/P2"}]), "P2")


class ShortMilestoneTest(unittest.TestCase):
    def test_strips_dash_suffix(self):
        self.assertEqual(short_milestone({"title": "v0.4.0 — MVP Go-Live Gate"}), "v0.4.0")

    def test_returns_full_title_when_single_word(self):
        self.assertEqual(short_milestone({"title": "v1.0.0"}), "v1.0.0")

    def test_returns_empty_for_none(self):
        self.assertEqual(short_milestone(None), "")

    def test_returns_empty_for_missing_title(self):
        self.assertEqual(short_milestone({}), "")
        self.assertEqual(short_milestone({"title": ""}), "")

    def test_returns_empty_for_non_dict(self):
        self.assertEqual(short_milestone("v0.4.0"), "")


class FetchIssuesTest(unittest.TestCase):
    @patch("lib.github_state.subprocess.run")
    def test_returns_list(self, mock_run):
        mock_run.return_value = MagicMock(
            stdout='{"number": 4254, "state": "OPEN", "labels": [{"name": "priority/P0"}], "title": "polls"}',
            returncode=0,
        )
        result = fetch_issues("your-org/myproject", [4254])
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["number"], 4254)

    def test_empty_returns_empty(self):
        self.assertEqual(fetch_issues("your-org/myproject", []), [])


class FetchRecentIssuesTest(unittest.TestCase):
    @patch("lib.github_state.subprocess.run")
    def test_calls_gh_with_search(self, mock_run):
        mock_run.return_value = MagicMock(
            stdout='[{"number": 9999, "title": "new", "labels": [], "createdAt": "2026-04-28T10:00:00Z"}]',
            returncode=0,
        )
        result = fetch_recent_issues("your-org/myproject", since_iso="2026-04-27")
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["number"], 9999)
        called_args = mock_run.call_args[0][0]
        self.assertIn("created:>=2026-04-27", " ".join(called_args))


class RepoVisibilityTest(unittest.TestCase):
    @patch("lib.github_state.subprocess.run")
    def test_returns_public(self, m):
        _VIS_CACHE.clear()
        m.return_value = MagicMock(returncode=0, stdout='{"visibility":"PUBLIC"}')
        self.assertEqual(repo_visibility("o/r"), "PUBLIC")

    @patch("lib.github_state.subprocess.run")
    def test_none_on_failure(self, m):
        _VIS_CACHE.clear()
        m.return_value = MagicMock(returncode=1, stdout="", stderr="x")
        self.assertIsNone(repo_visibility("o/r"))

    def test_none_for_empty_repo(self):
        _VIS_CACHE.clear()
        self.assertIsNone(repo_visibility(""))
        self.assertIsNone(repo_visibility(None))

    @patch("lib.github_state.subprocess.run")
    def test_memoizes_result(self, m):
        _VIS_CACHE.clear()
        m.return_value = MagicMock(returncode=0, stdout='{"visibility":"PRIVATE"}')
        repo_visibility("o/r")
        repo_visibility("o/r")
        self.assertEqual(m.call_count, 1)


class FetchVisibilityConcurrentTest(unittest.TestCase):
    """Unit tests for the per-repo concurrent batch fetch_visibility_concurrent() (#424)."""

    @patch("lib.github_state.repo_visibility")
    def test_returns_keyed_dict_per_repo(self, mock_rv):
        mock_rv.side_effect = lambda r: {"org/a": "PUBLIC", "org/b": "PRIVATE"}.get(r)
        result = fetch_visibility_concurrent(["org/a", "org/b"])
        self.assertEqual(result, {"org/a": "PUBLIC", "org/b": "PRIVATE"})

    @patch("lib.github_state.repo_visibility")
    def test_dedupes_repeated_repos(self, mock_rv):
        mock_rv.return_value = "PUBLIC"
        fetch_visibility_concurrent(["org/a", "org/a", "org/a"])
        self.assertEqual(mock_rv.call_count, 1)

    @patch("lib.github_state.repo_visibility")
    def test_falsy_repos_filtered(self, mock_rv):
        mock_rv.return_value = "PUBLIC"
        result = fetch_visibility_concurrent(["org/a", None, "", "org/a"])
        self.assertEqual(list(result.keys()), ["org/a"])

    def test_empty_input_returns_empty_dict_no_gh_call(self):
        with patch("lib.github_state.repo_visibility") as mock_rv:
            self.assertEqual(fetch_visibility_concurrent([]), {})
            mock_rv.assert_not_called()

    @patch("lib.github_state.repo_visibility")
    def test_concurrency_bound_is_respected(self, mock_rv):
        """Peak simultaneous in-flight calls never exceeds max_workers, and
        does exceed 1 — proving work is genuinely bounded-concurrent, not
        serial (#424 acceptance criteria)."""
        import threading, time
        lock = threading.Lock()
        state = {"current": 0, "peak": 0}

        def _tracked(repo):
            with lock:
                state["current"] += 1
                state["peak"] = max(state["peak"], state["current"])
            time.sleep(0.05)
            with lock:
                state["current"] -= 1
            return "PUBLIC"
        mock_rv.side_effect = _tracked
        repos = [f"org/repo{i}" for i in range(10)]
        fetch_visibility_concurrent(repos, max_workers=3)
        self.assertLessEqual(state["peak"], 3)
        self.assertGreater(state["peak"], 1)


_ISSUE_JSON = '{"number": 1, "state": "OPEN", "labels": [], "title": "t", "milestone": null, "url": "u", "closedAt": null, "body": "", "updatedAt": "2026-01-01T00:00:00Z", "assignees": []}'
_ISSUE_DICT = {"number": 1, "state": "OPEN", "labels": [], "title": "t", "milestone": None, "url": "u", "closedAt": None, "body": "", "updatedAt": "2026-01-01T00:00:00Z", "assignees": []}


class FetchIssueTest(unittest.TestCase):
    """Unit tests for the single-issue primitive fetch_issue()."""

    @patch("lib.github_state.subprocess.run")
    def test_returns_dict_on_success(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout=_ISSUE_JSON)
        result = fetch_issue("org/repo", 1)
        self.assertIsNotNone(result)
        self.assertEqual(result["number"], 1)

    @patch("lib.github_state.subprocess.run")
    def test_returns_none_on_nonzero_returncode(self, mock_run):
        mock_run.return_value = MagicMock(returncode=1, stdout="", stderr="error")
        result = fetch_issue("org/repo", 1)
        self.assertIsNone(result)

    @patch("lib.github_state.subprocess.run")
    def test_returns_none_on_json_decode_error(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout="not-json{{{")
        result = fetch_issue("org/repo", 1)
        self.assertIsNone(result)

    @patch("lib.github_state.subprocess.run", side_effect=FileNotFoundError("gh not found"))
    def test_fetch_issue_returns_none_when_gh_missing(self, _):
        self.assertIsNone(fetch_issue("org/repo", 1))

    @patch("lib.github_state.subprocess.run")
    def test_calls_gh_with_correct_args(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout=_ISSUE_JSON)
        fetch_issue("org/repo", 42)
        args = mock_run.call_args[0][0]
        self.assertIn("gh", args)
        self.assertIn("42", args)
        self.assertIn("--repo", args)
        self.assertIn("org/repo", args)


class FetchIssuesConcurrentTest(unittest.TestCase):
    """Unit tests for the concurrent batch fetch fetch_issues_concurrent()."""

    def _make_fake_fetch(self, missing_num=None):
        """Return a fake fetch_issue that returns a canned dict or None."""
        def _fake(repo, number):
            if number == missing_num:
                return None
            return {"number": number, "state": "OPEN", "labels": [], "title": f"Issue {number}",
                    "milestone": None, "url": f"u/{number}", "closedAt": None, "body": "",
                    "updatedAt": "2026-01-01T00:00:00Z", "assignees": []}
        return _fake

    @patch("lib.github_state.fetch_issue")
    def test_returns_keyed_dict_for_successful_fetches(self, mock_fi):
        mock_fi.side_effect = self._make_fake_fetch()
        jobs = [("org/repo", 1), ("org/repo", 2)]
        result = fetch_issues_concurrent(jobs)
        self.assertIn(("org/repo", 1), result)
        self.assertIn(("org/repo", 2), result)
        self.assertEqual(result[("org/repo", 1)]["number"], 1)
        self.assertEqual(result[("org/repo", 2)]["number"], 2)

    @patch("lib.github_state.fetch_issue")
    def test_omits_none_results(self, mock_fi):
        mock_fi.side_effect = self._make_fake_fetch(missing_num=99)
        jobs = [("org/repo", 1), ("org/repo", 99)]
        result = fetch_issues_concurrent(jobs)
        self.assertIn(("org/repo", 1), result)
        self.assertNotIn(("org/repo", 99), result)

    @patch("lib.github_state.fetch_issue")
    def test_dedupes_duplicate_jobs(self, mock_fi):
        mock_fi.side_effect = self._make_fake_fetch()
        # same (repo, number) appears twice — should only call fetch_issue once
        jobs = [("org/repo", 5), ("org/repo", 5)]
        result = fetch_issues_concurrent(jobs)
        self.assertIn(("org/repo", 5), result)
        self.assertEqual(mock_fi.call_count, 1)

    @patch("lib.github_state.fetch_issue")
    def test_empty_jobs_returns_empty_dict(self, mock_fi):
        result = fetch_issues_concurrent([])
        self.assertEqual(result, {})
        mock_fi.assert_not_called()

    @patch("lib.github_state.fetch_issue")
    def test_different_repos_are_distinct_keys(self, mock_fi):
        mock_fi.side_effect = self._make_fake_fetch()
        jobs = [("org/repoA", 1), ("org/repoB", 1)]
        result = fetch_issues_concurrent(jobs)
        self.assertIn(("org/repoA", 1), result)
        self.assertIn(("org/repoB", 1), result)
        self.assertEqual(mock_fi.call_count, 2)

    @patch("lib.github_state.fetch_issue")
    def test_all_failures_returns_empty_dict(self, mock_fi):
        mock_fi.return_value = None
        jobs = [("org/repo", 10), ("org/repo", 11)]
        result = fetch_issues_concurrent(jobs)
        self.assertEqual(result, {})


class FetchIssuesAfterRefactorTest(unittest.TestCase):
    """Verify fetch_issues uses batched GraphQL + per-issue fallback."""

    @patch("lib.github_state.fetch_repo_issues_graphql")
    @patch("lib.github_state.fetch_issue")
    def test_gql_returns_all_no_fallback(self, mock_fetch_issue, mock_gql):
        """When GraphQL returns every number, no fallback calls needed."""
        mock_gql.return_value = {
            10: {"number": 10, "state": "OPEN", "labels": [], "title": "a"},
            20: {"number": 20, "state": "CLOSED", "labels": [], "title": "b"},
        }
        result = fetch_issues("org/repo", [10, 20])
        self.assertEqual(len(result), 2)
        self.assertEqual(result[0]["number"], 10)
        self.assertEqual(result[1]["number"], 20)
        mock_fetch_issue.assert_not_called()

    @patch("lib.github_state.fetch_repo_issues_graphql")
    @patch("lib.github_state.fetch_issue")
    def test_gql_partial_falls_back(self, mock_fetch_issue, mock_gql):
        """Numbers missing from GraphQL → per-issue fallback for each."""
        mock_gql.return_value = {
            10: {"number": 10, "state": "OPEN", "labels": []},
        }
        mock_fetch_issue.side_effect = [
            None,  # 20 not found via fallback
            {"number": 30, "state": "OPEN", "labels": []},
        ]
        result = fetch_issues("org/repo", [10, 20, 30])
        # 10 from GQL, 20 fallback returns None (no side_effect entry), 30 from fallback
        self.assertEqual(len(result), 2)
        self.assertEqual(result[0]["number"], 10)
        self.assertEqual(result[1]["number"], 30)
        # fetch_issue called for 20 and 30 (only numbers not in GQL)
        self.assertEqual(mock_fetch_issue.call_count, 2)

    @patch("lib.github_state.fetch_repo_issues_graphql")
    @patch("lib.github_state.fetch_issue")
    def test_gql_empty_falls_back_completely(self, mock_fetch_issue, mock_gql):
        """Empty GraphQL result → all numbers go to per-issue fallback."""
        mock_gql.return_value = {}
        mock_fetch_issue.side_effect = [
            {"number": 10, "state": "OPEN", "labels": []},
            {"number": 20, "state": "CLOSED", "labels": []},
        ]
        result = fetch_issues("org/repo", [10, 20])
        self.assertEqual(len(result), 2)
        self.assertEqual(result[0]["number"], 10)
        self.assertEqual(result[1]["number"], 20)
        self.assertEqual(mock_fetch_issue.call_count, 2)

    @patch("lib.github_state.fetch_repo_issues_graphql")
    @patch("lib.github_state.fetch_issue")
    def test_skips_failed_fallbacks(self, mock_fetch_issue, mock_gql):
        """Per-issue fallback returning None → skipped silently."""
        mock_gql.return_value = {}
        mock_fetch_issue.side_effect = [
            {"number": 10, "state": "OPEN", "labels": []},
            None,  # number 20 failed
            {"number": 30, "state": "OPEN", "labels": []},
        ]
        result = fetch_issues("org/repo", [10, 20, 30])
        self.assertEqual(len(result), 2)
        self.assertEqual(result[0]["number"], 10)
        self.assertEqual(result[1]["number"], 30)

    def test_empty_returns_empty(self):
        self.assertEqual(fetch_issues("org/repo", []), [])


def _gql_response(nodes: dict) -> str:
    """Build a GraphQL JSON response string from a {alias: node|None} dict."""
    return json.dumps({"data": {"repository": nodes}})


# A canned mixed response: an Issue, a MERGED PullRequest, and a null node.
_GQL_NODES = {
    "i487": {"number": 487, "title": "An issue", "state": "OPEN",
             "assignees": {"nodes": [{"login": "x"}]},
             "milestone": {"title": "v1.0 — gate"}},
    "i99": {"number": 99, "title": "A PR", "state": "MERGED",
            "assignees": {"nodes": []}, "milestone": None},
    "i1556": None,
}


class NormalizeGqlNodeTest(unittest.TestCase):
    """Unit tests for _normalize_gql_node()."""

    def test_none_node_returns_none(self):
        self.assertIsNone(_normalize_gql_node(None))

    def _in_review(self, *events):
        return _normalize_gql_node({
            "number": 5, "repository": {"nameWithOwner": "o/r"},
            "timelineItems": {"nodes": list(events)},
        })["in_review"]

    @staticmethod
    def _xref(body="Fixes #5", state="OPEN", draft=False, repo="o/r"):
        return {"__typename": "CrossReferencedEvent", "source": {
            "__typename": "PullRequest", "state": state, "isDraft": draft,
            "body": body, "repository": {"nameWithOwner": repo}}}

    def test_in_review_needs_open_non_draft_pr_with_closing_keyword(self):
        self.assertTrue(self._in_review(self._xref("Fixes #5")))
        self.assertTrue(self._in_review(self._xref("closes o/r#5")))
        self.assertTrue(self._in_review(self._xref("Resolved: #5")))
        self.assertFalse(self._in_review(self._xref("see #5")))
        self.assertFalse(self._in_review(self._xref("Fixes #55")))
        self.assertFalse(self._in_review(self._xref("Fixes #5", draft=True)))
        self.assertFalse(self._in_review(self._xref("Fixes #5", state="MERGED")))
        self.assertFalse(self._in_review(self._xref("Fixes #5", repo="x/y")))
        self.assertFalse(self._in_review(
            {"__typename": "CrossReferencedEvent", "source": {"__typename": "Issue"}}))
        self.assertFalse(self._in_review())

    def test_in_review_from_hand_linked_open_pr(self):
        pr = lambda **kw: {"__typename": "ConnectedEvent", "subject": {
            "__typename": "PullRequest", **kw}}
        self.assertTrue(self._in_review(pr(state="OPEN", isDraft=False)))
        self.assertFalse(self._in_review(pr(state="OPEN", isDraft=True)))

    def test_issue_node_normalized(self):
        out = _normalize_gql_node(_GQL_NODES["i487"])
        self.assertEqual(out["number"], 487)
        self.assertEqual(out["title"], "An issue")
        self.assertEqual(out["state"], "OPEN")
        self.assertEqual(out["assignees"], [{"login": "x"}])
        self.assertEqual(out["milestone"], {"title": "v1.0 — gate"})

    def test_pr_state_preserved(self):
        out = _normalize_gql_node(_GQL_NODES["i99"])
        self.assertEqual(out["state"], "MERGED")
        self.assertEqual(out["assignees"], [])
        self.assertIsNone(out["milestone"])

    def test_missing_milestone_is_none(self):
        out = _normalize_gql_node({"number": 1, "title": "t", "state": "OPEN"})
        self.assertIsNone(out["milestone"])


class FetchRepoIssuesGraphqlTest(unittest.TestCase):
    """Unit tests for the batched GraphQL primitive fetch_repo_issues_graphql()."""

    @patch("lib.github_state.subprocess.run")
    def test_returns_normalized_keyed_dict_null_omitted(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout=_gql_response(_GQL_NODES))
        result = fetch_repo_issues_graphql("org/repo", [487, 99, 1556])
        # null i1556 omitted
        self.assertEqual(set(result.keys()), {487, 99})
        # normalized shapes
        self.assertEqual(result[487]["assignees"], [{"login": "x"}])
        self.assertEqual(result[487]["milestone"], {"title": "v1.0 — gate"})
        # PR state preserved
        self.assertEqual(result[99]["state"], "MERGED")
        self.assertIsNone(result[99]["milestone"])

    @patch("lib.github_state.subprocess.run")
    def test_uses_gh_api_graphql(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout=_gql_response({}))
        fetch_repo_issues_graphql("org/repo", [1])
        args = mock_run.call_args[0][0]
        self.assertEqual(args[:3], ["gh", "api", "graphql"])

    @patch("lib.github_state.subprocess.run")
    def test_chunks_into_multiple_calls(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout=_gql_response({}))
        # 5 numbers, chunk=2 → 3 chunks → 3 subprocess calls
        fetch_repo_issues_graphql("org/repo", [1, 2, 3, 4, 5], chunk=2)
        self.assertEqual(mock_run.call_count, 3)

    @patch("lib.github_state.subprocess.run")
    def test_nonzero_returncode_chunk_yields_empty(self, mock_run):
        mock_run.return_value = MagicMock(returncode=1, stdout="", stderr="err")
        self.assertEqual(fetch_repo_issues_graphql("org/repo", [1, 2]), {})

    @patch("lib.github_state.subprocess.run")
    def test_empty_stdout_chunk_yields_empty(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout="   ")
        self.assertEqual(fetch_repo_issues_graphql("org/repo", [1, 2]), {})

    @patch("lib.github_state.subprocess.run")
    def test_non_json_chunk_yields_empty(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout="not-json{{{")
        self.assertEqual(fetch_repo_issues_graphql("org/repo", [1, 2]), {})

    @patch("lib.github_state.subprocess.run", side_effect=FileNotFoundError("gh not found"))
    def test_subprocess_exception_yields_empty(self, _):
        self.assertEqual(fetch_repo_issues_graphql("org/repo", [1, 2]), {})

    @patch("lib.github_state.subprocess.run")
    def test_invalid_repo_no_gh_call(self, mock_run):
        result = fetch_repo_issues_graphql("not-a-repo", [1, 2])
        self.assertEqual(result, {})
        mock_run.assert_not_called()

    @patch("lib.github_state.subprocess.run")
    def test_empty_numbers_no_gh_call(self, mock_run):
        result = fetch_repo_issues_graphql("org/repo", [])
        self.assertEqual(result, {})
        mock_run.assert_not_called()

    @patch("lib.github_state.subprocess.run")
    def test_non_int_numbers_yields_empty(self, mock_run):
        self.assertEqual(fetch_repo_issues_graphql("org/repo", ["not-a-number"]), {})
        mock_run.assert_not_called()


class FetchExportIssuesTest(unittest.TestCase):
    """Unit tests for the GraphQL-primary + per-issue fallback fetch_export_issues()."""

    def _make_map(self, *issues):
        """Build a {number: issue} map from a list of issue dicts."""
        return {i["number"]: i for i in issues}

    _ISSUE_1 = {"number": 1, "title": "First", "state": "OPEN", "assignees": [], "milestone": None}
    _ISSUE_2 = {"number": 2, "title": "Second", "state": "CLOSED", "assignees": [], "milestone": None}

    @patch("lib.github_state.fetch_issues_concurrent")
    @patch("lib.github_state.fetch_repo_issues_graphql")
    def test_graphql_called_once_per_repo(self, mock_gql, mock_fic):
        """fetch_repo_issues_graphql must be called ONCE per repo, not once per issue."""
        mock_gql.return_value = self._make_map(self._ISSUE_1, self._ISSUE_2)
        mock_fic.return_value = {}
        fetch_export_issues({"org/repo": [1, 2]})
        self.assertEqual(mock_gql.call_count, 1)

    @patch("lib.github_state.fetch_issues_concurrent")
    @patch("lib.github_state.fetch_repo_issues_graphql")
    def test_result_keyed_by_repo_number_tuple(self, mock_gql, mock_fic):
        mock_gql.return_value = self._make_map(self._ISSUE_1, self._ISSUE_2)
        mock_fic.return_value = {}
        result = fetch_export_issues({"org/repo": [1, 2]})
        self.assertIn(("org/repo", 1), result)
        self.assertIn(("org/repo", 2), result)
        self.assertEqual(result[("org/repo", 1)]["title"], "First")

    @patch("lib.github_state.fetch_issues_concurrent")
    @patch("lib.github_state.fetch_repo_issues_graphql")
    def test_missing_number_triggers_fallback(self, mock_gql, mock_fic):
        """A number absent from the GraphQL result goes to fetch_issues_concurrent."""
        mock_gql.return_value = self._make_map(self._ISSUE_1)  # only issue 1
        mock_fic.return_value = {("org/repo", 99): {"number": 99, "title": "Issue99",
                                                     "state": "CLOSED", "assignees": [],
                                                     "milestone": None}}
        result = fetch_export_issues({"org/repo": [1, 99]})
        self.assertIn(("org/repo", 1), result)        # from GraphQL
        self.assertIn(("org/repo", 99), result)       # from fallback
        self.assertEqual(result[("org/repo", 99)]["title"], "Issue99")
        mock_fic.assert_called_once()
        fallback_jobs = list(mock_fic.call_args[0][0])
        self.assertEqual(fallback_jobs, [("org/repo", 99)])

    @patch("lib.github_state.fetch_issues_concurrent")
    @patch("lib.github_state.fetch_repo_issues_graphql")
    def test_no_fallback_when_graphql_covers_all(self, mock_gql, mock_fic):
        mock_gql.return_value = self._make_map(self._ISSUE_1, self._ISSUE_2)
        mock_fic.return_value = {}
        fetch_export_issues({"org/repo": [1, 2]})
        mock_fic.assert_not_called()

    @patch("lib.github_state.fetch_issues_concurrent")
    @patch("lib.github_state.fetch_repo_issues_graphql")
    def test_multiple_repos_graphql_called_once_each(self, mock_gql, mock_fic):
        def _side(repo, numbers, max_workers=8):
            if repo == "org/repoA":
                return self._make_map(self._ISSUE_1)
            return self._make_map(self._ISSUE_2)
        mock_gql.side_effect = _side
        mock_fic.return_value = {}
        result = fetch_export_issues({"org/repoA": [1], "org/repoB": [2]})
        self.assertEqual(mock_gql.call_count, 2)
        self.assertIn(("org/repoA", 1), result)
        self.assertIn(("org/repoB", 2), result)

    @patch("lib.github_state.fetch_issues_concurrent")
    @patch("lib.github_state.fetch_repo_issues_graphql")
    def test_empty_input_returns_empty(self, mock_gql, mock_fic):
        result = fetch_export_issues({})
        self.assertEqual(result, {})
        mock_gql.assert_not_called()
        mock_fic.assert_not_called()

    @patch("lib.github_state.fetch_issues_concurrent")
    @patch("lib.github_state.fetch_repo_issues_graphql")
    def test_repo_with_empty_numbers_skipped(self, mock_gql, mock_fic):
        result = fetch_export_issues({"org/repo": []})
        self.assertEqual(result, {})
        mock_gql.assert_not_called()
        mock_fic.assert_not_called()

    @patch("lib.github_state.fetch_issues_concurrent")
    @patch("lib.github_state.fetch_repo_issues_graphql")
    def test_none_repo_skipped(self, mock_gql, mock_fic):
        result = fetch_export_issues({None: [1, 2]})
        self.assertEqual(result, {})
        mock_gql.assert_not_called()


class FetchOpenIssuesTest(unittest.TestCase):
    """Unit tests for fetch_open_issues() — all gh calls mocked."""

    _OPEN_ROWS = [
        {"number": 5, "title": "Open one", "state": "OPEN", "assignees": [], "milestone": None},
        {"number": 7, "title": "Open two", "state": "OPEN", "assignees": [{"login": "eve"}], "milestone": {"title": "v1.0"}},
    ]

    @patch("lib.github_state.subprocess.run")
    def test_returns_rows_on_success(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout=json.dumps(self._OPEN_ROWS))
        result = fetch_open_issues("o/r")
        self.assertEqual(result, self._OPEN_ROWS)

    @patch("lib.github_state.subprocess.run")
    def test_calls_gh_issue_list_open(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout="[]")
        fetch_open_issues("o/r")
        args = mock_run.call_args[0][0]
        self.assertIn("gh", args)
        self.assertIn("issue", args)
        self.assertIn("list", args)
        self.assertIn("--repo", args)
        self.assertIn("o/r", args)
        # must request open issues (flag + value, space-separated) and the JSON fields
        self.assertIn("--state", args)
        self.assertEqual(args[args.index("--state") + 1], "open")
        self.assertIn("number,title,state,assignees,milestone", " ".join(args))

    @patch("lib.github_state.subprocess.run")
    def test_nonzero_returncode_returns_none(self, mock_run):
        mock_run.return_value = MagicMock(returncode=1, stdout="", stderr="error")
        self.assertIsNone(fetch_open_issues("o/r"))

    @patch("lib.github_state.subprocess.run")
    def test_empty_stdout_returns_none(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout="   ")
        self.assertIsNone(fetch_open_issues("o/r"))

    @patch("lib.github_state.subprocess.run")
    def test_bad_json_returns_none(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout="not-json{{")
        self.assertIsNone(fetch_open_issues("o/r"))

    @patch("lib.github_state.subprocess.run", side_effect=Exception("gh missing"))
    def test_exception_returns_none(self, _):
        self.assertIsNone(fetch_open_issues("o/r"))

    @patch("lib.github_state.subprocess.run")
    def test_bad_repo_returns_none_without_calling_gh(self, mock_run):
        self.assertIsNone(fetch_open_issues("notarepo"))
        mock_run.assert_not_called()

    @patch("lib.github_state.subprocess.run")
    def test_timeout_returns_none(self, mock_run):
        import subprocess as _sp
        mock_run.side_effect = _sp.TimeoutExpired(cmd=["gh"], timeout=30)
        self.assertIsNone(fetch_open_issues("o/r"))

    @patch("lib.github_state.subprocess.run")
    def test_rate_limit_error_returns_none(self, mock_run):
        mock_run.return_value = MagicMock(
            returncode=1, stdout="",
            stderr="API rate limit exceeded for installation ID 12345.",
        )
        self.assertIsNone(fetch_open_issues("o/r"))

    @patch("lib.github_state.subprocess.run")
    def test_confirmed_zero_returns_empty_list_not_none(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout="[]")
        result = fetch_open_issues("o/r")
        self.assertEqual(result, [])
        self.assertIsNotNone(result)

    @patch("lib.github_state.subprocess.run")
    def test_custom_limit_passed(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout="[]")
        fetch_open_issues("o/r", limit=500)
        args = mock_run.call_args[0][0]
        self.assertIn("500", args)

    @patch("lib.github_state.subprocess.run")
    def test_returns_list_type(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout=json.dumps(self._OPEN_ROWS))
        result = fetch_open_issues("o/r")
        self.assertIsInstance(result, list)


class FetchOpenIssuesConcurrentTest(unittest.TestCase):
    """Unit tests for the per-repo concurrent batch fetch_open_issues_concurrent() (#424)."""

    @patch("lib.github_state.fetch_open_issues")
    def test_returns_keyed_dict_per_repo(self, mock_foi):
        mock_foi.side_effect = lambda repo: [{"number": 1, "repo": repo}]
        result = fetch_open_issues_concurrent(["org/a", "org/b"])
        self.assertEqual(result["org/a"], [{"number": 1, "repo": "org/a"}])
        self.assertEqual(result["org/b"], [{"number": 1, "repo": "org/b"}])

    @patch("lib.github_state.fetch_open_issues")
    def test_dedupes_repeated_repos(self, mock_foi):
        mock_foi.return_value = []
        fetch_open_issues_concurrent(["org/a", "org/a", "org/a"])
        self.assertEqual(mock_foi.call_count, 1)

    @patch("lib.github_state.fetch_open_issues")
    def test_falsy_repos_filtered(self, mock_foi):
        mock_foi.return_value = []
        result = fetch_open_issues_concurrent(["org/a", None, "", "org/a"])
        self.assertEqual(list(result.keys()), ["org/a"])

    def test_empty_input_returns_empty_dict_no_gh_call(self):
        with patch("lib.github_state.fetch_open_issues") as mock_foi:
            self.assertEqual(fetch_open_issues_concurrent([]), {})
            mock_foi.assert_not_called()

    @patch("lib.github_state.fetch_open_issues")
    def test_concurrency_bound_is_respected(self, mock_foi):
        """Peak simultaneous in-flight calls never exceeds max_workers, and
        does exceed 1 — proving work is genuinely bounded-concurrent, not
        serial (#424 acceptance criteria)."""
        import threading, time
        lock = threading.Lock()
        state = {"current": 0, "peak": 0}

        def _tracked(repo):
            with lock:
                state["current"] += 1
                state["peak"] = max(state["peak"], state["current"])
            time.sleep(0.05)
            with lock:
                state["current"] -= 1
            return []
        mock_foi.side_effect = _tracked
        repos = [f"org/repo{i}" for i in range(10)]
        fetch_open_issues_concurrent(repos, max_workers=3)
        self.assertLessEqual(state["peak"], 3)
        self.assertGreater(state["peak"], 1)


class GqlFieldSetsTest(unittest.TestCase):
    def test_lean_set_requests_labels(self):
        # The export path uses the lean set; without labels the in-progress
        # label signal is silently always false in the viewer (#271).
        self.assertIn("labels(first: 50)", _GQL_FIELDS_LEAN)

    def test_full_set_label_bound_is_50(self):
        self.assertIn("labels(first: 50)", _GQL_FIELDS_FULL)


class GqlIssueOnlyDepsTest(unittest.TestCase):
    def test_deps_constant_has_both_connections(self):
        self.assertIn("blockedBy(first: 50)", _GQL_ISSUE_DEPS)
        self.assertIn("blocking(first: 50)", _GQL_ISSUE_DEPS)
        self.assertIn("totalCount", _GQL_ISSUE_DEPS)

    def test_query_puts_deps_under_issue_not_pullrequest(self):
        q = _gql_query("o", "r", [5])
        issue_frag = q.split("... on PullRequest")[0]
        pr_frag = q.split("... on PullRequest")[1]
        self.assertIn("blockedBy", issue_frag)
        self.assertNotIn("blockedBy", pr_frag)


class NormalizeDepsTest(unittest.TestCase):
    def _node(self, blocked=None, blocking=None, bb_total=None, bl_total=None):
        blocked = blocked or []
        blocking = blocking or []
        return {"number": 1, "title": "x", "state": "OPEN",
                "blockedBy": {"totalCount": bb_total if bb_total is not None else len(blocked), "nodes": blocked},
                "blocking": {"totalCount": bl_total if bl_total is not None else len(blocking), "nodes": blocking}}

    def _edge(self, n, state="OPEN", repo="o/r", title="t"):
        return {"number": n, "state": state, "title": title,
                "repository": {"nameWithOwner": repo}}

    def test_open_only_and_shape(self):
        from lib.github_state import _normalize_gql_node
        out = _normalize_gql_node(self._node(
            blocked=[self._edge(10), self._edge(11, state="CLOSED")]))
        self.assertEqual(out["blocked_by"], [{"number": 10, "repo": "o/r", "title": "t"}])
        self.assertEqual(out["blocking"], [])
        self.assertFalse(out["deps_truncated"])

    def test_cross_repo_preserved(self):
        from lib.github_state import _normalize_gql_node
        out = _normalize_gql_node(self._node(
            blocked=[self._edge(42, repo="other/repo")]))
        self.assertEqual(out["blocked_by"][0]["repo"], "other/repo")

    def test_truncation_flag_when_totalcount_exceeds_nodes(self):
        from lib.github_state import _normalize_gql_node
        out = _normalize_gql_node(self._node(
            blocked=[self._edge(10)], bb_total=99))
        self.assertTrue(out["deps_truncated"])

    def test_missing_connections_default_empty(self):
        from lib.github_state import _normalize_gql_node
        out = _normalize_gql_node({"number": 1, "title": "x", "state": "OPEN"})
        self.assertEqual(out["blocked_by"], [])
        self.assertEqual(out["blocking"], [])
        self.assertFalse(out["deps_truncated"])


class TestRepoFullName(unittest.TestCase):
    def test_returns_full_name_on_success(self):
        fake = MagicMock(returncode=0, stdout="org/repo-renamed\n", stderr="")
        with patch("lib.github_state.subprocess.run", return_value=fake) as m:
            result = repo_full_name("org/repo-old")
        self.assertEqual(result, "org/repo-renamed")
        args = m.call_args[0][0]
        self.assertEqual(args, ["gh", "api", "repos/org/repo-old", "--jq", ".full_name"])

    def test_none_on_nonzero_exit(self):
        fake = MagicMock(returncode=1, stdout="", stderr="not found")
        with patch("lib.github_state.subprocess.run", return_value=fake):
            self.assertIsNone(repo_full_name("org/gone"))

    def test_none_on_invalid_slug(self):
        self.assertIsNone(repo_full_name("not-a-slug"))

    def test_none_on_subprocess_exception(self):
        with patch("lib.github_state.subprocess.run", side_effect=OSError("boom")):
            self.assertIsNone(repo_full_name("org/repo"))


def _gh_authenticated():
    return gh_auth_status()["authenticated"]


class TestRepoFullNameLiveRedirect(unittest.TestCase):
    def test_musical_family_trees_redirect_is_still_live(self):
        # The actual repo this whole design's incident was about. If this ever
        # stops returning the renamed slug, the redirect has lapsed and the
        # design's core "gh api repos/<slug> follows GitHub's own rename
        # redirect" assumption needs re-verifying before trusting doctor's
        # output on real data.
        if not _gh_authenticated():
            self.skipTest("gh not authenticated — skipping live network check")
        result = repo_full_name("evemcgivern/musical-family-trees")
        self.assertEqual(result, "evemcgivern/soundstellation")

def _node(n):
    return {"number": n, "title": f"Issue {n}", "state": "OPEN",
            "assignees": {"nodes": []}, "milestone": None}


def _chunk_stdout(numbers, errors=None, missing=()):
    nodes = {f"i{n}": (None if n in missing else _node(n)) for n in numbers}
    body = {"data": {"repository": nodes}}
    if errors:
        body["errors"] = errors
    return json.dumps(body)


_RATE_ERR = [{"type": "RATE_LIMIT", "message": "API rate limit already exceeded"}]


def _view_ok(args):
    n = int(args[3])
    return MagicMock(returncode=0, stderr="", stdout=json.dumps(
        {"number": n, "state": "OPEN", "labels": [], "title": f"Issue {n}"}))


class IsRateLimitedTest(unittest.TestCase):
    def _proc(self, rc=1, stdout="", stderr=""):
        return MagicMock(returncode=rc, stdout=stdout, stderr=stderr)

    def test_json_error_type_and_code(self):
        self.assertTrue(_is_rate_limited({"errors": _RATE_ERR}))
        self.assertTrue(_is_rate_limited({"errors": [{"code": "graphql_rate_limit"}]}))
        self.assertTrue(_is_rate_limited(self._proc(stdout=_chunk_stdout([1], _RATE_ERR))))

    def test_stderr_wordings(self):
        for text in ("API rate limit exceeded", "You have exceeded a secondary rate limit",
                     "abuse detection mechanism", "gh: HTTP 429", "Too Many Requests",
                     "rate-limit hit"):
            self.assertTrue(_is_rate_limited(self._proc(stderr=text)), text)

    def test_near_misses_are_not_rate_limits(self):
        for text in ("Could not resolve to a Repository with the name 'a/b'",
                     "gh: Not Found (HTTP 404)", "Resource not accessible by integration",
                     "HTTP 404: Could not resolve to an issue; rate limit docs",
                     "connection reset", ""):
            self.assertFalse(_is_rate_limited(self._proc(stderr=text)), text)
        self.assertFalse(_is_rate_limited(
            {"errors": [{"type": "NOT_FOUND", "message": "Could not resolve to an Issue"}]}))
        self.assertFalse(_is_rate_limited({"data": {}}))

    def test_success_stdout_mentioning_rate_limit_is_ignored(self):
        body = json.dumps({"data": {"repository": {"i1": {"number": 1, "title": "rate limit docs"}}}})
        self.assertFalse(_is_rate_limited(self._proc(rc=0, stdout=body)))
        self.assertFalse(_is_rate_limited(self._proc(rc=1, stdout=body)))


class FallbackBurstTest(unittest.TestCase):
    """#631: partial data kept, rate limits stop fan-out, fallback capped, concurrency bounded."""

    @patch("lib.github_state.subprocess.run")
    def test_nonzero_exit_with_partial_data_keeps_nodes(self, mock_run):
        err = [{"type": "NOT_FOUND", "message": "Could not resolve to an Issue with the number of 3."}]
        mock_run.return_value = MagicMock(
            returncode=1, stderr="", stdout=_chunk_stdout([1, 2, 3], err, missing=(3,)))
        result = fetch_repo_issues_graphql("org/repo", [1, 2, 3])
        self.assertEqual(set(result), {1, 2})
        self.assertFalse(result.rate_limited)

    @patch("lib.github_state.subprocess.run")
    def test_only_genuinely_missing_numbers_fall_back(self, mock_run):
        err = [{"type": "NOT_FOUND", "message": "Could not resolve to an Issue"}]

        def fake(args, **kw):
            if args[:3] == ["gh", "api", "graphql"]:
                return MagicMock(returncode=1, stderr="",
                                 stdout=_chunk_stdout([1, 2, 3], err, missing=(3,)))
            return _view_ok(args)
        mock_run.side_effect = fake
        result = fetch_export_issues({"org/repo": [1, 2, 3]})
        self.assertEqual(set(result), {("org/repo", 1), ("org/repo", 2), ("org/repo", 3)})
        views = [c for c in mock_run.call_args_list if c[0][0][:3] == ["gh", "issue", "view"]]
        self.assertEqual([c[0][0][3] for c in views], ["3"])

    @patch("lib.github_state.subprocess.run")
    def test_rate_limited_chunk_makes_zero_view_calls(self, mock_run):
        mock_run.return_value = MagicMock(
            returncode=1, stderr="", stdout=json.dumps({"errors": _RATE_ERR}))
        result = fetch_export_issues({"org/a": [1, 2, 3], "org/b": [4]})
        self.assertEqual(dict(result), {})
        self.assertEqual(sorted(result.unavailable_repos), ["org/a", "org/b"])
        for c in mock_run.call_args_list:
            self.assertEqual(c[0][0][:3], ["gh", "api", "graphql"])

    @patch("lib.github_state.subprocess.run")
    def test_rate_limit_in_one_repo_stops_fallback_everywhere(self, mock_run):
        def fake(args, **kw):
            if "repository(owner: \"org\", name: \"a\")" in args[-1]:
                return MagicMock(returncode=1, stderr="API rate limit exceeded", stdout="")
            return MagicMock(returncode=0, stderr="", stdout=_chunk_stdout([1], missing=(1,)))
        mock_run.side_effect = fake
        result = fetch_export_issues({"org/a": [1], "org/b": [1]})
        self.assertEqual(result.unavailable_repos, ["org/a"])
        for c in mock_run.call_args_list:
            self.assertEqual(c[0][0][:3], ["gh", "api", "graphql"])

    @patch("lib.github_state.fetch_repo_issues_graphql", return_value={})
    @patch("lib.github_state.subprocess.run")
    def test_fallback_cap_holds(self, mock_run, _gql):
        mock_run.side_effect = lambda args, **kw: _view_ok(args)
        nums = list(range(1, 501))
        result = fetch_export_issues({"org/repo": nums})
        self.assertEqual(mock_run.call_count, EXPORT_FALLBACK_CAP)
        self.assertEqual(len(result), EXPORT_FALLBACK_CAP)
        self.assertEqual(result.unavailable_repos, ["org/repo"])

    @patch("lib.github_state.fetch_repo_issues_graphql", return_value={})
    @patch("lib.github_state.subprocess.run")
    def test_rate_limit_seen_by_fallback_stops_further_calls(self, mock_run, _gql):
        mock_run.return_value = MagicMock(returncode=1, stdout="", stderr="HTTP 429: too many requests")
        result = fetch_export_issues({"org/repo": list(range(1, 31))}, max_workers=1)
        self.assertEqual(mock_run.call_count, 1)
        self.assertEqual(dict(result), {})
        self.assertEqual(result.unavailable_repos, ["org/repo"])

    @patch("lib.github_state.fetch_issue")
    @patch("lib.github_state.fetch_repo_issues_graphql")
    def test_serial_fetch_issues_stops_on_rate_limit(self, mock_gql, mock_fi):
        mock_gql.return_value = {}

        def fake(repo, num, stop=None):
            stop.set()
            return None
        mock_fi.side_effect = fake
        self.assertEqual(fetch_issues("org/repo", [1, 2, 3]), [])
        self.assertEqual(mock_fi.call_count, 1)

    @patch("lib.github_state.fetch_issue")
    @patch("lib.github_state.fetch_repo_issues_graphql")
    def test_serial_fetch_issues_skips_fallback_when_gql_rate_limited(self, mock_gql, mock_fi):
        from lib.github_state import _GqlResult
        res = _GqlResult()
        res.rate_limited = True
        mock_gql.return_value = res
        self.assertEqual(fetch_issues("org/repo", [1, 2]), [])
        mock_fi.assert_not_called()

    @patch("lib.github_state.subprocess.run")
    def test_concurrency_never_exceeds_semaphore(self, mock_run):
        import threading
        import time
        lock = threading.Lock()
        state = {"now": 0, "max": 0}

        def fake(args, **kw):
            with lock:
                state["now"] += 1
                state["max"] = max(state["max"], state["now"])
            time.sleep(0.01)
            with lock:
                state["now"] -= 1
            if args[:3] == ["gh", "api", "graphql"]:
                return MagicMock(returncode=0, stderr="", stdout=_chunk_stdout([], ))
            return MagicMock(returncode=1, stderr="not found", stdout="")
        mock_run.side_effect = fake
        # 6 repos x 3 chunks of 100, plus the capped per-issue fallback
        repos = {f"org/r{i}": list(range(1, 251)) for i in range(6)}
        fetch_export_issues(repos)
        self.assertGreater(mock_run.call_count, GH_MAX_CONCURRENT)
        self.assertLessEqual(state["max"], GH_MAX_CONCURRENT)
        self.assertGreaterEqual(state["max"], 2)

    @patch("lib.github_state.subprocess.run")
    def test_success_path_unchanged(self, mock_run):
        mock_run.return_value = MagicMock(returncode=0, stdout=_gql_response(_GQL_NODES))
        result = fetch_export_issues({"org/repo": [487, 99]})
        self.assertEqual(set(result), {("org/repo", 487), ("org/repo", 99)})
        self.assertEqual(result.unavailable_repos, [])
        self.assertEqual(mock_run.call_count, 1)


if __name__ == "__main__":
    unittest.main()
