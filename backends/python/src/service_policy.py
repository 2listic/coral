"""Machine-selected limits for the orchestrator's demo and workflow services."""

from copy import deepcopy
import json
import os

from directory_permissions import POLICY_ENV, PROFILE_ENV, permitted_locations, policy_rules, resolve_profile
from linked_profiles import profile_entries
from protocol import (
    CONFIGURE_VALIDATION, Error, IDENTITY, WORKFLOW_OPERATIONS, LINKED_PROFILE_FEATURE, configuration_digest,
    configuration_error, read, validate_configuration,
)


RESULT_OPERATIONS = {"outputs", "artifact"}
OPERATIONS = {"describe", "validate", "submit", "status"} | RESULT_OPERATIONS
RUN_OPERATIONS = {"logs", "cancel", "pause", "resume", "replay"}
COUNT_FLAGS = ("-l", "-w", "-c")
COUNT_PATH = ("Executables", "CountLines", "argv", "0")


def check_profile(document, machine=None, *, restricted=False):
    profile = resolve_profile(document, machine, restricted=restricted)
    if not restricted:
        check_service_candidate(profile)
    return profile


def check_service_candidate(profile):
    for name, program in profile.tree["Executables"].items():
        if name == "__extra":
            continue
        for field, disabled in (("script_source", ""), ("endpoint", ""), ("script_directory", ""), ("instance_argv", "false")):
            if program.get(field, {}).get("value", disabled) != disabled:
                raise configuration_error(
                    "This service does not allow workflow-selected scripts or instance argv.",
                    "Executables", name, field,
                )


def demo_count_leaf(configuration):
    try:
        executable = configuration["Executables"]["CountLines"]
        argv = executable["argv"]
        option = argv["0"]
        if (
            executable["binary"]["value"] == "/usr/bin/wc"
            and set(argv) == {"0", "1"}
            and argv["1"]["value"] == "{inputs.document}"
            and option["value"] in COUNT_FLAGS
        ):
            return option
    except (KeyError, TypeError):
        pass
    raise Error("invalid_configuration", "Demo editing requires the bundled CountLines executable")


def check_demo_change(machine, candidate):
    expected = deepcopy(machine.tree)
    demo_count_leaf(expected)["value"] = demo_count_leaf(candidate.tree)["value"]
    if candidate.tree != expected:
        raise Error("invalid_configuration", "Only the demo executable’s count setting can be changed")


def check_linked_profiles(network, machine, *, edit_demo, restricted=False):
    """Apply the service's profile policy before the orchestrator discovers any child."""
    for entry in profile_entries(network):
        if machine is None:
            raise Error("invalid_configuration", "This service does not accept linked backend profiles")
        if not isinstance(entry, dict) or "document" not in entry:
            raise Error("invalid_configuration", "A linked profile needs a settings document")
        candidate = check_profile(entry["document"], machine, restricted=restricted)
        if edit_demo:
            check_demo_change(machine, candidate)


def demo_configuration_schema(tree, path=()):
    if path == COUNT_PATH:
        return {
            "title": "Counting mode",
            "description": "Count lines (-l), words (-w), or bytes (-c).",
            "properties": {"value": {"enum": list(COUNT_FLAGS)}},
        }
    if not isinstance(tree, dict) or "default_value" in tree:
        return {"const": tree, "readOnly": True}
    return {
        "type": "object",
        "properties": {
            key: demo_configuration_schema(value, (*path, key))
            for key, value in tree.items()
        },
        "required": list(tree),
        "additionalProperties": False,
    }


