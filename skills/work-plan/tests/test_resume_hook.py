"""resume-hook: only its own settings entry is ever added or removed."""
from __future__ import annotations

import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

SKILL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILL_ROOT))

import work_plan
from commands import resume_hook as command
from lib import resume_hook

OTHER = {"matcher": "startup", "hooks": [{"type": "command", "command": "other.sh"}]}


class HookCase(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        env = mock.patch.dict(os.environ, {"CLAUDE_CONFIG_DIR": tmp.name})
        env.start()
        self.addCleanup(env.stop)
        self.path = Path(tmp.name) / "settings.json"

    def write(self, data):
        self.path.write_text(json.dumps(data), encoding="utf-8")

    def read(self):
        return json.loads(self.path.read_text(encoding="utf-8"))

    def test_enable_keeps_other_settings_and_is_idempotent(self):
        before = {"model": "x", "hooks": {"SessionStart": [OTHER]}}
        self.write(before)
        self.assertEqual(resume_hook.enable(), "enabled")
        self.assertEqual(resume_hook.enable(), "unchanged")
        data = self.read()
        self.assertEqual(data["model"], "x")
        self.assertEqual(data["hooks"]["SessionStart"], [OTHER, resume_hook.entry()])
        backup = self.path.with_name("settings.json.work-plan-backup")
        self.assertEqual(json.loads(backup.read_text(encoding="utf-8")), before)
        self.assertEqual(resume_hook.state(), "on")

    def test_disable_removes_only_our_entry(self):
        self.write({"hooks": {"SessionStart": [OTHER]}})
        resume_hook.enable()
        self.assertEqual(resume_hook.disable(), "disabled")
        self.assertEqual(self.read(), {"hooks": {"SessionStart": [OTHER]}})
        self.assertEqual(resume_hook.disable(), "off")

    def test_disable_on_a_file_that_held_only_ours(self):
        resume_hook.enable()
        resume_hook.disable()
        self.assertEqual(self.read(), {})

    def test_edited_entry_is_left_alone(self):
        edited = resume_hook.entry()
        edited["hooks"][0]["timeout"] = 99
        self.write({"hooks": {"SessionStart": [edited]}})
        self.assertEqual(resume_hook.enable(), "edited")
        self.assertEqual(resume_hook.disable(), "edited")
        self.assertEqual(self.read()["hooks"]["SessionStart"], [edited])

    def test_a_wrapper_or_other_script_counts_as_edited(self):
        for key, value in (("command", "/my/wrapper.sh"), ("script", "/my/other.py")):
            edited = resume_hook.entry()
            if key == "command":
                edited["hooks"][0]["command"] = value
            else:
                edited["hooks"][0]["args"][0] = value
            self.write({"hooks": {"SessionStart": [edited]}})
            self.assertEqual(resume_hook.disable(), "edited")
            self.assertEqual(resume_hook.enable(), "edited")

    def test_disable_keeps_the_copy_made_before_enable(self):
        self.write({"model": "x"})
        resume_hook.enable()
        resume_hook.disable()
        backup = self.path.with_name("settings.json.work-plan-backup")
        self.assertEqual(json.loads(backup.read_text(encoding="utf-8")), {"model": "x"})

    def test_unsaveable_text_leaves_the_file_and_no_temp(self):
        text = '{"note": "\\ud83d"}'
        self.path.write_text(text, encoding="utf-8")
        with self.assertRaises(resume_hook.SettingsError):
            resume_hook.enable()
        self.assertEqual(self.path.read_text(encoding="utf-8"), text)
        self.assertEqual(list(self.path.parent.glob("*.tmp")), [])

    @unittest.skipIf(os.name == "nt", "symlinks need privileges on Windows")
    def test_a_dangling_link_stays_a_link(self):
        real = self.path.parent / "dotfiles.json"
        self.path.symlink_to(real)
        resume_hook.enable()
        self.assertTrue(self.path.is_symlink())
        self.assertTrue(real.is_file())

    def test_an_old_script_path_is_replaced_not_duplicated(self):
        old = resume_hook.entry()
        old["hooks"][0]["args"][0] = "/gone/skill/work_plan.py"
        self.write({"hooks": {"SessionStart": [old]}})
        self.assertEqual(resume_hook.state(), "stale")
        self.assertEqual(resume_hook.enable(), "enabled")
        self.assertEqual(self.read()["hooks"]["SessionStart"], [resume_hook.entry()])

    def test_broken_settings_are_never_overwritten(self):
        for text in ("{ not json", "[]", '{"hooks": []}'):
            self.path.write_text(text, encoding="utf-8")
            with self.assertRaises(resume_hook.SettingsError):
                resume_hook.enable()
            self.assertEqual(self.path.read_text(encoding="utf-8"), text)

    def test_enable_asks_first(self):
        with mock.patch.object(command, "prompt_yes_no", return_value=False), \
             redirect_stdout(io.StringIO()) as out:
            self.assertEqual(command.run(["enable"]), 1)
        self.assertIn("SessionStart", out.getvalue())
        self.assertFalse(self.path.exists())

    def test_command_is_registered(self):
        self.assertIn("resume-hook", work_plan.SUBCOMMANDS)
        self.assertIn("resume-hook", [d[0] for d in work_plan.DESCRIPTIONS])


if __name__ == "__main__":
    unittest.main()
