"""close-issue (#305): a GitHub-mutating command (also in-progress, plan-status
--issues). Offline — the gh subprocess is mocked."""
import io
import json
import sys
import unittest
from contextlib import redirect_stdout, redirect_stderr
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

SKILL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILL_ROOT))

from commands import close_issue
from lib import github_state


def _proc(rc, stdout="", stderr=""):
    return SimpleNamespace(returncode=rc, stdout=stdout, stderr=stderr)


class CloseIssueHelperTest(unittest.TestCase):
    def test_builds_gh_args_and_succeeds(self):
        captured = {}
        def fake_run(args, **kw):
            captured["args"] = args
            return _proc(0, stdout="✓ Closed issue #287")
        with mock.patch("lib.github_state.subprocess.run", side_effect=fake_run):
            ok, msg = github_state.close_issue("o/r", 287, reason="completed", comment="done")
        self.assertTrue(ok)
        self.assertEqual(
            captured["args"],
            ["gh", "issue", "close", "287", "--repo", "o/r",
             "--reason", "completed", "--comment", "done"],
        )

    def test_omits_reason_and_comment_when_absent(self):
        captured = {}
        def fake_run(args, **kw):
            captured["args"] = args
            return _proc(0)
        with mock.patch("lib.github_state.subprocess.run", side_effect=fake_run):
            github_state.close_issue("o/r", 5)
        self.assertEqual(captured["args"], ["gh", "issue", "close", "5", "--repo", "o/r"])

    def test_invalid_repo_rejected(self):
        ok, msg = github_state.close_issue("not-a-slug", 5)
        self.assertFalse(ok)
        self.assertIn("invalid repo", msg)

    def test_gh_failure_surfaces_stderr(self):
        with mock.patch("lib.github_state.subprocess.run",
                        return_value=_proc(1, stderr="could not close: already closed")):
            ok, msg = github_state.close_issue("o/r", 5)
        self.assertFalse(ok)
        self.assertIn("already closed", msg)

    def test_never_raises_on_subprocess_error(self):
        with mock.patch("lib.github_state.subprocess.run", side_effect=OSError("boom")):
            ok, msg = github_state.close_issue("o/r", 5)
        self.assertFalse(ok)


class CloseIssueCommandTest(unittest.TestCase):
    def _drive(self, args, slug_resolves="o/r", close_ret=(True, "✓ closed #5")):
        with mock.patch("commands.close_issue.config_mod.load_config", return_value={"repos": {}}), \
             mock.patch("commands.close_issue.config_mod.resolve_github_for_folder",
                        return_value=slug_resolves), \
             mock.patch("commands.close_issue.github_state.close_issue",
                        return_value=close_ret) as mclose:
            out, err = io.StringIO(), io.StringIO()
            with redirect_stdout(out), redirect_stderr(err):
                rc = close_issue.run(args)
        return rc, out.getvalue(), err.getvalue(), mclose

    def test_closes_with_slug(self):
        rc, out, err, mclose = self._drive(["--repo=o/r", "--reason=completed", "--", "5"])
        self.assertEqual(rc, 0)
        mclose.assert_called_once_with("o/r", 5, reason="completed", comment=None)
        self.assertIn("closed", out)

    def test_resolves_key_to_slug(self):
        rc, out, err, mclose = self._drive(["--repo=myrepo", "--", "9"], slug_resolves="org/myrepo")
        self.assertEqual(rc, 0)
        self.assertEqual(mclose.call_args[0][0], "org/myrepo")

    def test_comment_passed_through(self):
        rc, out, err, mclose = self._drive(["--repo=o/r", "--comment=done via dev", "--", "5"])
        self.assertEqual(mclose.call_args[1]["comment"], "done via dev")
        self.assertIn("with comment", out)

    def test_invalid_reason_rejected(self):
        rc, out, err, mclose = self._drive(["--repo=o/r", "--reason=bogus", "--", "5"])
        self.assertEqual(rc, 2)
        mclose.assert_not_called()

    def test_non_integer_number_rejected(self):
        rc, out, err, mclose = self._drive(["--repo=o/r", "--", "abc"])
        self.assertEqual(rc, 2)
        mclose.assert_not_called()

    def test_gh_failure_returns_1(self):
        rc, out, err, mclose = self._drive(["--repo=o/r", "--", "5"],
                                           close_ret=(False, "no write access"))
        self.assertEqual(rc, 1)
        self.assertIn("no write access", err)

    def test_unresolvable_repo_returns_1(self):
        rc, out, err, mclose = self._drive(["--repo=ghost", "--", "5"], slug_resolves=None)
        self.assertEqual(rc, 1)
        mclose.assert_not_called()

    def test_json_output(self):
        rc, out, err, mclose = self._drive(["--repo=o/r", "--json", "--", "5"])
        self.assertEqual(rc, 0)
        self.assertEqual(json.loads(out)["closed"], 5)