class ServicePolicy:
    """Apply the same restrictions to every exchange, regardless of transport."""

    def __init__(self, path, mode, permissions):
        if path is None:
            raise Error("invalid_configuration", "A service policy requires --configuration FILE")
        self.demo = mode == "demo"
        self.editable = mode == "editable"
        if self.editable and os.environ.get("CORAL_HTTP_LOCAL", "1") != "1":
            raise Error("permission_denied", "Editable service mode requires a native server and a loopback origin")
        self.configurable = self.demo or self.editable
        self.workflow = mode == "workflow" or permissions is not None
        os.environ.pop(POLICY_ENV, None)
        os.environ.pop(PROFILE_ENV, None)
        rules = None
        if mode == "workflow":
            os.environ[PROFILE_ENV] = "1"
        if permissions is not None:
            try:
                rules = policy_rules(read(permissions))
            except ValueError as error:
                raise Error("invalid_configuration", str(error)) from error
            os.environ[POLICY_ENV] = json.dumps(rules, separators=(",", ":"))
        self.machine = check_profile(read(path), restricted=self.workflow)
        if self.demo:
            demo_count_leaf(self.machine.tree)
        self.operations = set(OPERATIONS)
        if self.configurable:
            self.operations.add("configure")
        if self.editable:
            self.operations.update({"discover_nodes", "inspect_discovered_nodes", "import_workflow_source"})
        self.locations = []
        if self.workflow:
            self.operations.update(RUN_OPERATIONS)
            self.locations = permitted_locations(self.machine, rules)
            if self.locations:
                self.operations.update({"list_workflows", "read_workflow"})
            if any(location["writable"] for location in self.locations):
                self.operations.add("write_workflow")

    def exchange(self, dispatch, request, path, progress, profile):
        operation = request["operation"]
        if operation not in self.operations:
            raise Error("unsupported_operation", "Operation unavailable in this service profile")
        if profile is not None and not (self.configurable or self.workflow):
            raise Error("invalid_configuration", "This service requires a fixed profile")
        if operation in WORKFLOW_OPERATIONS:
            # Archives always belong to the machine, even with a workflow profile.
            location = next((item for item in self.locations if item["id"] == request["location_id"]), None)
            if not location or (operation == "write_workflow" and not location["writable"]):
                raise Error("permission_denied", "Workflow location unavailable")
            profile = None
        candidate = self.machine
        if profile is not None:
            candidate = check_profile(profile, self.machine, restricted=self.workflow)
            if operation in RESULT_OPERATIONS and candidate.runs_directory != self.machine.runs_directory:
                raise Error("invalid_configuration", "Results must belong to the configured runs directory")
        elif operation == "configure":
            if request.get("validate_only"):
                if not self.editable:
                    raise Error("unsupported_operation", "Configuration checks unavailable")
                return validate_configuration(request, self.machine, check_service_candidate)
            candidate = check_profile({"backend": IDENTITY, "configuration": request["configuration"]})
        if self.demo and candidate is not self.machine:
            check_demo_change(self.machine, candidate)
        if operation in {"validate", "submit"}:
            machine = self.machine if self.configurable or self.workflow else None
            check_linked_profiles(request["network"], machine, edit_demo=self.demo, restricted=self.workflow)
        if not self.configurable and request.get("configuration_digest") == "":
            request = {**request, "configuration_digest": configuration_digest(candidate)}
        result = dispatch(request, path, progress, profile)
        if operation in {"describe", "configure"}:
            self.publish(result)
        return result

    def publish(self, result):
        header = result["__backend"]
        header["operations"] = [op for op in header["operations"] if op in self.operations]
        if not self.editable and "features" in header:
            header["features"] = [f for f in header["features"] if not f.startswith("source_language:")]
        if not self.editable and CONFIGURE_VALIDATION in header.get("features", []):
            header["features"].remove(CONFIGURE_VALIDATION)
        for field in (
            "configuration_file", "configuration_section_renames",
            "workflow_locations",
        ):
            header.pop(field, None)
        if self.demo:
            header["configuration_schema"] = demo_configuration_schema(header["configuration"])
        elif self.workflow:
            if self.locations:
                header["workflow_locations"] = self.locations
                header["operations"] = sorted(set(header["operations"]) |
                                              (self.operations & set(WORKFLOW_OPERATIONS)))
            # Accept embedded profiles without publishing or editing the machine profile.
            header["configuration_digest"] = ""
            header.pop("configuration", None)
            header.pop("configuration_schema", None)
        elif not self.configurable:
            if LINKED_PROFILE_FEATURE in header.get("features", []):
                header["features"].remove(LINKED_PROFILE_FEATURE)
            header["configuration_digest"] = ""
            header.pop("configuration", None)
            header.pop("configuration_schema", None)
            header.pop("workflow_configuration", None)
