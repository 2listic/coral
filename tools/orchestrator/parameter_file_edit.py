"""Read and update existing CORAL parameter files in configured directories."""

import json
import sys
from pathlib import PurePosixPath

from public_registry import editor_tree, native_settings
from execution import Machine
from parameter_files import parse_prm, validate_parameter_values
from protocol import Error, check, encode, parameter_text

# This program runs next to the file, including when its target is behind SSH.
ACCESS = """
import fcntl
import hashlib
import json
import os
import secrets
import stat
import sys
from contextlib import ExitStack
from pathlib import Path

LIMIT = 4 * 1024 * 1024
DIRECTORY = os.O_RDONLY | os.O_DIRECTORY
FILE = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK

class EditError(Exception):
    pass

def revision(data):
    return "sha256:" + hashlib.sha256(data).hexdigest()

def write_atomically(directory, name, data, mode):
    if len(data) > LIMIT:
        raise EditError("parameter_file_too_large", "Parameter file exceeds 4 MiB")
    temporary = ".parameters-" + secrets.token_hex(16)
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600, dir_fd=directory)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
            os.fchmod(stream.fileno(), stat.S_IMODE(mode) & 0o666)
        os.replace(temporary, name, src_dir_fd=directory, dst_dir_fd=directory)
    finally:
        try:
            os.unlink(temporary, dir_fd=directory)
        except FileNotFoundError:
            pass

def edit(root, parts, request):
    directory = Path(root).joinpath(*parts[:-1]).resolve(strict=True)
    allowed = [Path(root).resolve(strict=True)]
    if request.get("parameter_directory"):
        allowed.append(Path(request["parameter_directory"]).resolve(strict=True))
    anchor = next((entry for entry in allowed if directory.is_relative_to(entry)), None)
    if anchor is None:
        raise EditError("parameter_file_access", "Parameter file is outside its configured directory")
    name = parts[-1]
    saving = request["operation"] == "write_parameter_file"
    with ExitStack() as stack:
        parent = os.open(anchor, DIRECTORY | os.O_NOFOLLOW)
        stack.callback(os.close, parent)
        for part in directory.relative_to(anchor).parts:
            parent = os.open(part, DIRECTORY | os.O_NOFOLLOW, dir_fd=parent)
            stack.callback(os.close, parent)
        if saving:
            fcntl.flock(parent, fcntl.LOCK_EX)
        fd = os.open(name, FILE, dir_fd=parent)
        with os.fdopen(fd, "rb") as stream:
            mode = os.fstat(stream.fileno()).st_mode
            if not stat.S_ISREG(mode):
                raise EditError("invalid_parameter_file", "Expected a regular parameter file")
            data = stream.read(LIMIT + 1)
        if len(data) > LIMIT:
            raise EditError("parameter_file_too_large", "Parameter file exceeds 4 MiB")

        content = data.decode("utf-8")
        file_format = "prm" if name.endswith(".prm") else "json"
        if request.get("template"):
            return {"content": content, "revision": revision(data)}
        wrapper = None
        if file_format == "json":
            document = json.loads(content)
            files = document.get("files") if isinstance(document, dict) else None
            if isinstance(files, dict) and isinstance(files.get("parameters.prm"), str):
                wrapper = document
                content = files["parameters.prm"]
                file_format = "prm"

        result = {"format": file_format,
                  "resolved_path": str(directory / name),
                  "revision": revision(data)}
        if wrapper is not None:
            result["member"] = "files.parameters.prm"
        if not saving:
            return {**result, "content": content}
        if request["expected_revision"] != result["revision"]:
            raise EditError("parameter_conflict", "Parameter file changed. Reopen it before saving.")
        if request["parameter_format"] != file_format:
            raise EditError("invalid_parameter_file", "The parameter file format has changed")

        updated = request["parameter_content"]
        if updated != content:
            if wrapper is not None:
                wrapper["files"]["parameters.prm"] = updated
                updated = json.dumps(wrapper, indent=2, ensure_ascii=False, allow_nan=False) + "\\n"
            data = updated.encode("utf-8")
            write_atomically(parent, name, data, mode)
        return {**result, "revision": revision(data)}

try:
    payload = json.load(sys.stdin)
    response = {"result": edit(sys.argv[1], payload.pop("parts"), payload)}
except EditError as error:
    response = {"error": {"code": error.args[0], "message": error.args[1]}}
except FileNotFoundError:
    response = {"error": {"code": "parameter_file_not_found", "message": "Parameter file does not exist"}}
except ValueError:
    response = {"error": {"code": "invalid_parameter_file", "message": "Parameter file is not valid UTF-8 or JSON"}}
except OSError:
    response = {"error": {"code": "parameter_file_access", "message": "Cannot access a regular file within the configured parameter directory"}}
print(json.dumps(response, allow_nan=False))
"""


