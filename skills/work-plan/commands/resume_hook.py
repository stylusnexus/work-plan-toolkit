"""resume-hook subcommand: opt in to the session-start resume note.

Usage: resume-hook <enable|disable|status>
"""
import json

from lib import resume_hook, visibility_cache
from lib.config import load_config, ConfigError
from lib.github_state import fetch_visibility_concurrent
from lib.prompts import prompt_yes_no


def run(args: list) -> int:
    action = args[0] if args else "status"
    if action not in ("enable", "disable", "status"):
        print("usage: work_plan.py resume-hook <enable|disable|status>")
        return 2
    path = resume_hook.settings_path()
    try:
        if action == "status":
            print(f"resume hook: {resume_hook.state()} ({path})")
            return 0
        if action == "disable":
            result = resume_hook.disable()
        else:
            print(f"This adds one SessionStart hook to {path}:\n")
            print(json.dumps(resume_hook.entry(), indent=2))
            print("\nClaude Code then runs it when a session starts, after /clear "
                  "and after a compact.")
            if not prompt_yes_no("Add it?"):
                print("Cancelled. Nothing was changed.")
                return 1
            result = resume_hook.enable()
    except resume_hook.SettingsError as error:
        print(f"ERROR: {error}")
        return 1
    if result == "edited":
        print(f"The work-plan hook in {path} was edited by hand, so it is left "
              "as it is. Change or remove it there.")
        return 1
    if action == "enable":
        _remember_visibility()
    print({"enabled": "✓ Resume hook added.",
           "unchanged": "Resume hook is already on.",
           "disabled": "✓ Resume hook removed.",
           "off": "Resume hook is not on."}[result])
    return 0


def _remember_visibility() -> None:
    """The note reads visibility from a local cache; fill it now."""
    try:
        repos = load_config().get("repos") or {}
    except ConfigError:
        return
    slugs = [e["github"] for e in repos.values() if e and e.get("github")]
    visibility_cache.remember(fetch_visibility_concurrent(slugs))
