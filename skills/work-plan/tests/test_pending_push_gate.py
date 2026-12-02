"""#616: push-track / unshare-track must not silently publish OTHER unpushed
commits that sit on the plan branch. Real temp git repos with a local bare
remote (no mocks for the git/push behaviour); only config, track discovery,
repo visibility and the (github-URL) destination check are stubbed."""
import io
import json
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

SKILL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILL_ROOT))

from commands import push_track, unshare_track  # noqa: E402
from lib import plan_worktree as pw

BRANCH = "work-plan/plan"


def _git(cwd, *a):
    return subprocess.run(
        ["git", "-C", str(cwd), "-c", "commit.gpgsign=false", *a],
        capture_output=True, text=True, check=True).stdout.strip()


class _Fixture:
    def __init__(self, d, push_branch=True, shared_track=None):
        root = Path(d)
        self.remote = root / "remote.git"
        subprocess.run(["git", "init", "-q", "--bare", str(self.remote)], check=True)
        self.repo = root / "repo"
        self.repo.mkdir()
        _git(self.repo, "init", "-q", "-b", "main")
        _git(self.repo, "config", "user.email", "t@t")
        _git(self.repo, "config", "user.name", "t")
        _git(self.repo, "remote", "add", "origin", str(self.remote))
        (self.repo / "a.txt").write_text("a\n")
        _git(self.repo, "add", ".")
        _git(self.repo, "commit", "-q", "-m", "init main")
        _git(self.repo, "push", "-q", "origin", "main")
        _git(self.repo, "checkout", "-q", "--orphan", BRANCH)
        _git(self.repo, "rm", "-rfq", ".")
        (self.repo / ".work-plan").mkdir()
        (self.repo / ".work-plan" / "README.md").write_text("plan\n")
        if shared_track:
            (self.repo / ".work-plan" / f"{shared_track}.md").write_text(
                f"---\ntrack: {shared_track}\n---\n# {shared_track}\n")
        _git(self.repo, "add", ".")
        _git(self.repo, "commit", "-q", "-m", "seed plan branch")
        _git(self.repo, "checkout", "-q", "main")
        if push_branch:
            _git(self.repo, "push", "-q", "origin", BRANCH)
        self.notes = root / "notes"
        self.notes.mkdir()
        self.cfg = {"notes_root": str(self.notes), "repos": {"demo": {
            "github": "o/r", "local": str(self.repo), "plan_branch": BRANCH}}}
        self.wt_root = root / "wt-cache"
        # Keep the plan-branch worktree cache inside the temp dir for the WHOLE
        # test (fixture setup included), never the user's real config dir.
        self._patch = mock.patch("lib.plan_worktree._WORKTREE_ROOT", self.wt_root)
        self._patch.start()

    def close(self):
        self._patch.stop()

    def worktree(self):
        return pw.shared_tier_dir(self.cfg["repos"]["demo"]).parent

    def local_pending_commit(self, subject):
        wt = self.worktree()
        f = wt / ".work-plan" / "unrelated.md"
        f.write_text(subject + "\n")
        _git(wt, "add", "--", ".work-plan/unrelated.md")
        _git(wt, "commit", "-q", "-m", subject)

    def remote_subjects(self):
        return _git(self.remote, "log", "--format=%s", BRANCH).splitlines()

    def new_remote(self, name):
        r = Path(self.repo).parent / name
        subprocess.run(["git", "init", "-q", "--bare", str(r)], check=True)
        return r

    def remote_has_branch(self):
        r = subprocess.run(["git", "-C", str(self.remote), "rev-parse", "--verify",
                            "-q", f"refs/heads/{BRANCH}"], capture_output=True)
        return r.returncode == 0