def source_path(target, value, *, generator):
    root = target.directory
    for prefix, folder in (
        ("{workdir}/", target.directory),
        ("{workflowdir}/", target.workflow_directory),
    ):
        if value.startswith(prefix):
            root = folder
            value = value.removeprefix(prefix)
            break
    parts = value.split("/")
    if (not root or any(part in {"", ".", ".."} for part in parts)
        or any(char in value for char in "\0\r\n{}\\")
        or PurePosixPath(value).suffix not in ({".prm", ".json", ".yaml", ".yml"} if generator else {".prm", ".json"})):
        raise Error(
            "invalid_parameter_path",
            "Use a supported relative parameter file path in a configured workdir or workflowdir",
        )
    return root, parts


def parameter_file_access(target, resource_id, *, template=False):
    root, parts = source_path(target, resource_id, generator=template)
    payload = {"operation": "read_parameter_file", "parts": parts}
    if root == target.directory and target.parameter_directory:
        payload["parameter_directory"] = target.parameter_directory
    if template:
        payload["template"] = True
    python = "python3" if target.ssh else sys.executable
    machine = Machine(target)

    def access(**fields):
        raw = machine.call([python, "-c", ACCESS, root], data=encode({**payload, **fields}).encode())
        response = json.loads(raw.stdout)
        if "error" in response:
            raise Error(response["error"]["code"], response["error"]["message"])
        return response["result"]

    return access


def read_parameter_template(target, resource_id):
    from parameter_materialization import parse_template

    stored = parameter_file_access(target, resource_id, template=True)()
    tree, prototype = parse_template(resource_id, stored["content"])
    return tree, prototype, stored["revision"]


def access_parameter_file(config, request):
    target = config.targets.get(request["target_type"])
    template = target and target.parameter_generator and request["operation"] == "read_parameters"
    if not target or not (target.plugin or template):
        raise Error("unknown_parameter_target", "Select an installed CORAL target")
    resource_id = request["resource_id"]
    if template:
        tree, _, revision = read_parameter_template(target, resource_id)
        return {"parameters": editor_tree(tree), "revision": revision}
    access = parameter_file_access(target, resource_id)
    stored = access()
    content = stored["content"]
    tree = parse_prm(content) if stored["format"] == "prm" else json.loads(content)
    check("parameters", tree, "invalid_parameters")
    if request["operation"] == "read_parameters":
        return {"parameters": editor_tree(tree), "revision": stored["revision"]}
    if stored["revision"] != request["expected_revision"]:
        raise Error("parameter_conflict", "Parameters changed. Reopen them before saving.")
    edited = native_settings(tree, request["parameters"])
    validate_parameter_values(tree, edited, target.name)
    if tree != edited:
        content = parameter_text(edited, "parameters.prm") if stored["format"] == "prm" else encode(edited)
    written = access(operation="write_parameter_file", expected_revision=stored["revision"],
                     parameter_format=stored["format"], parameter_content=content)
    return {"revision": written["revision"]}
