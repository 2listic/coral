"""Filesystem guard shipped verbatim to the Linux host running a stage.

Keep this file standalone: SSH and Slurm workers need only Python 3.
"""
import ctypes
import json
import os
import platform
import sys
from pathlib import Path


# Linux UAPI, landlock.h. ABI 3 is the first with TRUNCATE.
EXECUTE = 1 << 0
READ = (1 << 2) | (1 << 3)
WRITE = sum(1 << bit for bit in (1, 4, 5, 7, 8, 9, 10, 12, 13, 14))
HANDLED = (1 << 15) - 1
RIGHTS = {"read": READ, "write": WRITE, "execute": EXECUTE}


class PathRule(ctypes.Structure):
    _pack_ = 1
    _fields_ = [("allowed_access", ctypes.c_uint64), ("parent_fd", ctypes.c_int32)]


def checked(result):
    if result < 0:
        number = ctypes.get_errno()
        raise OSError(number, os.strerror(number))
    return result


def restrict(grants, checks):
    if sys.platform != "linux" or platform.machine() not in ("x86_64", "aarch64"):
        raise ValueError("directory permissions require Linux x86_64 or aarch64 with Landlock ABI >= 3")
    libc = ctypes.CDLL(None, use_errno=True)
    create, add, enforce = 444, 445, 446
    if checked(libc.syscall(create, 0, 0, 1)) < 3:
        raise ValueError("directory permissions require Landlock ABI >= 3")
    mask = ctypes.c_uint64(HANDLED)
    rules = checked(libc.syscall(create, ctypes.byref(mask), ctypes.sizeof(mask), 0))
    roots = []
    try:
        for grant in grants:
            root = Path(grant["path"]).resolve(strict=True)
            allow = set(grant["allow"])
            if root == Path("/") or not (root.is_dir() or root.is_file() or root.is_char_device()):
                raise ValueError(f"Expected a directory below / or a runtime file: {root}")
            for other, rights in roots:
                if (root == other or root.is_relative_to(other) or other.is_relative_to(root)) and (
                    ("write" in allow and "execute" in rights) or
                    ("write" in rights and "execute" in allow)
                ):
                    raise ValueError("Overlapping write and execute grants require one explicit combined grant")
            roots.append((root, allow))
            fd = os.open(root, os.O_PATH | os.O_NOFOLLOW)
            try:
                access = sum(RIGHTS[right] for right in allow)
                if not root.is_dir():
                    access &= EXECUTE | (1 << 1) | (1 << 2) | (1 << 14)
                rule = PathRule(access, fd)
                checked(libc.syscall(add, rules, 1, ctypes.byref(rule), 0))
            finally:
                os.close(fd)
        for name, right in checks:
            path = Path(name)
            if not path.is_absolute() or ".." in path.parts:
                raise ValueError(f"Expected an absolute {right} path: {name}")
            resolved = path.resolve()
            if not any(right in allow and resolved.is_relative_to(root) for root, allow in roots):
                raise ValueError(f"Permission denied ({right}): {name}")
        checked(libc.prctl(38, 1, 0, 0, 0))  # PR_SET_NO_NEW_PRIVS
        checked(libc.syscall(enforce, rules, 0))
        # Some shared filesystems accept a path rule but cannot apply it.
        # Report that during validation instead of failing after submission.
        if checks:
            for root, allow in roots:
                if "read" in allow and root.is_dir():
                    os.close(os.open(root, os.O_RDONLY | os.O_DIRECTORY))
    finally:
        os.close(rules)


if __name__ == "__main__":
    try:
        restrict(*json.loads(sys.argv[1]))
        if len(sys.argv) > 2:
            # Do not forward the service environment or agent sockets.
            # Application-specific variables are applied inside the guard.
            runtime = {"PATH", "HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "TMPDIR", "LD_LIBRARY_PATH"}
            environment = {k: v for k, v in os.environ.items()
                           if k in runtime or k.startswith(("SLURM_", "OMP_", "OMPI_MCA_"))}
            os.execvpe(sys.argv[2], sys.argv[2:], environment)
    except (OSError, RuntimeError, ValueError) as error:
        sys.exit(f"Directory policy: {error}")
