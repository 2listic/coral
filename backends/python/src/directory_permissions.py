"""Machine policy. It never comes from a workflow, a profile or the registry."""
import json
import os
import sys
from pathlib import Path, PurePosixPath

from protocol import Error, profile_configuration

PROFILE_ENV = "CORAL_WORKFLOW_PROFILES"
POLICY_ENV = "CORAL_DIRECTORY_PERMISSIONS"
GUARD = Path(__file__).with_name("directory_guard.py")


def policy_rules(document):
    if not isinstance(document, dict) or set(document) != {"permissions"}:
        raise ValueError("Expected a permissions array in the machine policy")
    rules = document["permissions"]
    if not isinstance(rules, list) or not rules:
        raise ValueError("At least one directory grant is required")
    for rule in rules:
        if not isinstance(rule, dict) or set(rule) != {"path", "allow"}:
            raise ValueError("Each grant must contain only path and allow")
        path, allow = rule["path"], rule["allow"]
        if (not isinstance(path, str) or not PurePosixPath(path).is_absolute()
                or len(PurePosixPath(path).parts) < 2 or ".." in PurePosixPath(path).parts
                or any(c in path for c in "\0\n\r")):
            raise ValueError("Expected an absolute directory below /")
        if not isinstance(allow, list) or not allow or any(
            right not in ("read", "write", "execute") for right in allow
        ):
            raise ValueError("Expected read, write or execute permissions")
    return rules


def binds_machine_resources():
    return POLICY_ENV in os.environ or PROFILE_ENV in os.environ


def resolve_profile(document, machine, *, restricted=None):
    if restricted is None:
        restricted = binds_machine_resources()
    if not restricted:
        return profile_configuration(document, machine)
    if machine and isinstance(document, dict) and isinstance(document.get("configuration"), dict):
        # The browser can supply just application definitions. Explicit host
        # and storage settings still have to match the destination.
        defaults = {key: machine.tree[key] for key in ("Hosts", "General", "workflow_locations")
                    if key in machine.tree}
        document = {**document, "configuration": {**defaults, **document["configuration"]}}
    candidate = profile_configuration(document, machine)
    check_profile_resources(candidate, machine or candidate)
    return candidate


def check_profile_resources(candidate, machine):
    # The workflow supplies programs, not network destinations or run storage.
    if candidate.runs_directory != machine.runs_directory or candidate.hosts != machine.hosts:
        raise Error("invalid_configuration", "Workflow hosts and run storage must match the machine profile")
    if machine.max_parallel_stages and (
        candidate.max_parallel_stages == 0 or candidate.max_parallel_stages > machine.max_parallel_stages
    ):
        raise Error("invalid_configuration", "Workflow concurrency exceeds the machine limit")
    for target in candidate.targets.values():
        if target.endpoint or target.environment.get("CORAL_PLUGINS"):
            raise Error("invalid_configuration", "Directory permissions require explicit plugin file paths")


def permitted_locations(machine, rules=None):
    """Only advertise the intersection with machine-owned workflow storage."""
    result = []
    for name, location in machine.workflow_locations.items():
        path = PurePosixPath(location.directory)
        rights = {"read", "write"} if rules is None else {
            right for grant in rules if path.is_relative_to(grant["path"]) for right in grant["allow"]
        }
        if "read" in rights and ".." not in path.parts:
            result.append({"id": name, "label": location.label,
                           "writable": location.writable and "write" in rights})
    return result


def guarded(target, argv, checks=()):
    if POLICY_ENV not in os.environ:
        return argv
    interpreter = "/usr/bin/python3" if target.ssh else sys.executable
    payload = json.dumps([json.loads(os.environ[POLICY_ENV]), checks], separators=(",", ":"))
    return [interpreter, "-I", "-S", "-c", GUARD.read_text(), payload, *argv]


def preflight(machine, target, paths=()):
    if POLICY_ENV not in os.environ:
        return
    checks = list(paths)
    if target.binary:
        checks.extend([(target.binary, "read"), (target.binary, "execute")])
    if plugin := target.environment.get("CORAL_PLUGIN"):
        checks.extend([(plugin, "read"), (plugin, "execute")])
    for script in (target.script_directory, target.script_path):
        if script:
            checks.extend([(script, "read"), (script, "execute")])
    for path in (target.parameter_template, target.parameter_schema):
        if path:
            checks.append((path, "read"))
    checks.extend([(target.run_root, "write"), (target.run_root, "read")])
    if target.delegated:
        checks.append((target.directory, "write"))
    result = machine.call([], checks=checks, required=False)
    if result.returncode:
        reason = result.stderr.decode(errors="replace").strip()
        raise Error("invalid_configuration", f"{target.name}: {reason or 'Directory policy unavailable'}")
