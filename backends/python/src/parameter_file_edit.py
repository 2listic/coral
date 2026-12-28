"""Read and update existing CORAL parameter files in configured directories."""

import json
import sys
from pathlib import Path, PurePosixPath

from public_registry import editor_tree, native_settings
from execution import Machine
from parameter_files import parse_prm, validate_parameter_values
from protocol import Error, check, encode, parameter_text

# This program runs next to the file, including when its target is behind SSH.
ACCESS = Path(__file__).with_name("parameter_access.py").read_text(encoding="utf-8")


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
    if not target or not (target.delegated or template):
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
