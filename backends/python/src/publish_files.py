import fcntl, json, os, shutil, stat, sys, tempfile
from contextlib import ExitStack
from pathlib import Path

files = json.load(sys.stdin)
with ExitStack() as cleanup:
    pending = []
    directories = set()
    for source, destination, root, overwrite in files:
        dest = Path(destination)
        parent = dest.parent.resolve()
        if not parent.is_relative_to(Path(root).resolve()):
            raise ValueError(f'Output leaves its configured directory: {dest}')
        parent.mkdir(parents=True, exist_ok=True)
        directories.add(parent)
        scratch = Path(cleanup.enter_context(tempfile.TemporaryDirectory(dir=parent, prefix='.publish-')))
        staged = scratch / 'new'
        shutil.copyfile(source, staged)
        staged.chmod(Path(source).stat().st_mode & 0o666)
        pending.append((staged, parent / dest.name, overwrite, destination))

    for directory in sorted(directories):
        fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
        cleanup.callback(os.close, fd)
        fcntl.flock(fd, fcntl.LOCK_EX)

    committed = []
    try:
        for staged, dest, overwrite, destination in pending:
            backup = None
            if overwrite:
                try:
                    mode = dest.lstat().st_mode
                except FileNotFoundError:
                    pass
                else:
                    if not stat.S_ISREG(mode):
                        raise ValueError(f'Cannot replace a non-regular file: {dest}')
                    backup = staged.parent / 'old'
                    os.link(dest, backup, follow_symlinks=False)
                os.replace(staged, dest)
            else:
                try:
                    os.link(staged, dest)
                except FileExistsError:
                    print(destination, file=sys.stderr)
                    raise SystemExit(int(sys.argv[1])) from None
            committed.append((dest, backup))
    except BaseException:
        for dest, backup in reversed(committed):
            if backup is None:
                dest.unlink()
            else:
                os.replace(backup, dest)
        raise
