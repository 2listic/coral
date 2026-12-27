import hashlib
import json
import os
import stat
import sys
from pathlib import Path

def open_artifact(path, root):
    if not path.resolve().is_relative_to(root.resolve()):
        raise FileNotFoundError(path)
    fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW)
    stream = os.fdopen(fd, 'rb')
    if not stat.S_ISREG(os.fstat(stream.fileno()).st_mode):
        stream.close()
        raise FileNotFoundError(path)
    return stream

def revision(info):
    fields = (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)
    return hashlib.sha256(repr(fields).encode()).hexdigest()

def checksum(stream):
    digest = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b''):
        digest.update(chunk)
    return digest.hexdigest()

if len(sys.argv) == 1:
    result = {}
    for name, filename, directory, recorded in json.load(sys.stdin):
        try:
            with open_artifact(Path(filename), Path(directory)) as stream:
                before = revision(os.fstat(stream.fileno()))
                current = not recorded or checksum(stream) == recorded
                if current and before == revision(os.fstat(stream.fileno())):
                    result[name] = before
        except OSError:
            pass
    print(json.dumps(result))
else:
    path, root = map(Path, sys.argv[1:3])
    offset, size = map(int, sys.argv[3:5])
    expected, recorded = sys.argv[5:7]
    try:
        with open_artifact(path, root) as stream:
            before = revision(os.fstat(stream.fileno()))
            if (expected and before != expected) or (offset == 0 and recorded and checksum(stream) != recorded):
                sys.stdout.buffer.write(b"changed")
                sys.exit(0)
            stream.seek(offset)
            data = stream.read(size)
            if before != revision(os.fstat(stream.fileno())):
                sys.stdout.buffer.write(b"changed")
            else:
                sys.stdout.buffer.write(before.encode() + b"\n" + data)
    except OSError:
        sys.stdout.buffer.write(b"changed")
