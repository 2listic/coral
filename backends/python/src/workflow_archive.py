"""Access configured workflow collections on the orchestrator or an SSH target."""

import json
import os
import sys
import subprocess
import tempfile
from pathlib import Path, PurePosixPath

from directory_permissions import POLICY_ENV
from execution import Machine, scp_command
from protocol import Error, WORKFLOW_OPERATIONS, check, encode

# Same filesystem semantics on the orchestrator and on the configured SSH host.
WORKFLOW_BYTES = 4 * 1024 * 1024
ACCESS = Path(__file__).with_name("archive_access.py").read_text(encoding="utf-8")


def write_remote(location, machine, fields):
    root = PurePosixPath(location.directory)
    template = root / ".workflow-upload-XXXXXXXX"
    staging = PurePosixPath(
        machine.call(["mktemp", "-d", str(template)]).stdout.decode().rstrip("\n")
    )
    if staging.parent != root or not staging.name.startswith(".workflow-upload-"):
        raise Error("workflow_storage_error", "Unexpected workflow upload directory")
    pending = str(staging / "contents")
    request = {key: value for key, value in fields.items() if key != "content"}
    handled = False
    try:
        with tempfile.TemporaryDirectory(prefix="dealiix-workflow-") as directory:
            local = Path(directory) / "contents"
            local.write_text(fields["content"], encoding="utf-8")
            try:
                subprocess.run(
                    scp_command(location.target.ssh, pending, str(local), download=False),
                    capture_output=True, check=True, timeout=45,
                )
            except (OSError, subprocess.SubprocessError) as error:
                raise Error("workflow_storage_error", "Workflow upload failed") from error
        result = machine.call(
            ["python3", "-c", ACCESS, location.directory, pending],
            data=encode(request).encode(),
        ).stdout
        handled = True
        return result
    finally:
        # A dropped SSH connection also makes best-effort cleanup unavailable.
        if not handled:
            try:
                machine.call(
                    ["sh", "-c", 'rm -f -- "$1" && rmdir -- "$2"', "sh", pending, str(staging)],
                    required=False,
                )
            except Error:
                pass


def access_workflows(config, request):
    operation = request["operation"]
    assert operation in WORKFLOW_OPERATIONS
    location = config.workflow_locations.get(request["location_id"])
    if location is None:
        raise Error("unknown_workflow_location", "Select a configured workflow location")
    fields = {"operation": operation}
    if operation != "list_workflows":
        fields["workflow_name"] = request["workflow_name"]
    if operation == "write_workflow":
        if not location.writable:
            raise Error("workflow_read_only", "This workflow location is read-only")
        fields["expected_revision"] = request["expected_revision"]
        fields["content"] = encode(request["network"])
        if len(fields["content"].encode()) > WORKFLOW_BYTES:
            # Whitespace and ASCII escaping can inflate a previously readable
            # file beyond the storage limit on an unchanged round trip.
            fields["content"] = json.dumps(request["network"], ensure_ascii=False,
                                           allow_nan=False, separators=(",", ":"))

    if POLICY_ENV in os.environ:
        checks = [(location.directory, "read")]
        if operation == "write_workflow":
            checks.append((location.directory, "write"))
        python = "python3" if location.target.ssh else sys.executable
        result = Machine(location.target).call(
            [python, "-c", ACCESS, location.directory],
            data=encode(fields).encode(), checks=checks,
        ).stdout
    elif location.target.ssh:
        machine = Machine(location.target)
        if operation == "write_workflow":
            result = write_remote(location, machine, fields)
        else:
            result = machine.call(
                ["python3", "-c", ACCESS, location.directory], data=encode(fields).encode()
            ).stdout
    else:
        try:
            result = subprocess.run(
                [sys.executable, "-c", ACCESS, location.directory],
                input=encode(fields).encode(), capture_output=True, check=True, timeout=45,
            ).stdout
        except (OSError, subprocess.SubprocessError) as error:
            raise Error("workflow_storage_error", "Workflow storage is unavailable") from error
    reply = json.loads(result)
    if "error" in reply:
        raise Error(reply["error"]["code"], reply["error"]["message"])
    result = reply["result"]
    if operation == "read_workflow":
        check("workflow-v1" if "registries" in result["network"] else "network", result["network"], "invalid_network")
    return result