class CloseIssueVerifyTest(unittest.TestCase):
    """--verify: nothing reaches GitHub unless the command exits 0."""

    PY = sys.executable.replace("\\", "/")

    def _drive(self, check, *, public=False, local=True, extra=()):
        import tempfile
        with tempfile.TemporaryDirectory() as clone:
            cfg = {"repos": {"demo": {"github": "o/r", "local": clone if local else None}}}
            out, err = io.StringIO(), io.StringIO()
            with mock.patch("commands.close_issue.config_mod.load_config", return_value=cfg), \
                 mock.patch("commands.close_issue.needs_confirm", return_value=public), \
                 mock.patch("commands.close_issue.github_state.close_issue",
                            return_value=(True, "")) as close, \
                 redirect_stdout(out), redirect_stderr(err):
                code = close_issue.run(["--repo=o/r", "--verify", check, *extra, "--", "5"])
        return code, out.getvalue(), err.getvalue(), close

    def script(self, body):
        return f'"{self.PY}" -c "{body}"'

    def test_passing_check_closes_and_says_so(self):
        check = self.script("print(1)")
        code, _, _, close = self._drive(check, extra=("--comment=done",))
        self.assertEqual(code, 0)
        self.assertEqual(close.call_args.kwargs["comment"],
                         f"done\n\nVerified: `{check}` (exit 0)")

    def test_failing_check_leaves_it_open_and_shows_the_tail(self):
        check = self.script("[print('line', i) for i in range(40)]; raise SystemExit(3)")
        code, out, err, close = self._drive(check)
        self.assertEqual(code, 1)
        close.assert_not_called()
        self.assertIn("line 39", out)
        self.assertNotIn("line 19", out)
        self.assertIn("exit 3", err)

    def test_time_limit_is_a_failure(self):
        with mock.patch("lib.verify_command.TIMEOUT_SECONDS", 1), \
             mock.patch("commands.close_issue.run_check",
                        side_effect=lambda c, p: __import__("lib.verify_command").verify_command.run_check(c, p, timeout=1)):
            code, _, err, close = self._drive(self.script("import time; time.sleep(30)"))
        self.assertEqual(code, 1)
        close.assert_not_called()
        self.assertIn("timed out", err)

    def test_misplaced_or_misspelled_verify_closes_nothing(self):
        for args in (["--repo=o/r", "--", "5", "--verify", "false"],
                     ["--repo=o/r", "--", "5", "--verify=false"],
                     ["--repo=o/r", "5", "--verfy=false"]):
            with mock.patch("commands.close_issue.github_state.close_issue") as close, \
                 mock.patch("commands.close_issue.config_mod.load_config",
                            return_value={"repos": {}}), \
                 redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
                self.assertEqual(close_issue.run(args), 2, args)
            close.assert_not_called()

    def test_shell_operators_are_refused_not_passed_along(self):
        ok = self.script("print(1)")
        for check in (f"{ok} && false", f"{ok}; false", f"{ok} | false",
                      f"{ok}\nfalse", f"{ok} > out"):
            code, _, err, close = self._drive(check)
            self.assertEqual(code, 1, check)
            close.assert_not_called()
            self.assertIn("stays open", err)

    def test_backticks_do_not_break_the_comment(self):
        check = self.script("print('`')")
        _, _, _, close = self._drive(check)
        self.assertEqual(close.call_args.kwargs["comment"],
                         f"Verified: `` {check} `` (exit 0)")

    @unittest.skipIf(sys.platform == "win32", "process groups are POSIX")
    def test_a_background_child_does_not_outlive_the_check(self):
        import os, tempfile, time
        from lib.verify_command import run_check
        with tempfile.TemporaryDirectory() as tmp:
            code, tail = run_check("sh -c 'sleep 30 & echo $!'", Path(tmp))
        self.assertEqual(code, 0)
        time.sleep(0.2)
        with self.assertRaises(ProcessLookupError):
            os.kill(int(tail), 0)

    def test_missing_program_leaves_it_open(self):
        code, _, err, close = self._drive("no-such-program-here")
        self.assertEqual(code, 1)
        close.assert_not_called()
        self.assertIn("cannot run", err)

    def test_missing_clone_is_an_error_not_a_skipped_check(self):
        code, _, err, close = self._drive(self.script("print(1)"), local=False)
        self.assertEqual(code, 1)
        close.assert_not_called()
        self.assertIn("local clone", err)

    def test_public_repo_runs_nothing_without_the_token(self):
        check = self.script("print(1)")
        with mock.patch("commands.close_issue.run_check") as run_check:
            code, out, _, close = self._drive(check, public=True)
        run_check.assert_not_called()
        close.assert_not_called()
        token = json.loads(out)["token"]
        self.assertEqual(code, 0)
        _, _, _, close = self._drive(check, public=True, extra=(f"--confirm={token}",))
        close.assert_called_once()


if __name__ == "__main__":
    unittest.main()
