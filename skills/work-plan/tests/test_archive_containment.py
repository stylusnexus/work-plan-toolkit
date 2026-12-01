"""Containment tests for archive/restore/close moves (#617).

A symlinked `archive` directory (or any symlinked path component under the
root) must never redirect a move outside the root, and a collision must never
overwrite. A refused move leaves the original file in place.
"""
import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

SKILL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILL_ROOT))

from commands import close
from lib import archive as archive_lib


def _symlink(target, link):
    try:
        os.symlink(str(target), str(link), target_is_directory=True)
    except (OSError, NotImplementedError, AttributeError):
        raise unittest.SkipTest("symlinks not supported on this platform")


class ArchiveContainmentTest(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.addCleanup(self._td.cleanup)
        base = Path(self._td.name).resolve()
        self.root = base / "repo"
        self.outside = base / "outside"
        (self.root / "docs/plans").mkdir(parents=True)
        self.outside.mkdir()
        (self.root / "docs/plans/x.md").write_text("# x")

    def _symlink_archive(self):
        _symlink(self.outside, self.root / "docs/plans/archive")

    def test_untracked_symlinked_archive_refused(self):
        self._symlink_archive()
        with mock.patch("lib.archive.git_state.is_tracked", return_value=False):
            outcome = archive_lib.move_to_archive("docs/plans/x.md", self.root, "shipped")
        self.assertIsNone(outcome)
        self.assertTrue((self.root / "docs/plans/x.md").exists())
        self.assertEqual(list(self.outside.iterdir()), [])

    def test_tracked_symlinked_archive_refused_before_git_mv(self):
        self._symlink_archive()
        with mock.patch("lib.archive.git_state.is_tracked", return_value=True), \
             mock.patch("lib.archive.git_state.git_mv", return_value=True) as mv:
            outcome = archive_lib.move_to_archive("docs/plans/x.md", self.root, "shipped")
        self.assertIsNone(outcome)
        mv.assert_not_called()
        self.assertTrue((self.root / "docs/plans/x.md").exists())

    def test_symlinked_kind_dir_refused(self):
        (self.root / "docs/plans/archive").mkdir()
        _symlink(self.outside, self.root / "docs/plans/archive/shipped")
        with mock.patch("lib.archive.git_state.is_tracked", return_value=False):
            outcome = archive_lib.move_to_archive("docs/plans/x.md", self.root, "shipped")
        self.assertIsNone(outcome)
        self.assertEqual(list(self.outside.iterdir()), [])
        self.assertTrue((self.root / "docs/plans/x.md").exists())

    def test_existing_destination_file_refused(self):
        d = self.root / "docs/plans/archive/shipped"
        d.mkdir(parents=True)
        (d / "x.md").write_text("# keep me")
        outcome = archive_lib.move_to_archive("docs/plans/x.md", self.root, "shipped")
        self.assertEqual(outcome, "skipped_collision")
        self.assertEqual((d / "x.md").read_text(), "# keep me")
        self.assertTrue((self.root / "docs/plans/x.md").exists())

    def test_dangling_symlink_destination_is_collision(self):
        d = self.root / "docs/plans/archive/shipped"
        d.mkdir(parents=True)
        try:
            os.symlink(str(self.outside / "nope.md"), str(d / "x.md"))
        except (OSError, NotImplementedError):
            self.skipTest("symlinks not supported on this platform")
        outcome = archive_lib.move_to_archive("docs/plans/x.md", self.root, "shipped")
        self.assertEqual(outcome, "skipped_collision")
        self.assertFalse((self.outside / "nope.md").exists())
        self.assertTrue((self.root / "docs/plans/x.md").exists())

    def test_failed_archive_leaves_original(self):
        with mock.patch("lib.archive.git_state.is_tracked", return_value=False), \
             mock.patch("lib.archive.shutil.move", side_effect=OSError("boom")):
            outcome = archive_lib.move_to_archive("docs/plans/x.md", self.root, "shipped")
        self.assertIsNone(outcome)
        self.assertEqual((self.root / "docs/plans/x.md").read_text(), "# x")

    def test_normal_untracked_archive_works(self):
        with mock.patch("lib.archive.git_state.is_tracked", return_value=False):
            outcome = archive_lib.move_to_archive("docs/plans/x.md", self.root, "shipped")
        self.assertEqual(outcome, "archived_local")
        self.assertFalse((self.root / "docs/plans/x.md").exists())
        self.assertTrue((self.root / "docs/plans/archive/shipped/x.md").exists())

    def test_normal_tracked_archive_works(self):
        with mock.patch("lib.archive.git_state.is_tracked", return_value=True), \
             mock.patch("lib.archive.git_state.git_mv", return_value=True) as mv:
            outcome = archive_lib.move_to_archive("docs/plans/x.md", self.root, "shipped")
        self.assertEqual(outcome, "archived")
        mv.assert_called_once()

    def test_restore_refuses_symlinked_destination_dir(self):
        # Live dir is a symlink to outside; archived doc sits under it.
        import shutil
        shutil.rmtree(self.root / "docs/plans")
        (self.outside / "archive/shipped").mkdir(parents=True)
        (self.outside / "archive/shipped/x.md").write_text("# x")
        _symlink(self.outside, self.root / "docs/plans")
        with mock.patch("lib.archive.git_state.is_tracked", return_value=False):
            outcome = archive_lib.restore_from_archive(
                "docs/plans/archive/shipped/x.md", self.root)
        self.assertIsNone(outcome)
        self.assertTrue((self.outside / "archive/shipped/x.md").exists())
        self.assertFalse((self.outside / "x.md").exists())

    def test_restore_refuses_symlinked_archive_source(self):
        (self.outside / "shipped").mkdir()
        (self.outside / "shipped/x.md").write_text("# external")
        _symlink(self.outside, self.root / "docs/plans/archive")
        with mock.patch("lib.archive.git_state.is_tracked", return_value=False):
            outcome = archive_lib.restore_from_archive(
                "docs/plans/archive/shipped/x.md", self.root)
        self.assertIsNone(outcome)
        self.assertEqual((self.root / "docs/plans/x.md").read_text(), "# x")
        self.assertTrue((self.outside / "shipped/x.md").exists())

    def test_normal_restore_works(self):
        d = self.root / "docs/plans/archive/shipped"
        d.mkdir(parents=True)
        (d / "y.md").write_text("# y")
        with mock.patch("lib.archive.git_state.is_tracked", return_value=False):
            outcome = archive_lib.restore_from_archive(
                "docs/plans/archive/shipped/y.md", self.root)
        self.assertEqual(outcome, "restored_local")
        self.assertTrue((self.root / "docs/plans/y.md").exists())


class CloseContainmentTest(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.addCleanup(self._td.cleanup)
        base = Path(self._td.name).resolve()
        self.notes = base / "notes"
        self.outside = base / "outside"
        (self.notes / "ok").mkdir(parents=True)
        self.outside.mkdir()
        self.track_path = self.notes / "ok/alpha.md"
        self.track_path.write_text("# alpha")
        self.track = SimpleNamespace(
            name="alpha", path=self.track_path, body="# alpha",
            meta={"track": "alpha", "status": "active", "github": {"repo": "ok/repo"}},
            has_frontmatter=True, repo="ok/repo", tier="private")

    def _run(self, args):
        cfg = {"notes_root": str(self.notes), "repos": {"ok": {"github": "ok/repo"}}}
        with mock.patch("commands.close.load_config", return_value=cfg), \
             mock.patch("commands.close.discover_tracks", return_value=[self.track]), \
             mock.patch("commands.close.find_track_by_name", return_value=self.track), \
             mock.patch("lib.write_guard.repo_visibility", return_value="PRIVATE"), \
             mock.patch("commands.close.write_file") as wf:
            self.write_file = wf
            buf = io.StringIO()
            with redirect_stdout(buf):
                rc = close.run(args)
        return rc, buf.getvalue()

    def test_symlinked_archive_refused(self):
        _symlink(self.outside, self.notes / "ok/archive")
        rc, out = self._run(["alpha", "--state=shipped"])
        self.assertNotEqual(rc, 0)
        self.assertIn("ERROR", out)
        self.assertTrue(self.track_path.exists())
        self.assertEqual(list(self.outside.iterdir()), [])
        # A refused close must not change the track's status either.
        self.write_file.assert_not_called()

    def test_collision_refused(self):
        d = self.notes / "ok/archive/shipped"
        d.mkdir(parents=True)
        (d / "alpha.md").write_text("# old")
        rc, out = self._run(["alpha", "--state=shipped"])
        self.assertNotEqual(rc, 0)
        self.assertIn("ERROR", out)
        self.assertEqual((d / "alpha.md").read_text(), "# old")
        self.assertTrue(self.track_path.exists())
        self.write_file.assert_not_called()

    def test_normal_close_moves(self):
        rc, out = self._run(["alpha", "--state=shipped"])
        self.assertEqual(rc, 0)
        self.assertFalse(self.track_path.exists())
        self.assertTrue((self.notes / "ok/archive/shipped/alpha.md").exists())


if __name__ == "__main__":
    unittest.main()