class _Base(unittest.TestCase):
    def _fx(self, d, **kw):
        fx = _Fixture(d, **kw)
        self.addCleanup(fx.close)
        return fx

    def _patches(self, fx, tracks, module, dest=("o/r", None, None)):
        return [
            mock.patch(f"commands.{module}.load_config", return_value=fx.cfg),
            mock.patch(f"commands.{module}.discover_tracks", return_value=tracks),
            mock.patch(f"commands.{module}.find_track_by_name",
                       side_effect=lambda n, ts, repo=None: next(
                           (t for t in ts if t.name == n), None)),
            mock.patch("lib.write_guard.repo_visibility", return_value="PRIVATE"),
            mock.patch("lib.plan_worktree.resolve_push_destination",
                       return_value=dest),
        ]

    def _run(self, fx, tracks, module, mod, args, dest=("o/r", None, None),
             extra=()):
        ps = self._patches(fx, tracks, module, dest) + list(extra)
        for p in ps:
            p.start()
        try:
            out, err = io.StringIO(), io.StringIO()
            with redirect_stdout(out), redirect_stderr(err):
                rc = mod.run(args)
        finally:
            for p in reversed(ps):
                p.stop()
        return rc, out.getvalue(), err.getvalue()

    @staticmethod
    def _gate(out):
        d = json.loads(out)
        assert d["needs_confirm"] is True
        return d


