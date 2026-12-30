"""Run a user's check command without a shell, with a time limit."""
import os
import shlex
import signal
import subprocess
import tempfile
import threading
from pathlib import Path
from typing import Optional

TIMEOUT_SECONDS = 300
TAIL_LINES = 20
_TAIL_BYTES = 64 * 1024


class VerifyError(Exception):
    """The command could not be started."""


_OPERATORS = set("();<>|&")


def _argv(command: str):
    # No shell runs this, so `a && b` would pass `&&` and `b` to `a` and could
    # report success for a check that never ran. Refuse instead.
    if "\n" in command or "\r" in command:
        raise VerifyError("the command has a line break")
    lexer = shlex.shlex(command, posix=True, punctuation_chars=True)
    lexer.whitespace_split = True
    lexer.commenters = ""
    try:
        for token in lexer:
            if token and set(token) <= _OPERATORS:
                raise VerifyError(
                    f"no shell runs the command, so {token!r} would not work. "
                    "Put the check in a script, or use sh -c '...'")
        # Windows takes the whole string: shlex would eat its backslashes.
        return command if os.name == "nt" else shlex.split(command)
    except ValueError as error:
        raise VerifyError(f"cannot read the command: {error}")


def _kill_tree(process) -> None:
    """Stop the command and whatever it started. Safe after it has exited."""
    try:
        if os.name != "nt":
            os.killpg(process.pid, signal.SIGKILL)
        elif process.poll() is None:
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(process.pid)],
                           capture_output=True, timeout=30)
            process.kill()
    except (OSError, subprocess.SubprocessError):
        pass
    process.wait()


def _interrupt(signum, frame):
    raise SystemExit(128 + signum)


def _tail(handle) -> str:
    handle.seek(0, os.SEEK_END)
    handle.seek(max(0, handle.tell() - _TAIL_BYTES))
    text = handle.read().decode("utf-8", "replace")
    return "\n".join(text.splitlines()[-TAIL_LINES:])


def run_check(command: str, cwd: Path, timeout: int = TIMEOUT_SECONDS) -> tuple:
    """(exit code, output tail). The code is None when the time limit was hit."""
    argv = _argv(command)
    if not argv:
        raise VerifyError("the command is empty")
    # A file, not a pipe: a child that outlives the command cannot stall us.
    with tempfile.TemporaryFile() as output:
        # Turn SIGTERM into an exception, so the check is stopped with us.
        main = threading.current_thread() is threading.main_thread()
        previous = signal.signal(signal.SIGTERM, _interrupt) if main else None
        try:
            try:
                process = subprocess.Popen(
                    argv, cwd=str(cwd), stdin=subprocess.DEVNULL, stdout=output,
                    stderr=subprocess.STDOUT, start_new_session=os.name != "nt")
            except (OSError, ValueError) as error:
                raise VerifyError(f"cannot run the command: {error}")
            code: Optional[int] = None
            try:
                code = process.wait(timeout=timeout)
            except subprocess.TimeoutExpired:
                pass
            finally:
                _kill_tree(process)
        finally:
            if previous is not None:
                signal.signal(signal.SIGTERM, previous)
        return code, _tail(output)
