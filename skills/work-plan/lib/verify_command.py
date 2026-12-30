"""Run a user's check command without a shell, with a time limit."""
import os
import shlex
import signal
import subprocess
import tempfile
from pathlib import Path
from typing import Optional

TIMEOUT_SECONDS = 300
TAIL_LINES = 20
_TAIL_BYTES = 64 * 1024


class VerifyError(Exception):
    """The command could not be started."""


def _argv(command: str):
    # Windows takes the whole string: shlex would eat its backslashes.
    if os.name == "nt":
        return command
    try:
        return shlex.split(command)
    except ValueError as error:
        raise VerifyError(f"cannot read the command: {error}")


def _stop(process) -> None:
    """Stop the command and, on POSIX, everything it started."""
    try:
        if os.name == "nt":
            process.kill()
        else:
            os.killpg(process.pid, signal.SIGKILL)
    except OSError:
        pass
    process.wait()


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
            _stop(process)
        except BaseException:
            _stop(process)
            raise
        return code, _tail(output)