class PushTrackPendingTest(_Base):
    def _track(self, fx):
        p = fx.notes / "my-feature.md"
        p.write_text("---\ntrack: my-feature\n---\n# My Feature\n")
        return p, SimpleNamespace(name="my-feature", tier="private", folder="demo",
                                  repo="o/r", path=p, meta={"track": "my-feature"},
                                  body="# My Feature\n")

    def _go(self, fx, track, *extra, **kw):
        return self._run(fx, [track], "push_track", push_track,
                         ["my-feature", "--repo=demo", *extra], **kw)

    def test_stale_origin_ref_does_not_hide_commits(self):
        # origin/<branch> says "up to date" because commits went to remote A,
        # but origin now points at an EMPTY remote B: both must be listed.
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            fx.local_pending_commit("one")
            fx.local_pending_commit("two")
            _git(fx.repo, "push", "-q", "origin", BRANCH)   # tracking ref current
            b = fx.new_remote("other.git")
            _git(fx.repo, "remote", "set-url", "origin", str(b))
            priv, t = self._track(fx)
            gate = self._gate(self._go(fx, t)[1])
            self.assertEqual(gate["commit_count"], 3)         # seed + one + two
            self.assertIn("one", gate["commits"])
            self.assertIn("two", gate["commits"])

    def test_deleted_remote_branch_means_all_commits_outgoing(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            _git(fx.repo, "push", "-q", "origin", f":{BRANCH}")
            priv, t = self._track(fx)
            gate = self._gate(self._go(fx, t)[1])
            self.assertEqual(gate["commit_count"], 1)
            self.assertIn("seed plan branch", gate["commits"][0])

    def test_teammate_force_reset_remote_lists_unshared_history(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            # A teammate force-resets the remote branch to unrelated history.
            mate = Path(d) / "mate"
            mate.mkdir()
            _git(mate, "init", "-q", "-b", "x")
            _git(mate, "config", "user.email", "m@m")
            _git(mate, "config", "user.name", "m")
            (mate / "f").write_text("f")
            _git(mate, "add", ".")
            _git(mate, "commit", "-q", "-m", "teammate")
            _git(mate, "push", "-q", "-f", str(fx.remote), f"x:{BRANCH}")
            priv, t = self._track(fx)
            gate = self._gate(self._go(fx, t)[1])
            self.assertEqual(gate["commit_count"], 1)
            self.assertIn("seed plan branch", gate["commits"][0])

    def test_unreadable_remote_fails_closed(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            _git(fx.repo, "remote", "set-url", "origin", str(Path(d) / "missing.git"))
            priv, t = self._track(fx)
            rc, out, err = self._go(fx, t)
            self.assertNotEqual(rc, 0)
            self.assertNotIn("needs_confirm", out)
            self.assertTrue(priv.exists())

    def _race(self, fx, t, before_commit):
        real = pw.commit_shared_tier

        def wrapper(*a, **k):
            if before_commit:
                fx.local_pending_commit("injected")
            r = real(*a, **k)
            if not before_commit:
                fx.local_pending_commit("injected")
            return r
        return self._go(fx, t, extra=[mock.patch(
            "lib.plan_worktree.commit_shared_tier", wrapper)])

    def test_commit_injected_before_own_commit_is_not_pushed(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            priv, t = self._track(fx)
            before = fx.remote_subjects()
            rc, out, err = self._race(fx, t, True)
            self.assertNotEqual(rc, 0)
            self.assertIn("changed", out + err)
            self.assertEqual(fx.remote_subjects(), before)

    def test_commit_injected_after_own_commit_is_not_pushed(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            priv, t = self._track(fx)
            before = fx.remote_subjects()
            rc, out, err = self._race(fx, t, False)
            self.assertNotEqual(rc, 0)
            self.assertIn("changed", out + err)
            self.assertEqual(fx.remote_subjects(), before)

    def test_unverified_destination_and_pending_share_one_approval(self):
        url = "git@github-work:o/r.git"
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            fx.local_pending_commit("secret local plan")
            priv, t = self._track(fx)
            dest = (None, None, url)
            gate = self._gate(self._go(fx, t, dest=dest)[1])
            self.assertEqual(gate["destination"], url)
            self.assertIn("secret local plan", gate["commits"][0])
            rc, out, err = self._go(fx, t, f"--confirm={gate['token']}", dest=dest)
            self.assertEqual(rc, 0, out + err)
            self.assertIn("secret local plan", fx.remote_subjects())

    def test_clean_branch_pushes_as_before(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            priv, t = self._track(fx)
            rc, out, err = self._go(fx, t)
            self.assertEqual(rc, 0, out + err)
            self.assertNotIn("needs_confirm", out)
            self.assertEqual(fx.remote_subjects()[0],
                             "work-plan: promote track 'my-feature' to shared tier")
            self.assertEqual(len(fx.remote_subjects()), 2)

    def test_other_pending_commit_blocks_push_with_no_mutation(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            fx.local_pending_commit("secret local plan")
            priv, t = self._track(fx)
            before = fx.remote_subjects()
            rc, out, err = self._go(fx, t)
            self.assertEqual(rc, 0)
            gate = self._gate(out)
            self.assertEqual(gate["destination"], "o/r")
            self.assertEqual(gate["commit_count"], 1)
            self.assertIn("secret local plan", gate["commits"][0])
            self.assertIn("secret local plan", gate["reason"])
            self.assertTrue(gate["token"])
            self.assertTrue(priv.exists())                 # nothing moved
            self.assertEqual(fx.remote_subjects(), before)  # nothing pushed

    def test_approved_token_pushes_everything(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            fx.local_pending_commit("secret local plan")
            priv, t = self._track(fx)
            token = self._gate(self._go(fx, t)[1])["token"]
            rc, out, err = self._go(fx, t, f"--confirm={token}")
            self.assertEqual(rc, 0, out + err)
            subjects = fx.remote_subjects()
            self.assertIn("secret local plan", subjects)
            self.assertEqual(subjects[0],
                             "work-plan: promote track 'my-feature' to shared tier")

    def test_token_does_not_cover_a_commit_added_after_approval(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            fx.local_pending_commit("first")
            priv, t = self._track(fx)
            token = self._gate(self._go(fx, t)[1])["token"]
            fx.local_pending_commit("sneaked in later")
            before = fx.remote_subjects()
            rc, out, err = self._go(fx, t, f"--confirm={token}")
            gate = self._gate(out)                          # gated again
            self.assertEqual(gate["commit_count"], 2)
            self.assertEqual(fx.remote_subjects(), before)

    def test_no_push_stays_local_and_ungated(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            fx.local_pending_commit("secret local plan")
            priv, t = self._track(fx)
            before = fx.remote_subjects()
            rc, out, err = self._go(fx, t, "--no-push")
            self.assertEqual(rc, 0, out + err)
            self.assertNotIn("needs_confirm", out)
            self.assertEqual(fx.remote_subjects(), before)
            self.assertFalse(priv.exists())                 # promoted locally

    def test_branch_without_upstream_counts_all_commits_as_outgoing(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d, push_branch=False)
            priv, t = self._track(fx)
            rc, out, err = self._go(fx, t)
            gate = self._gate(out)
            self.assertEqual(gate["commit_count"], 1)
            self.assertIn("seed plan branch", gate["commits"][0])
            self.assertFalse(fx.remote_has_branch())

    def test_long_commit_list_is_capped(self):
        with tempfile.TemporaryDirectory() as d:
            fx = self._fx(d)
            for i in range(25):
                fx.local_pending_commit(f"c{i}")
            priv, t = self._track(fx)
            gate = self._gate(self._go(fx, t)[1])
            self.assertEqual(gate["commit_count"], 25)
            self.assertLess(len(gate["commits"]), 25)
            self.assertIn("more", gate["reason"])


class UnsharePendingTest(_Base):
    def _setup(self, d, **kw):
        fx = self._fx(d, shared_track="feat", **kw)
        wt = fx.worktree()
        p = wt / ".work-plan" / "feat.md"
        t = SimpleNamespace(name="feat", tier="shared", folder="demo", repo="o/r",
                            path=p, meta={"track": "feat"}, body="# feat\n")
        return fx, t

    def _go(self, fx, t, *extra, **kw):
        return self._run(fx, [t], "unshare_track", unshare_track,
                         ["feat", "--repo=demo", *extra], **kw)

    def test_token_from_push_track_is_not_valid_here(self):
        from lib.write_guard import make_pending_token
        a = make_pending_token("o/r", "push-track", "feat", BRANCH, ["s1"])
        b = make_pending_token("o/r", "unshare-track", "feat", BRANCH, ["s1"])
        self.assertNotEqual(a, b)
        with tempfile.TemporaryDirectory() as d:
            fx, t = self._setup(d)
            fx.local_pending_commit("secret local plan")
            before = fx.remote_subjects()
            rc, out, err = self._go(fx, t, f"--confirm={a}")
            self._gate(out)
            self.assertEqual(fx.remote_subjects(), before)

    def test_clean_branch_pushes_as_before(self):
        with tempfile.TemporaryDirectory() as d:
            fx, t = self._setup(d)
            rc, out, err = self._go(fx, t)
            self.assertEqual(rc, 0, out + err)
            self.assertNotIn("needs_confirm", out)
            self.assertEqual(fx.remote_subjects()[0],
                             "work-plan: take track 'feat' local-only")

    def test_other_pending_commit_blocks_push_with_no_mutation(self):
        with tempfile.TemporaryDirectory() as d:
            fx, t = self._setup(d)
            fx.local_pending_commit("secret local plan")
            before = fx.remote_subjects()
            rc, out, err = self._go(fx, t)
            self.assertEqual(rc, 0)
            gate = self._gate(out)
            self.assertIn("secret local plan", gate["commits"][0])
            self.assertEqual(gate["destination"], "o/r")
            self.assertTrue(t.path.exists())                # not demoted
            self.assertFalse((fx.notes / "demo" / "feat.md").exists())
            self.assertEqual(fx.remote_subjects(), before)

    def test_approved_token_pushes_everything(self):
        with tempfile.TemporaryDirectory() as d:
            fx, t = self._setup(d)
            fx.local_pending_commit("secret local plan")
            token = self._gate(self._go(fx, t)[1])["token"]
            rc, out, err = self._go(fx, t, f"--confirm={token}")
            self.assertEqual(rc, 0, out + err)
            subjects = fx.remote_subjects()
            self.assertIn("secret local plan", subjects)
            self.assertEqual(subjects[0], "work-plan: take track 'feat' local-only")

    def test_no_push_stays_local_and_ungated(self):
        with tempfile.TemporaryDirectory() as d:
            fx, t = self._setup(d)
            fx.local_pending_commit("secret local plan")
            before = fx.remote_subjects()
            rc, out, err = self._go(fx, t, "--no-push")
            self.assertEqual(rc, 0, out + err)
            self.assertNotIn("needs_confirm", out)
            self.assertEqual(fx.remote_subjects(), before)


if __name__ == "__main__":
    unittest.main()
