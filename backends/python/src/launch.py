"""Start the standalone orchestrator from a per-user environment on Linux and macOS."""

import fcntl
import hashlib
import os
from pathlib import Path
import subprocess
import sys


HERE = Path(__file__).resolve().parent


def interpreter():
    requirements = HERE.parent / "requirements.txt"
    cache = Path(os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache")
    if not cache.is_absolute():
        cache = Path.home() / ".cache"
    root = cache / "coral" / "python"
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    # A new Python or dependency set must not mutate a running worker's environment.
    key = hashlib.sha256(
        os.fsencode(sys.executable) + sys.version.encode() + requirements.read_bytes()
    ).hexdigest()
    env = root / key
    python = env / "bin" / "python"
    ready = env / ".ready"
    with (root / f"{key}.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if not (ready.is_file() and python.is_file()):
            # A failed or interrupted installation is retried on the next launch.
            ready.unlink(missing_ok=True)
            for args in (
                [sys.executable, "-I", "-m", "venv", env],
                [python, "-I", "-m", "pip", "--isolated", "--require-virtualenv",
                 "--disable-pip-version-check", "--no-input", "install", "-r", requirements],
            ):
                # Keep the entire exchange stream intact during first launch.
                subprocess.run(args, stdin=subprocess.DEVNULL, stdout=sys.stderr, check=True)
            ready.touch()
    return python


if __name__ == "__main__":
    try:
        executable = interpreter()
        os.execv(executable, [executable, HERE / "orchestrator", *sys.argv[1:]])
    except (OSError, subprocess.CalledProcessError) as error:
        sys.exit(f"Could not start the Python backend. {error}")
