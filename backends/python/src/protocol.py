"""Validate the workflow protocol and resolve the network into execution stages."""

import hashlib
import json
import posixpath
import re
import tempfile
from collections import Counter
from collections.abc import Mapping
from contextlib import contextmanager
from copy import deepcopy
from dataclasses import dataclass, replace
from dataclasses import field as dataclass_field
from graphlib import CycleError, TopologicalSorter
from urllib.parse import urlsplit
from pathlib import Path, PurePosixPath

from executable_ports import (
    argument_at, arguments_for, expand_arguments, parse_interface, relative_path,
)
from file_ports import (
    FILE_PORT, dynamic_file_family,
    instance_file_declarations, instance_file_ports,
)
from public_registry import public_registry
from registry_scopes import node_registry, scope_at

from jsonschema import Draft202012Validator
from jsonschema.exceptions import ValidationError, best_match
from jsonschema.validators import extend
from referencing import Registry, Resource
from rfc8785 import dumps as canonical_json

SCHEMAS = Path(__file__).resolve().parents[3] / "schemas"
SCHEMA_DOCUMENTS = {
    path.name.removesuffix(".schema.json"): json.loads(path.read_text())
    for path in SCHEMAS.glob("*.schema.json")
}
SCHEMA_DOCUMENTS["orchestrator-configuration"] = json.loads(
    (Path(__file__).resolve().parents[1] / "configuration.schema.json").read_text(encoding="utf-8")
)
SCHEMA_REGISTRY = Registry().with_resources(
    (document["$id"], Resource.from_contents(document))
    for document in SCHEMA_DOCUMENTS.values()
)
IDENTITY = {"id": "orchestrator"}
VERSION = 1
BACKEND_VERSION = "1"
OPERATIONS = [
    "describe", "discover_nodes", "inspect_discovered_nodes", "configure", "validate", "submit", "status", "logs", "outputs",
    "cancel", "pause", "resume", "replay", "import_workflow_source", "export_run_bash", "artifact",
    "read_parameters", "write_parameters", "resolve_files",
]
WORKFLOW_OPERATIONS = ["list_workflows", "read_workflow", "write_workflow"]
LINKED_PROFILE_FEATURE = "linked_workflow_profiles"
CONFIGURE_VALIDATION = "configure_validation"
DIRECTORY_VARIABLES = ("workdir", "rundir", "workflowdir")
REGISTRY_LABELS = (
    "display_name", "palette_section", "palette_subsection", "class_name",
    "overload_group", "variant_name",
)
QID = re.compile(r"[A-Za-z0-9_-]+")
POSITIVE = "[Integer range 1...2147483647 (inclusive)]"
CONTROL = "orchestrator::dependency"
DEFAULT_PARALLEL_STAGES = 8
FILE_TYPE = "orchestrator::GenericFile"
LOCAL_FILE = "orchestrator::LocalFile"
REMOTE_FILE = "orchestrator::RemoteFile"
FILE_TYPES = {FILE_TYPE, LOCAL_FILE, REMOTE_FILE}
TRANSFER_TYPE = "orchestrator::Transfer"
SELECTION_TYPE = "orchestrator::Selection"
JSON_SELECTION_READER = "orchestrator::ReadJsonSelection"
JSON_READERS = {
    "orchestrator::ReadJsonDouble": "double",
    "orchestrator::ReadJsonInt": "int",
    "orchestrator::ReadJsonBool": "bool",
    "orchestrator::ReadJsonString": "std::string",
    JSON_SELECTION_READER: "selection",
}
LITERAL_DEFAULTS = {"bool": "false", "int": "0", "unsigned int": "0", "double": "0", "std::string": ""}
VALUE_TYPES = {*LITERAL_DEFAULTS, SELECTION_TYPE}
LITERAL_PATTERNS = {
    "bool": "[Bool]", "int": "[Integer range -2147483648...2147483647 (inclusive)]",
    "unsigned int": "[Integer range 0...4294967295 (inclusive)]",
    "double": "[Double]", "std::string": "[Anything]",
}
class Error(Exception):
    def __init__(self, code, message, *, qualified_id=None):
        super().__init__(message)
        self.code = code
        self.qualified_id = qualified_id


class ConfigurationError(Error):
    """Keep field paths for a validation reply and render the same issues on save."""
    def __init__(self, problems):
        self.problems = [{"path": list(path), "message": message} for path, message in problems]
        super().__init__("invalid_configuration", "\n".join(
            f"{' / '.join(path) or 'Configuration'}: {message}" for path, message in problems
        ))


def configuration_error(message, *path):
    return ConfigurationError([(path, message)])


@contextmanager
def configuration_field(*path):
    """Locate an error raised by a parser shared with workflow execution."""
    try:
        yield
    except Error as error:
        raise configuration_error(str(error), *path) from error


def diagnostic(error, default_code):
    result = {"code": getattr(error, "code", default_code), "message": str(error)}
    if getattr(error, "qualified_id", None) is not None:
        result["qualified_id"] = error.qualified_id
    if getattr(error, "partial", None):
        result["partial"] = error.partial
    if getattr(error, "node_path", None):
        result["node_path"] = error.node_path
    return result


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, document):
    with tempfile.NamedTemporaryFile(
        mode="w",
        encoding="utf-8",
        dir=path.parent,
        prefix=f".{path.name}-",
        delete=False,
    ) as file:
        temporary = Path(file.name)
        try:
            file.write(encode(document))
            file.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def encode(document):
    return json.dumps(document, indent=2, allow_nan=False) + "\n"


def check(schema, document, code):
    name, _, fragment = schema.partition("#")
    schema_document = SCHEMA_DOCUMENTS[name]
    if fragment:
        schema_document = {"$ref": f"{schema_document['$id']}#{fragment}"}
    validator = Draft202012Validator(schema_document, registry=SCHEMA_REGISTRY)
    error = best_match(validator.iter_errors(document))
    if error:
        raise Error(code, f"{error.json_path}: {error.message}")


def configuration_problems(tree):
    """Report each configuration error at its editable field, including section keys."""
    def keys_of(validator, path, value, schema):
        section = tree
        for key in path:
            section = section.get(key) if isinstance(section, dict) else None
        if isinstance(value, str) and (
            value == "__extra" or not isinstance(section, dict) or value not in section
        ):
            yield ValidationError(f"Choose a name from {' / '.join(path)}.")

    # jsonschema normally reports missing and forbidden keys at the parent
    # object, and combines all unexpected keys into one error.
    def required(validator, names, instance, schema):
        if isinstance(instance, dict):
            for name in names:
                if name not in instance:
                    yield ValidationError("This field is required.", path=[name])

    def properties(validator, rules, instance, schema):
        if isinstance(instance, dict):
            for name, rule in rules.items():
                if name not in instance:
                    continue
                if rule is False:
                    yield ValidationError("This field is not allowed here.", path=[name])
                else:
                    yield from validator.descend(instance[name], rule, path=name, schema_path=name)

    def additional(validator, rule, instance, schema):
        if rule is not False:
            yield from Draft202012Validator.VALIDATORS["additionalProperties"](validator, rule, instance, schema)
        elif isinstance(instance, dict):
            patterns = schema.get("patternProperties", {})
            for name in instance.keys() - schema.get("properties", {}).keys():
                if not any(re.search(pattern, name) for pattern in patterns):
                    yield ValidationError("This entry is not allowed here.", path=[name])

    validator = extend(Draft202012Validator, {
        "x-coral-keys-of": keys_of,
        "required": required,
        "properties": properties,
        "additionalProperties": additional,
    })(SCHEMA_DOCUMENTS["orchestrator-configuration"], registry=SCHEMA_REGISTRY)
    for error in validator.iter_errors(tree):
        path = list(error.absolute_path)
        if "propertyNames" in error.absolute_schema_path:
            path.append(error.instance)
        elif path[-1:] == ["value"] and isinstance(error.instance, str):
            path.pop()
        message = error.message
        if error.validator == "enum":
            message = "Choose one of " + ", ".join(map(json.dumps, error.validator_value)) + "."
        elif error.validator == "type":
            message = f"Expected a JSON {error.validator_value}."
        elif error.validator == "anyOf":
            message = "Expected a valid parameter entry or section."
        if error.validator in {"pattern", "enum", "maxLength", "const", "x-coral-keys-of"}:
            message = error.schema.get("description", message)
        yield tuple(map(str, path)), message


def leaf(value, pattern, documentation):
    return {
        "value": value,
        "default_value": value,
        "pattern": pattern,
        "pattern_description": pattern,
        "documentation": documentation,
    }


def values(tree):
    return {
        key: item["value"] if isinstance(item.get("value"), str) else values(item)
        for key, item in tree.items()
        if key != "__extra"
    }


def clean_parameters(tree):
    return {
        key: clean_parameters(value) if isinstance(value, dict) else value
        for key, value in tree.items()
        if key != "__extra"
    }


def positive(value, label, maximum=2147483647):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{1,10}", value) or not 1 <= int(value) <= maximum:
        raise Error(
            "invalid_configuration", f"{label} must be an integer from 1 to {maximum}"
        )
    return int(value)


@dataclass(frozen=True)
class Target:
    name: str
    binary: str
    directory: str
    plugin: str
    plugin_id: str
    launcher: str
    scheduler: str
    ssh: dict
    argv: list[str] | None = None
    environment: dict[str, str] = dataclass_field(default_factory=dict)
    mpi_mode: str = "backend"
    display_name: str = ""
    registry_labels: dict[str, str] = dataclass_field(default_factory=dict)
    workflow_directory: str = ""
    run_directory: str = ""
    parameter_directory: str = ""
    slurm: dict = dataclass_field(default_factory=dict)
    mpi_enabled: str = "false"
    mpi_processes: str = "1"
    allow_exclusive: bool = False
    dependency_ports: bool = True
    visualizer_root: str = ""
    visualizer_url: str = ""
    script_directory: str = ""
    host_name: str = ""
    script_path: str = ""
    parameter_generator: bool = False
    parameter_file: str = ""
    parameter_template: str = ""
    instance_file_ports: bool = False
    instance_argv: bool = False
    interface: dict = dataclass_field(default_factory=dict)
    configuration_defaults: dict = dataclass_field(default_factory=dict)
    python_plugins: str = ""

    @property
    def delegated(self):
        return bool(self.plugin or self.python_plugins)

    @property
    def run_root(self):
        return self.run_directory or self.directory

    @property
    def kind(self):
        return "coral" if self.delegated else "executable"

    @property
    def node_type(self):
        return "network" if self.delegated else "void_function"


@dataclass(frozen=True)
class Host:
    name: str
    ssh: dict
    workdir: str
    rundir: str
    workflowdir: str
    parameter_directory: str
    scheduler: str
    launcher: str
    coral_mpi_mode: str
    slurm: dict
    visualizer_root: str
    display_name: str = ""
    visualizer_url: str = ""


@dataclass(frozen=True)
class WorkflowLocation:
    label: str
    directory: str
    writable: bool
    target: Host


@dataclass
class Configuration:
    tree: dict
    runs_directory: Path
    targets: dict
    workflow_locations: dict[str, WorkflowLocation]
    hosts: dict[str, Host]
    section_renames: list = dataclass_field(default_factory=list)
    max_parallel_stages: int = DEFAULT_PARALLEL_STAGES
    json_selection_choices: tuple[str, ...] = ("value",)


def mpi_launcher(value, label):
    if not value or any(char in value for char in "\0\r\n") or (
        "/" in value and not PurePosixPath(value).is_absolute()
    ):
        raise Error("invalid_configuration", f"{label}: expected a command or absolute path")
    return value


def slurm_settings(settings, label):
    nodes = positive(settings.get("nodes", "1"), f"{label}.nodes")
    partition = settings.get("partition", "")
    limit = settings.get("time_limit", "00:10:00")
    if not re.fullmatch(r"[A-Za-z0-9_.,-]*", partition) or not re.fullmatch(
        r"(?:[0-9]+-)?[0-9]+(?::[0-5]?[0-9]){0,2}", limit
    ):
        raise Error("invalid_configuration", f"{label}: invalid partition or time limit")
    return nodes, partition, limit


def section_name_pattern(section):
    """Use the same named-entry rule for editing and loading a section."""
    schema = SCHEMA_DOCUMENTS["orchestrator-configuration"]["properties"][section]
    return schema["propertyNames"]["pattern"]


def structured_hosts(group):
    hosts = {}
    for name, record in group.items():
        address = record.get("address", "")
        options = record.get("ssh", {})
        if not address and options:
            raise configuration_error("Set an address to use SSH options.", "Hosts", name, "address")
        ssh = {**options, "host": address} if address else {}
        if address:
            with configuration_field("Hosts", name, "ssh", "port"):
                positive(ssh.get("port", "22"), f"Hosts.{name}.ssh.port", 65535)
        workflow = record.get("workflowdir", "")
        parameters = record.get("parameter_directory", "")
        visualizer = record.get("visualizer_root", "")
        label = f"Hosts.{name}"
        viewer = record.get("visualizer_url", "")
        if viewer:
            try:
                base = urlsplit(viewer)
                valid = (visualizer and base.scheme in {"http", "https"} and base.hostname
                         and base.username is None and base.password is None and not base.query and not base.fragment
                         and not any(ch.isspace() or ch == chr(92) for ch in viewer))
                base.port  # Parse and validate an optional explicit port.
            except ValueError:
                valid = False
            if not valid:
                raise configuration_error("Use an HTTP(S) base URL and set visualizer_root.", "Hosts", name, "visualizer_url")
        scheduler = record.get("scheduler", "none")
        mpi = record.get("mpi", {})
        with configuration_field("Hosts", name, "mpi", "launcher"):
            launcher = mpi_launcher(
                mpi.get("launcher", "srun" if scheduler == "slurm" else "mpirun"),
                f"{label}.mpi.launcher",
            )
        coral_mode = mpi.get("coral_mode", "backend")
        slurm = record.get("slurm", {})
        if "slurm" in record and scheduler != "slurm":
            raise configuration_error("Select the slurm scheduler to use these settings.", "Hosts", name, "slurm")
        if scheduler == "slurm":
            with configuration_field("Hosts", name, "slurm"):
                slurm_settings(slurm, f"{label}.slurm")
        hosts[name] = Host(
            name, ssh,
            record["workdir"], record["rundir"], workflow, parameters,
            scheduler, launcher, coral_mode, slurm, visualizer,
            record.get("display_name", "").strip(), viewer,
        )
    return hosts


def profile_configuration(document, machine=None):
    check("backend-settings", document, "invalid_configuration")
    backend = document["backend"]
    if (
        backend["id"] != IDENTITY["id"]
        or "plugin" in backend
        or backend.get("version", BACKEND_VERSION) != BACKEND_VERSION
        or backend.get("plugins")
    ):
        raise Error("incompatible_backend", "Settings target a different backend")
    tree = document["configuration"]
    if document.get("portable"):
        if machine is None:
            raise Error("missing_machine_profile", "Select local backend resources for the portable workflow")
        tree = {
            **tree,
            **{key: machine.tree[key] for key in ("runs_directory", "Hosts") if key in machine.tree},
        }
        for section, fields in {
            "Executables": ("binary", "plugin", "environment"),
            "Parameters": ("template",),
        }.items():
            configured = machine.tree.get(section, {})
            tree[section] = {
                name: ({**{key: value for key, value in entry.items() if key not in fields},
                        **{key: configured.get(name, {})[key] for key in fields
                           if key in configured.get(name, {})}}
                       if isinstance(entry, dict) else entry)
                for name, entry in tree.get(section, {}).items()
            }
    return configuration(tree)


def reserved_executable_names(config):
    """Keep proposed entry keys, node types and file target identities distinct."""
    kinds = (*config.targets, *FILE_TYPES, *JSON_READERS, SELECTION_TYPE, TRANSFER_TYPE)
    return (set(config.tree["Executables"]) | {target.name for target in config.targets.values()}
            | {key.removeprefix("orchestrator::") for key in kinds})


def require_configuration(request, config):
    if request["configuration_digest"] != configuration_digest(config):
        raise Error("stale_configuration", "Refresh the active backend configuration")


def validate_configuration(request, current, check_candidate=None):
    """Check a draft against the active revision without discovering or persisting it."""
    require_configuration(request, current)
    try:
        candidate = configuration(request["configuration"])
        if check_candidate:
            check_candidate(candidate)
    except ConfigurationError as error:
        return {"valid": False, "problems": error.problems}
    return {"valid": True, "problems": []}


def configuration(tree):
    from json_values import selection_options

    problems = sorted(set(configuration_problems(tree)))
    if problems:
        raise ConfigurationError(problems)
    settings = values(tree)
    root = Path(settings["runs_directory"])
    max_parallel_stages = int(settings.get("max_parallel_stages", DEFAULT_PARALLEL_STAGES))
    choices = settings.get("json_selection_choices", '["value"]')
    with configuration_field("json_selection_choices"):
        json_selection_choices = tuple(selection_options(choices, "json_selection_choices"))
    hosts = structured_hosts(settings["Hosts"])
    for host in hosts.values():
        if not host.ssh and Path(host.rundir).resolve() == root.resolve():
            raise configuration_error("Choose a directory distinct from runs_directory.", "Hosts", host.name, "rundir")
    targets = {}
    identities = set()
    for name, target in settings["Executables"].items():
        host = hosts[target["target"]]
        environment = target.get("environment", {})
        if any("\0" in value or key.endswith("\n") for key, value in environment.items()):
            raise configuration_error("Invalid environment name or value.", "Executables", name, "environment")
        plugin = target.get("plugin", "")
        plugin_id = target.get("plugin_id", "")
        python_plugins = target.get("python_plugins", "")
        if python_plugins:
            if plugin:
                raise configuration_error("Choose either a native library or Python plugins.",
                                          "Executables", name, "plugin")
            for field in ("mpi_enabled", "mpi_processes"):
                if field in target:
                    raise configuration_error("coral-python does not support MPI settings.",
                                              "Executables", name, field)
        delegated = bool(plugin or python_plugins)
        script_directory = target.get("script_directory", "")
        instance_files = target.get("instance_file_ports", "false")
        instance_argv = target.get("instance_argv", "false")
        if script_directory and (delegated or "argv" in target):
            raise configuration_error(
                "script_directory requires a standalone interpreter without fixed argv",
                "Executables", name, "script_directory",
            )
        if delegated and "argv" in target:
            raise configuration_error(
                "argv is for standalone programs",
                "Executables", name, "argv",
            )
        argv = None
        if "argv" in target:
            arguments = target["argv"]
            if arguments.keys() != {str(index) for index in range(len(arguments))}:
                raise configuration_error(
                    "argv must be a section indexed consecutively from 0",
                    "Executables", name, "argv",
                )
            argv = [arguments[str(index)] for index in range(len(arguments))]
            if any("\x00" in arg for arg in argv):
                raise configuration_error(
                    "argv must contain text leaves without NUL",
                    "Executables", name, "argv",
                )
            if "{parameters_file}" in argv:
                raise configuration_error(
                    "argv: connect the parameter file to an input File port and reference that input",
                    "Executables", name, "argv",
                )
        if delegated or script_directory:
            if instance_argv == "true":
                raise configuration_error("Requires a standalone executable.", "Executables", name, "instance_argv")
            if instance_files == "true":
                raise configuration_error("Requires a standalone executable.", "Executables", name, "instance_file_ports")
        explicit = target.keys() & {"inputs", "outputs"}
        if explicit and delegated:
            raise configuration_error("Declare CORAL ports on the workflow instance.", "Executables", name, sorted(explicit)[0])
        interface = parse_interface(target, name)
        config_defaults = tree["Executables"][name].get("config", {})
        if config_defaults.keys() & {
            "run_policy", "mpi_enabled", "mpi_processes", "exclusive", "parameters", "host", "script", "arguments"
        }:
            raise configuration_error("This configuration uses a reserved stage setting.", "Executables", name, "config")
        with configuration_field("Executables", name, "argv"):
            expand_arguments(argv or (), interface, config_defaults, lambda _: "", lambda _: "", lambda _: "", name)
        enabled = target.get("mpi_enabled", "false")
        processes = target.get("mpi_processes", "1")
        dependency_ports = target.get("dependency_ports", "false")
        allow_exclusive = target.get("allow_exclusive", "false")
        with configuration_field("Executables", name, "mpi_processes"):
            positive(processes, f"{name}.mpi_processes")
        node_id = target["node_id"]
        key = f"orchestrator::{node_id}"
        if key in FILE_TYPES or key in {TRANSFER_TYPE, SELECTION_TYPE, *JSON_READERS} or key in targets:
            raise configuration_error(f"Duplicate node type {key}.", "Executables", name, "node_id")
        file_target_id = target.get("file_target_id", node_id)
        if file_target_id in identities:
            field = "file_target_id" if "file_target_id" in target else "node_id"
            raise configuration_error("Duplicate file target identity.", "Executables", name, field)
        identities.add(file_target_id)
        registry_labels = {field: target[field].strip() for field in REGISTRY_LABELS
                           if field != "display_name" and target.get(field, "").strip()}
        registry_labels.setdefault("palette_subsection", host.display_name or host.name)
        targets[key] = Target(
            file_target_id,
            target["binary"],
            host.workdir,
            plugin,
            plugin_id,
            host.launcher,
            host.scheduler,
            host.ssh,
            argv,
            environment,
            host.coral_mpi_mode if plugin else "backend",
            target.get("display_name", "").strip(),
            registry_labels,
            workflow_directory=host.workflowdir,
            run_directory=host.rundir,
            parameter_directory=host.parameter_directory,
            slurm=host.slurm,
            mpi_enabled=enabled,
            mpi_processes=processes,
            allow_exclusive=allow_exclusive == "true",
            dependency_ports=dependency_ports == "true",
            visualizer_root=host.visualizer_root, visualizer_url=host.visualizer_url,
            script_directory=script_directory,
            host_name=host.name,
            instance_file_ports=instance_files == "true",
            instance_argv=instance_argv == "true",
            interface=interface,
            configuration_defaults=config_defaults,
            python_plugins=python_plugins,
        )
    for name, spec in settings.get("Parameters", {}).items():
        key = f"orchestrator::{name}"
        if key in {*targets, *FILE_TYPES, TRANSFER_TYPE, SELECTION_TYPE, *JSON_READERS}:
            raise configuration_error("Duplicate node type.", "Parameters", name)
        if name in identities:
            raise configuration_error("Duplicate file target identity.", "Parameters", name)
        host_name = spec.get("target", "")
        host = hosts.get(host_name)
        if host_name and host is None:
            raise configuration_error("Choose a host defined in Hosts.", "Parameters", name, "target")
        template = spec.get("template", "")
        dependency_ports = spec.get("dependency_ports", "true")
        suffix = PurePosixPath(template).suffix if template else ".json"
        filename = spec.get("filename", f"parameters{suffix}")
        formats = {".json", ".prm", ".yaml", ".yml"}
        if suffix not in formats:
            raise configuration_error("Expected a JSON, PRM or YAML template.", "Parameters", name, "template")
        if PurePosixPath(filename).suffix not in formats or not re.fullmatch(
            r"[A-Za-z0-9][A-Za-z0-9_.-]*", filename
        ):
            raise configuration_error("Expected a plain JSON, PRM or YAML filename.", "Parameters", name, "filename")
        targets[key] = Target(
            name=name, binary="", directory=host.workdir if host else str(root / "files"),
            plugin="", plugin_id="", launcher="", scheduler="none", ssh=host.ssh if host else {},
            parameter_file=filename, parameter_template=template, parameter_generator=True,
            dependency_ports=dependency_ports == "true",
            registry_labels={"palette_subsection": host.display_name or host.name} if host else {},
            run_directory=host.rundir if host else "", host_name=host_name,
            workflow_directory=host.workflowdir if host else "", visualizer_root=host.visualizer_root if host else "",
            visualizer_url=host.visualizer_url if host else "",
        )
    locations = host_workflow_locations(settings["Hosts"], hosts)
    references = [["Executables", "*", "target"]]
    if "Parameters" in tree:
        references.append(["Parameters", "*", "target"])
    section_renames = [
        {"path": ["Hosts"], "key_pattern": section_name_pattern("Hosts"),
         "references": references},
        {"path": ["Executables"], "key_pattern": section_name_pattern("Executables")},
    ]
    if "Parameters" in tree:
        section_renames.append({"path": ["Parameters"], "key_pattern": section_name_pattern("Parameters")})
    return Configuration(tree, root, targets, locations, hosts, section_renames,
                         max_parallel_stages, json_selection_choices)


def host_workflow_locations(records, hosts):
    locations = {}
    for host in hosts.values():
        record = records[host.name]
        collections = record.get("workflow_locations", {})
        for name, location in collections.items():
            if name in locations:
                raise configuration_error("Duplicate workflow location.", "Hosts", host.name, "workflow_locations", name)
            writable = location.get("writable", "false")
            label = location.get("label", name).strip()
            if not label or len(label) > 120:
                raise configuration_error("Use a nonempty label of up to 120 characters.", "Hosts", host.name, "workflow_locations", name, "label")
            directory = location.get("directory", host.workflowdir)
            if not directory:
                raise configuration_error("Set a directory or a host workflowdir.", "Hosts", host.name, "workflow_locations", name, "directory")
            locations[name] = WorkflowLocation(label, directory, writable == "true", host)
    if all("workflow_locations" not in record for record in records.values()):
        return {host.name: WorkflowLocation(host.name, host.workflowdir, False, host)
                for host in hosts.values() if host.workflowdir}
    if len(locations) > 64:
        raise configuration_error("Too many workflow locations.", "Hosts")
    return locations


def run_policy():
    return leaf(
        "always",
        "[Selection always|if_missing ]",
        "Reuse permanent outputs if their checksums and the effective inputs match a successful run.",
    )


def defaults(target, hosts):
    if target.parameter_generator:
        return {"run_policy": run_policy(), "parameters": {}}
    mpi_help = (
        "Let the application called by the CORAL workflow launch MPI."
        if target.mpi_mode == "application"
        else "Launch the program through MPI."
    )
    result = {"run_policy": run_policy()}
    if not target.python_plugins:
        result.update(
            mpi_enabled=leaf(target.mpi_enabled, "[Bool]", mpi_help),
            mpi_processes=leaf(target.mpi_processes, POSITIVE, "Total MPI ranks when MPI is enabled."),
        )
    result.update(target.configuration_defaults)
    if target.allow_exclusive:
        result["exclusive"] = leaf(
            "false", "[Bool]", "Run this stage without any other active stage in the workflow."
        )
    if target.script_directory:
        result.update(
            host=leaf(target.host_name, f"[Selection {'|'.join(hosts)} ]", "Execution host."),
            script=leaf("", "[Anything]", "Python script relative to the configured script directory."),
            arguments=leaf("[]", "[Anything]", "JSON array with one string per argument."),
        )
    elif target.instance_argv:
        result["arguments"] = leaf(
            json.dumps(target.argv or [], ensure_ascii=False), "[Anything]",
            "Replace the executable's argument array. Use one JSON string per argument.",
        )
    return result


def describe(config, discovery, progress=None, *, rejected=None):
    """Build the registry from target results, supplied as a mapping or completion stream."""
    from directory_permissions import binds_machine_resources
    from parameter_files import validate_parameter_values

    # A client may compile several discovery replies in one schema registry.
    # Only the standalone schema needs a global ID. Its external refs are absolute.
    schema = SCHEMA_DOCUMENTS["orchestrator-configuration"]
    registry = {
        "__backend": {
            **IDENTITY,
            "version": BACKEND_VERSION,
            "operations": [op for op in OPERATIONS if op != "export_run_bash" or not binds_machine_resources()] + (
                [operation for operation in WORKFLOW_OPERATIONS
                 if operation != "write_workflow" or any(location.writable for location in config.workflow_locations.values())]
                if config.workflow_locations else []
            ),
            **({"configuration_section_renames": config.section_renames} if config.section_renames else {}),
            "workflow_locations": [
                {"id": name, "label": location.label, "writable": location.writable}
                for name, location in config.workflow_locations.items()
            ],
            "configuration_digest": configuration_digest(config),
            "configuration": config.tree,
            "configuration_schema": {k: v for k, v in schema.items() if k != "$id"},
            "configuration_file": True,
            "workflow_configuration": True,
            "features": [LINKED_PROFILE_FEATURE, CONFIGURE_VALIDATION, "source_language:bash",
                         *(["source_language:python"] if any(t.python_plugins for t in config.targets.values()) else [])],
        }
    }
    for type_name, value in LITERAL_DEFAULTS.items():
        registry[type_name] = {
            "type": type_name,
            "scalar": {
                "bool": "boolean", "int": "integer", "unsigned int": "integer",
                "double": "number", "std::string": "string",
            }[type_name],
            "node_type": "elementary_constructor",
            "arguments": [{"port_id": "result", "name": "result", "type": type_name, "connection_type": "output"}],
            "inputs": [],
            "outputs": [0],
            "value": value,
            "configuration_exposable": True,
            "configuration": {
                "value": leaf(value, LITERAL_PATTERNS[type_name], "Value used when the input is disconnected."),
                "output_value": leaf("{value}", "[Anything]", "Expression used to compute the typed output."),
            },
        }
    registry["bool"]["display_name"] = "bool"
    registry["std::string"]["display_name"] = "string"
    for type_name, output in JSON_READERS.items():
        name = "string" if output == "std::string" else output
        registry[type_name] = {
            "type": type_name, "node_type": "void_function", "display_name": "Read JSON field",
            "supports_run_when": True,
            "palette_section": "Orchestrator", "overload_group": "Read JSON field", "variant_name": name,
            "arguments": [
                {"port_id": "Input file", "name": "Input file", "type": FILE_PORT, "connection_type": "input"},
                {"port_id": "Result", "name": "Result", "type": output, "connection_type": "output", "runtime_value": True,
                 **({"choices": list(config.json_selection_choices)} if output == "selection" else {})},
            ],
            "inputs": [0], "outputs": [1],
            "configuration": {
                "pointer": leaf("/result", "[Anything]", "JSON Pointer. Use an empty pointer for the entire document."),
                **({"options": leaf(json.dumps(config.json_selection_choices, ensure_ascii=False), "[Anything]",
                                    "Allowed values from the backend profile.")}
                   if output == "selection" else {}),
            },
        }
    file_definition = {
        "type": FILE_TYPE,
        "palette_section": "Orchestrator",
        "node_type": "void_function",
        "arguments": [
            {"port_id": "Produced by", "name": "Produced by", "type": FILE_PORT, "connection_type": "input"},
            {"port_id": "Read by", "name": "Read by", "type": FILE_PORT, "connection_type": "output"},
        ],
        "inputs": [0],
        "outputs": [1],
    }
    registry[FILE_TYPE] = {
        **file_definition,
        "display_name": "GenericFile",
        "configuration": {
            "path": leaf("", "[Anything]", "Path relative to the selected directory."),
            "input_file": leaf("true", "[Bool]", "The file is read by a stage."),
            "output_file": leaf("false", "[Bool]", "The file is written by a stage."),
            "optional": leaf("false", "[Bool]", "Allow the file to be absent."),
            "workdir_collection": leaf("", "[Anything]", "Optional workdir subdirectory for complete, reusable generations of this producer's outputs."),
            "overwrite": leaf("false", "[Bool]", "Replace an existing regular file on publication to a persistent directory."),
            "location": leaf(
                "auto",
                "[Selection auto|workdir|rundir|workflowdir ]",
                "File lifetime and root directory.",
            ),
        },
        "configuration_exposable": True,
        "hidden": True,
    }
    for file_type, remote in ((LOCAL_FILE, False), (REMOTE_FILE, True)):
        display = file_type.split("::")[-1]
        definition = {**file_definition, "type": file_type}
        names = sorted(
            target.name
            for target in config.targets.values()
            if bool(target.ssh) == remote
        )
        registry[file_type] = {
            **definition,
            "display_name": display,
            "configuration": {
                **registry[FILE_TYPE]["configuration"],
                "target": leaf(
                    "auto",
                    "[Selection " + "|".join(["auto", *names]) + " ]",
                    "Working directory and connection used for this file.",
                ),
            },
            "configuration_exposable": True,
        }
    for file_type in (FILE_TYPE, LOCAL_FILE, REMOTE_FILE):
        file_config = registry[file_type]["configuration"]
        registry[file_type]["path_source"] = {
            "path": ["path"],
            "configuration": {key: {**file_config[key], "value": "false"}
                              for key in ("input_file", "output_file")},
        }
    transfer = {
        **file_definition,
        "type": TRANSFER_TYPE,
        "arguments": [
            {"port_id": "Source file", "name": "Source file", "type": FILE_PORT, "connection_type": "input"},
            {
                "port_id": "Destination file", "name": "Destination file",
                "type": FILE_PORT,
                "connection_type": "output",
                "max_connections": 1,
            },
        ],
    }
    registry[TRANSFER_TYPE] = {
        **transfer,
        "display_name": "Transfer",
        "supports_run_when": True,
        "configuration": {"run_policy": run_policy()},
    }
    registry[SELECTION_TYPE] = {
        "type": SELECTION_TYPE,
        "palette_section": "Orchestrator",
        "display_name": "Selection",
        "selection_source": True,
        "value": "first",
        "node_type": "void_function",
        "arguments": [{
            "port_id": "Selected value", "name": "Selected value", "type": "selection", "choices": ["first", "second"], "connection_type": "output",
            "configuration_path": ["choice"],
        }],
        "inputs": [],
        "outputs": [0],
        "configuration": {
            "options": leaf("first | second", "[Anything]", "Separate choices with |."),
            "choice": {
                **leaf("first", "[Anything]", "Value sent to connected configuration inputs."),
                "selection_options": "options",
            },
        },
    }
    if progress is not None:
        builtins = public_registry({key: value for key, value in registry.items() if key != "__backend"})
        check("registry", builtins, "invalid_registry")
        progress(0, len(config.targets), builtins)

    definitions = {}
    results = (
        ((key, discovery[key]) for key in config.targets)
        if isinstance(discovery, Mapping)
        else discovery
    )
    for key, discovered in results:
        try:
            definition = describe_target(config, key, discovered)
            template = definition["configuration"]
            validate_parameter_values(template, template, key)
            batch = public_registry({key: definition})
            check("registry", batch, "invalid_registry")
        except (Error, IndexError, KeyError, TypeError, ValueError) as error:
            if rejected is None:
                raise
            rejected[key] = Error("invalid_registry", f"{key}: {error}")
            continue
        definitions[key] = definition
        if progress is not None:
            progress(len(definitions), len(config.targets), batch)

    if progress is not None and len(definitions) < len(config.targets):
        progress(len(config.targets), len(config.targets), {})

    # Keep the complete reply in profile order regardless of how targets finish.
    registry.update({key: definitions[key] for key in config.targets if key in definitions})
    registry["__backend"]["registry_digest"] = digest(
        public_registry({key: value for key, value in registry.items() if not key.startswith("__")})
    )
    check("registry", public_registry(registry), "invalid_registry")
    return registry


def describe_target(config, key, discovered):
    target = config.targets[key]
    arguments = []
    inputs, outputs = [], []
    if target.dependency_ports:
        inputs.append(len(arguments))
        arguments.append({"port_id": "After", "name": "After", "type": CONTROL, "connection_type": "input",
                          "max_connections": None})
        outputs.append(len(arguments))
        arguments.append({"port_id": "Completed", "name": "Completed", "type": CONTROL, "connection_type": "output"})
    if target.parameter_generator:
        inputs.append(len(arguments))
        arguments.append({"port_id": "template", "name": "Template", "type": FILE_PORT,
                          "connection_type": "input", "min_connections": 0, "max_connections": 1})
        outputs.append(len(arguments))
        arguments.append({"name": "Parameter file", "port_id": "Output files", "type": FILE_PORT,
                          "connection_type": "output", "max_connections": 1})
        inputs.append(len(arguments))
        arguments.append({"port_id": "schema", "name": "JSON Schema", "type": FILE_PORT,
                          "connection_type": "input", "min_connections": 0, "max_connections": 1})
    for side, indices in (("inputs", inputs), ("outputs", outputs)):
        for port in arguments_for(target.interface, side):
            indices.append(len(arguments))
            arguments.append(port)
    definition = {
        "type": key,
        "display_name": target.display_name or key.removeprefix("orchestrator::"),
        "node_type": target.node_type,
        "supports_run_when": True,
        "arguments": arguments,
        "inputs": inputs,
        "outputs": outputs,
    }
    families = {}
    if target.instance_file_ports:
        families = {side: dynamic_file_family(side) for side in ("inputs", "outputs")}
    else:
        if target.delegated or target.parameter_generator or target.script_directory:
            families["inputs"] = dynamic_file_family("inputs")
        if target.delegated or target.script_directory:
            families["outputs"] = dynamic_file_family("outputs")
    if families:
        definition["dynamic_ports"] = families
    definition = {
        **definition,
        "configuration": defaults(target, config.hosts),
        "configuration_exposable": True,
        **({"workflow_inputs": True} if target.delegated else {}),
    }
    if target.parameter_generator:
        definition["configuration_preview"] = True
    definition.update(target.registry_labels)
    if "class_name" not in target.registry_labels:
        definition.setdefault("palette_section", "Orchestrator")
    if target.delegated:
        definition["value"] = {"registry": discovered}
        definition["file_references"] = {
            "file_type": FILE_PORT, "inputs": "{input:{id}}", "outputs": "{output:{id}}",
            "input_directory": "{input_dir:{id}}",
        }
    return definition


def configuration_digest(config):
    return digest(config.tree)


def digest(document):
    return "sha256:" + hashlib.sha256(canonical_json(document)).hexdigest()



def merge_choices(template, supplied, label):
    check("parameters", supplied, "invalid_network")

    def merge(declared, overrides, *, open_section=False):
        result = deepcopy(declared)
        for key, entry in overrides.items():
            if key == "__extra":
                continue
            original = result.get(key)
            if original is None:
                if open_section:
                    result[key] = clean_parameters(entry)
                    continue
                raise Error("invalid_configuration", f"{label}: unknown node configuration entry {key}",
                            qualified_id=label)
            original_leaf = isinstance(original.get("value"), str)
            incoming_leaf = isinstance(entry.get("value"), str)
            if original_leaf != incoming_leaf:
                raise Error("invalid_configuration", f"{label}.{key}: unexpected parameter shape",
                            qualified_id=label)
            if original_leaf:
                original["value"] = entry["value"]
            else:
                result[key] = merge(original, entry, open_section=open_section or key == "parameters")
        return result

    return merge(template, supplied)


def resources(target, tree, label):
    choices = values(tree)
    enabled = "false" if target.python_plugins else choices["mpi_enabled"]
    if choices.get("exclusive", "false") not in {"true", "false"}:
        raise Error("invalid_configuration", f"{label}.exclusive must be true or false")
    if enabled not in {"true", "false"}:
        raise Error(
            "invalid_configuration", f"{label}.mpi_enabled must be true or false"
        )
    ranks = 1 if target.python_plugins else positive(choices["mpi_processes"], f"{label}.mpi_processes")
    mpi = enabled == "true"
    if target.scheduler != "slurm":
        return mpi, ranks, 1, "", ""
    nodes, partition, limit = slurm_settings(target.slurm, f"{label}.slurm")
    tasks = ranks if mpi else 1
    return mpi, ranks, min(nodes, tasks), partition, limit


def identify(network, prefix, seen):
    nodes = network["workflow"]["nodes"]
    for key, node in nodes.items():
        qid = node.setdefault("qualified_id", f"{prefix}{key}")
        if not QID.fullmatch(qid) or qid in seen:
            raise Error("invalid_network", f"Invalid or duplicate qualified_id {qid!r}")
        seen.add(qid)
        if node.get("node_type") == "network":
            identify(node["value"], f"{qid}_", seen)
        elif node.get("value") is None:
            node.pop("value", None)


def dependencies(workflow):
    nodes = workflow["nodes"]
    result = {key: set() for key in nodes}
    for key, edge in workflow["edges"].items():
        parent, child = str(edge["source"]), str(edge["target"])
        if parent not in nodes or child not in nodes:
            known = nodes.get(parent) or nodes.get(child) or {}
            raise Error("invalid_edge", f"Edge {key}: endpoint does not exist",
                        qualified_id=known.get("qualified_id"))
        result[child].add(parent)
    try:
        TopologicalSorter(result).prepare()
    except CycleError as error:
        key = error.args[1][0]
        raise Error("cyclic_network", "The graph contains a cycle",
                    qualified_id=nodes[key].get("qualified_id")) from error
    return result


def graph_ports(workflow, registry):
    from workflow_groups import node_ports, port_identity

    ports = {}
    for key, node in workflow["nodes"].items():
        if node["type"] not in node_registry(registry, node):
            raise Error("unknown_node", f"{node['type']} is unavailable",
                        qualified_id=node["qualified_id"])
        for _, field, index, argument in node_ports(node, registry):
            identity = port_identity(field, index)
            ports[key, field, identity] = argument
    return ports


def counted_edges(workflow, ports):
    """Check that the resolved underlying endpoints exist and respect their limits."""
    from workflow_groups import port_identity

    counts = Counter()
    seen = set()
    nodes = workflow["nodes"]
    edges = {}
    for edge_id, edge in workflow["edges"].items():
        endpoints = []
        for side, direction, field, default in (
            ("source", "output", "source_output", None), ("target", "input", "target_input", 1),
        ):
            key = str(edge[side])
            field = field if field in edge else side + "_handle"
            index = edge[field]
            address = key, field, port_identity(field, index)
            port = ports.get(address)
            qid = nodes.get(key, {}).get("qualified_id")
            if port is None or port.get("connection_type", direction) not in {direction, "pass_through"}:
                raise Error("invalid_edge", f"Edge {edge_id}: unknown {side} port {index}", qualified_id=qid)
            counts[address] += 1
            limit = port.get("max_connections", default)
            if limit is not None and counts[address] > limit:
                raise Error("invalid_edge", f"Edge {edge_id}: {side} port accepts at most {limit} connections",
                            qualified_id=qid)
            endpoints.append(address)
        connection = tuple(endpoints)
        if connection in seen:
            raise Error("invalid_edge", f"Edge {edge_id}: duplicate connection",
                        qualified_id=nodes[endpoints[1][0]]["qualified_id"])
        seen.add(connection)
        edges[edge_id] = connection
    for address, port in ports.items():
        minimum = port.get("min_connections", 0)
        if counts[address] < minimum:
            raise Error("invalid_edge", f"{port['name']} requires at least {minimum} connections",
                        qualified_id=nodes[address[0]]["qualified_id"])
    return edges


def check_root_connections(workflow, registry):
    """Validate all edges before evaluating conditions and removing unavailable branches."""
    from json_values import selection_options
    from parameter_files import check_selection_edge
    from workflow_groups import base_types

    nodes = workflow["nodes"]
    ports = graph_ports(workflow, registry)
    edges = counted_edges(workflow, ports)
    static, runtime = {}, {}
    incoming = {}
    for edge_id, (source, target) in edges.items():
        provided, expected = ports[source], ports[target]
        candidates = {provided["type"], *base_types(provided)}
        virtual = target[1] == "target_handle"
        if virtual and provided["type"] == "selection":
            candidates.add("std::string")
        qid = nodes[target[0]]["qualified_id"]
        if expected["type"] not in candidates:
            raise Error("invalid_edge", f"Edge {edge_id}: {provided['type']} is incompatible with {expected['type']}",
                        qualified_id=qid)
        source_node = nodes[source[0]]
        if expected["type"] == "selection" and not virtual and provided["type"] == "selection":
            offered = provided.get("choices")
            if JSON_READERS.get(source_node["type"]) == "selection":
                template = node_registry(registry, source_node)[source_node["type"]]["configuration"]
                effective = merge_choices(template, source_node.get("configuration", {}), source_node["qualified_id"])
                offered = selection_options(effective["options"]["value"], source_node["qualified_id"])
            check_selection_edge(offered, expected.get("choices"), qid)
        if virtual or source[1] == "source_handle":
            static[edge_id] = workflow["edges"][edge_id]
            incoming.setdefault(target[0], []).append((edge_id, source, target))
        else:
            runtime[edge_id] = workflow["edges"][edge_id]

    runtime_primitives = set()
    for key in TopologicalSorter(dependencies({**workflow, "edges": static})).static_order():
        for edge_id, source, target in incoming.get(key, ()):
            if source[1] == "source_handle":
                continue
            if ports[source].get("runtime_value") or source[0] in runtime_primitives:
                if nodes[target[0]]["type"] not in LITERAL_DEFAULTS or target[2] != ("value",):
                    raise Error("invalid_edge", "A runtime value requires a typed primitive input",
                                qualified_id=nodes[target[0]]["qualified_id"])
                runtime_primitives.add(target[0])
                runtime[edge_id] = static[edge_id]
    dependencies({**workflow, "edges": runtime})


def without_unavailable(workflow, registry, excluded):
    nodes, edges = workflow["nodes"], workflow["edges"]
    missing = {key for key, node in nodes.items()
               if node_registry(registry, node)[node["type"]].get("_unavailable")}
    if not missing:
        return workflow
    following = {key: set() for key in nodes}
    for edge in edges.values():
        following[str(edge["source"])].add(str(edge["target"]))
    pending = list(missing)
    while pending:
        for dependent in following[pending.pop()] - missing:
            missing.add(dependent)
            pending.append(dependent)
    if len(missing) == len(nodes):
        node = next(node for node in nodes.values()
                    if node_registry(registry, node)[node["type"]].get("_unavailable"))
        raise Error("target_unavailable", f"Target {node['type']} is unavailable; no feasible nodes remain",
                    qualified_id=node["qualified_id"])
    for key in missing:
        node = nodes[key]
        excluded.add(node["qualified_id"])
        if node.get("node_type") == "network":
            excluded.update(child["qualified_id"] for child in recursive_nodes(node["value"]))
    return {**workflow, "nodes": {k: v for k, v in nodes.items() if k not in missing},
            "edges": {k: e for k, e in edges.items()
                      if str(e["source"]) not in missing and str(e["target"]) not in missing}}


def recursive_nodes(network):
    for node in network["workflow"]["nodes"].values():
        yield node
        if node.get("node_type") == "network":
            yield from recursive_nodes(node["value"])


def native_type_key(value):
    """Match native C++ type spelling across the supported CORAL registries."""
    value = re.sub(r"(?<![A-Za-z0-9_])const(?=[^A-Za-z0-9_])", "", value)
    value = re.sub(r"\s|__cxx11::|__1::", "", value).replace(",std::monostate", "")
    while (start := value.find("basic_string<char")) != -1:
        depth = 1
        for end in range(start + len("basic_string<"), len(value)):
            depth += (value[end] == "<") - (value[end] == ">")
            if depth == 0:
                value = value[:start] + "string" + value[end + 1:]
                break
        else:
            break
    return value


def compatible_native_port(candidates, expected, registry):
    if registry.get("__backend", {}).get("type_matching") != "coral-python":
        return native_type_key(expected) in map(native_type_key, candidates)
    widening = {"bool": ("int", "float"), "int": ("float",)}
    return expected == "any" or any(
        actual in ("any", expected) or expected in widening.get(actual, ())
        for actual in candidates
    )


def native_graph(network, registry, *, offline_children=None):
    """Check declared CORAL interfaces without evaluating solver nodes."""
    from public_registry import TYPE_ONLY_NODES
    from workflow_groups import base_types, flatten_workflow, node_ports, port_identity

    workflow = flatten_workflow(network["workflow"], registry, native=True)
    order = TopologicalSorter(dependencies(workflow)).static_order()
    nodes = workflow["nodes"]
    definitions = {}
    ports = {}
    for key, node in nodes.items():
        qid = node["qualified_id"]
        definition = registry.get(node["type"])
        if "run_when" in node:
            raise Error("unsupported_feature", "Native CORAL nodes do not support run_when", qualified_id=qid)
        if definition is None:
            raise Error("unknown_node", f"{qid}: {node['type']} is absent from the CORAL registry",
                        qualified_id=qid)
        if definition.get("node_type") in TYPE_ONLY_NODES:
            raise Error("invalid_network", f"{qid}: {node['type']} has no constructor", qualified_id=qid)
        if node.get("node_type") == "network":
            child_registry = definition.get("value")
            child_registry = child_registry.get("registry", registry) if isinstance(child_registry, dict) else registry
            if offline_children:
                child_registry = offline_children.get(qid, child_registry)
            native_graph(node["value"], child_registry, offline_children=offline_children)
            if "arguments" in node:
                definition = node
        elif node.get("node_type", definition["node_type"]) != definition["node_type"]:
            raise Error("invalid_network", f"{qid}: node_type disagrees with the CORAL registry",
                        qualified_id=qid)
        if "choices" in node and not definition.get("_unavailable"):
            if not definition.get("selection_source") or node.get("value") not in node["choices"]:
                raise Error("invalid_parameters", f"{qid}: invalid selection literal", qualified_id=qid)
        definitions[key] = definition
        instance = {**node, **{field: definition[field] for field in ("arguments", "inputs", "outputs")}}
        for _, field, index, argument in node_ports(instance, registry):
            identity = port_identity(field, index)
            ports[key, field, identity] = argument

    incoming = {key: [] for key in nodes}
    for edge_id, (source, target) in counted_edges(workflow, ports).items():
        incoming[target[0]].append((edge_id, source, target))

    resolved = {}
    for key in order:
        feeds = {}
        for edge_id, source, target in incoming[key]:
            provided, expected = ports[source], ports[target]
            if expected["type"] == "selection":
                from parameter_files import check_selection_edge
                check_selection_edge(provided.get("choices") if provided["type"] == "selection" else None,
                                     expected.get("choices", []), nodes[key]["qualified_id"])
            candidates = resolved.get(source, (provided["type"], *base_types(provided)))
            if not compatible_native_port(candidates, expected["type"], registry):
                raise Error(
                    "invalid_edge",
                    f"CORAL edge {edge_id}: {provided['type']} is incompatible with {expected['type']}",
                    qualified_id=nodes[key]["qualified_id"],
                )
            if target[1] == "target_input":
                feeds.setdefault(definitions[key]["inputs"][target[2]], candidates)

        definition = definitions[key]
        for index, argument in enumerate(definition["outputs"]):
            if definition["arguments"][argument]["connection_type"] == "pass_through":
                if argument in feeds:
                    resolved[key, "source_output", index] = feeds[argument]


@dataclass
class Stage:
    key: str
    qid: str
    target: Target
    node: dict
    choices: dict
    resources: tuple
    inputs: dict = dataclass_field(default_factory=dict)
    outputs: dict = dataclass_field(default_factory=dict)
    workflow_inputs: dict = dataclass_field(default_factory=dict)
    scalar_source: str | None = None
    scalar_configuration: dict | None = None
    scalar_source_port: str | None = None
    scalar_output_port: str | None = None
    scalar_arguments: dict = dataclass_field(default_factory=dict)
    scalar_dependencies: dict = dataclass_field(default_factory=dict)
    file_arguments: dict = dataclass_field(default_factory=dict)
    file_aliases: dict = dataclass_field(default_factory=lambda: {"input": {}, "output": {}})

    @property
    def json_reader(self):
        return self.node["type"] in JSON_READERS

    @property
    def transfer(self):
        return self.node["type"] == TRANSFER_TYPE

    @property
    def exclusive(self):
        return self.choices.get("exclusive", {}).get("value") == "true"


@dataclass
class FileBinding:
    qid: str
    path: str
    location: str
    optional: bool
    producer_qid: str | None = None
    producer_workdir: str | None = None
    workflow_directory: str | None = None
    target: Target | None = None
    producer_run_root: str | None = None
    overwrite: bool = False
    workdir_collection: str = ""
    resolved_output: str | None = None
    collection_digest: str | None = None

    def input_path(self, run_id, consumer_workdir):
        if self.resolved_output is not None:
            return self.resolved_output
        if self.producer_run_root and self.producer_qid:
            return str(PurePosixPath(self.producer_run_root) / run_id / self.producer_qid / self.path)
        return self.final_path(run_id, consumer_workdir)

    def final_path(self, run_id, consumer_workdir):
        workdir = self.producer_workdir or (
            self.target.directory if self.target else consumer_workdir
        )
        if self.workdir_collection:
            root = PurePosixPath(workdir) / self.workdir_collection / run_id / self.producer_qid
        elif self.location == "workflowdir":
            root = PurePosixPath(self.workflow_directory)
        elif self.location == "rundir":
            root = PurePosixPath(self.producer_run_root or workdir)
            root = root / run_id / self.producer_qid
        else:
            root = PurePosixPath(workdir)
        return str(root / self.path)


def local_file_target(config):
    return Target(
        name="local-files",
        binary="",
        directory=str(config.runs_directory / "files"),
        plugin="",
        plugin_id="",
        launcher="",
        scheduler="none",
        ssh={},
    )


def file_target(config, file_type, binding, requested, producer, consumers):
    qid = binding.qid
    native_readers = [stage.target for stage in consumers if not stage.transfer and not stage.json_reader]
    if file_type == FILE_TYPE:
        if producer is not None and not producer.transfer:
            return producer.target
        if producer is not None or any(stage.transfer for stage in consumers):
            raise Error(
                "invalid_file",
                f"{qid}: use LocalFile or RemoteFile at a Transfer boundary",
                qualified_id=qid,
            )
        return None

    remote = file_type == REMOTE_FILE
    available = {
        target.name: target
        for target in config.targets.values()
        if bool(target.ssh) == remote
    }
    if producer is not None and not producer.transfer:
        target = producer.target
        if bool(target.ssh) != remote or requested not in {"auto", target.name}:
            raise Error(
                "invalid_file",
                f"{qid}: file target must match the producer's working directory",
                qualified_id=qid,
            )
        return target
    if requested != "auto":
        if requested not in available:
            raise Error(
                "invalid_file",
                f"{qid}: unknown or incompatible file target {requested!r}",
                qualified_id=qid,
            )
        return available[requested]

    nearby = [target for target in native_readers if bool(target.ssh) == remote]
    candidates = nearby or list(available.values())
    locations = {
        (
            tuple(sorted(target.ssh.items())),
            target.run_root if binding.location == "rundir" else target.directory,
        )
        for target in candidates
    }
    if len(locations) == 1:
        return candidates[0]
    if not remote and not nearby:
        return local_file_target(config)
    raise Error(
        "invalid_file",
        f"{qid}: choose a target to identify the file's working directory",
        qualified_id=qid,
    )


def file_location(options, default_location, qid):
    path = options.get("path", "")
    location = options.get("location", "auto")
    if location == "auto":
        location = default_location
    for keyword in DIRECTORY_VARIABLES:
        prefix = "{" + keyword + "}/"
        if path.startswith(prefix):
            location, path = keyword, path.removeprefix(prefix)
            break
    if not relative_path(path) or location not in DIRECTORY_VARIABLES:
        raise Error("invalid_file", f"{qid}: specify a relative file path and a supported location", qualified_id=qid)
    return path, location


def file_declaration(node, settings, has_readers, writers, default_location="workdir"):
    qid = node["qualified_id"]
    if (
        node.get("node_type", "void_function") != "void_function"
        or "value" in node
        or "parameter_bindings" in node
    ):
        raise Error(
            "invalid_network", f"{qid}: set file fields in configuration",
            qualified_id=qid,
        )
    options = values(settings)
    path, location = file_location(options, default_location, qid)
    flags = [options[name] for name in ("input_file", "output_file", "optional", "overwrite")]
    if any(value not in {"true", "false"} for value in flags):
        raise Error(
            "invalid_file", f"{qid}: file roles and optional must be true or false",
            qualified_id=qid,
        )
    input_file, output_file, optional, overwrite = (value == "true" for value in flags)
    label = node.get("name") or path
    if writers and not output_file:
        raise Error("invalid_file", f"{label} ({qid}): enable output_file in the File node's settings "
                    "to accept its connected producer.", qualified_id=qid)
    if output_file and len(writers) != 1:
        raise Error("invalid_file", f"{label} ({qid}): connect exactly one producer to Produced by.",
                    qualified_id=qid)
    if not input_file and not output_file:
        raise Error("invalid_file", f"{label} ({qid}): enable a file role in the File node's settings.",
                    qualified_id=qid)
    if has_readers != input_file:
        hint = ("Enable input_file in the File node's settings." if has_readers else
                "Connect Read by to a consumer or turn off input_file in the File node's settings.")
        raise Error("invalid_file", f"{label} ({qid}): {hint}", qualified_id=qid)
    if not output_file and location == "rundir":
        raise Error(
            "invalid_file", f"{qid}: a rundir file needs a producer", qualified_id=qid
        )

    collection = options["workdir_collection"]
    if collection and (not relative_path(collection) or not output_file or location != "workdir"):
        raise Error("invalid_file", f"{qid}: a workdir collection requires a relative directory and a workdir output",
                    qualified_id=qid)
    return FileBinding(qid, path, location, optional, workdir_collection=collection, overwrite=overwrite and output_file and location != "rundir"), options.get("target", "auto")


def bind_files(workflow, stages, registry, config, configuration_bindings, primitive_values, path_sources, domains, file_sources, profiles):
    from primitive_values import scalar_text

    def definition(node):
        return {**node_registry(registry, node).get(node["type"], {}), **node}

    def declared_files(stage, direction):
        paths = stage.node.get(f"file_{direction}")
        if paths:
            return {**stage.target.interface.get(direction, {}), **instance_file_declarations(direction, paths)}
        return stage.target.interface.get(direction, {})

    def publication(stage, path, qid):
        return FileBinding(qid, path, "rundir", False, stage.qid,
                           stage.target.directory, target=stage.target, producer_run_root=stage.target.run_root)

    nodes = workflow["nodes"]
    files = {key: node for key, node in nodes.items() if node["type"] in FILE_TYPES}
    parents = {key: set() for key in stages}
    readers = {key: {} for key in files}
    writers = {key: {} for key in files}
    for key, edge in workflow["edges"].items():
        source, target = str(edge["source"]), str(edge["target"])
        ports = edge.get("source_output"), edge.get("target_input")
        producer = stages.get(source)
        consumer = stages.get(target)
        out_port = argument_at(definition(nodes[source]), "outputs", ports[0])
        in_port = argument_at(definition(nodes[target]), "inputs", ports[1])
        out_id = (out_port or {}).get("port_id")
        in_id = (in_port or {}).get("port_id")
        if producer and consumer and out_port and in_port and out_port["type"] == in_port["type"] == CONTROL:
            parents[target].add(source)
        elif producer and target in files and out_port and out_port["type"] == FILE_PORT and ports[1] == 0:
            writers[target][source] = out_id
        elif source in files and consumer and ports[0] == 0 and in_port and in_port["type"] == FILE_PORT:
            declared = declared_files(consumer, "inputs").get(in_id, {})
            readers[source][target, in_id] = declared.get("path")
        elif consumer and in_id in consumer.target.interface.get("inputs", {}) and in_port["type"] != FILE_PORT:
            type_name = nodes[source]["type"]
            source_type = out_port["type"] if out_port else type_name
            if source_type != in_port["type"]:
                raise Error("invalid_edge", f"Edge {key}: scalar port types must match", qualified_id=consumer.qid)
            if in_port["type"] == "selection":
                from parameter_files import check_selection_edge
                check_selection_edge(domains.get(source, (out_port or {}).get("choices")),
                                     in_port["choices"], consumer.qid)
            source_qid = nodes[source]["qualified_id"]
            if source_qid in primitive_values and ports[0] == 0:
                consumer.scalar_arguments[in_id] = scalar_text(primitive_values[source_qid]["port_values"][out_id])
            elif type_name == SELECTION_TYPE and ports[0] == 0:
                consumer.scalar_arguments[in_id] = configuration_bindings[source]["choice"]["value"]
            elif producer and (
                (out_port or {}).get("runtime_value") or (producer.scalar_source and ports[0] == 0)
            ):
                consumer.scalar_dependencies[in_id] = (producer.qid, out_id)
                parents[target].add(source)
            else:
                raise Error("invalid_edge", f"Edge {key}: use a typed scalar output", qualified_id=consumer.qid)
        else:
            raise Error("invalid_edge", f"Edge {key}: use the declared dependency or file ports")

    destinations = set()
    for key, node in files.items():
        supplied = configuration_bindings[key]
        if key in path_sources and not readers[key] and not writers[key]:
            settings = values(supplied)
            if settings["input_file"] == settings["output_file"] == "false":
                if not settings["path"]:
                    raise Error("invalid_file", f"{node['qualified_id']}: enter a path", qualified_id=node["qualified_id"])
                continue
        producer_key = next(iter(writers[key]), None)
        producer = stages.get(producer_key)
        binding, requested = file_declaration(
            node, supplied, key in file_sources, writers[key],
            "rundir" if producer and producer.target.parameter_generator else "workdir",
        )
        if not producer and not readers[key]:
            continue
        consumers = [stages[reader_key] for reader_key in sorted({reader for reader, _ in readers[key]})]
        target = file_target(
            scope_at(profiles, binding.qid, config), node["type"], binding, requested, producer, consumers
        )
        binding.target = target
        if binding.location == "workflowdir":
            stage_targets = [producer.target] if producer and not producer.transfer else [
                stage.target for stage in consumers if not stage.transfer
            ]
            directories = {item.workflow_directory for item in ([target] if target else stage_targets)}
            if len(directories) != 1 or not next(iter(directories), ""):
                raise Error("missing_workflow_directory", f"{binding.qid}: select a target with a workflow location",
                            qualified_id=binding.qid)
            binding.workflow_directory = directories.pop()
        path, qid = binding.path, binding.qid
        if producer is not None:
            port_id = writers[key][producer_key]
            output_port = declared_files(producer, "outputs").get(port_id, {})
            declared_path = output_port.get("path")
            if declared_path is not None and declared_path != path:
                raise Error("invalid_file", f"{qid}: output port declares {declared_path}, got {path}", qualified_id=qid)
            if producer.transfer:
                producer.target = replace(target, scheduler="none")
            binding.producer_qid = producer.qid
            binding.producer_workdir = producer.target.directory
            binding.producer_run_root = producer.target.run_root
            destination = (
                tuple(sorted(producer.target.ssh.items())),
                posixpath.normpath(
                    binding.final_path("<run>", producer.target.directory)
                ),
            )
            if destination in destinations or path in producer.outputs:
                raise Error(
                    "invalid_file", f"{qid}: multiple declarations write {path}",
                    qualified_id=qid,
                )
            destinations.add(destination)
            producer.outputs[path] = binding
            if "alias" in output_port:
                alias = output_port["alias"]
                if alias in producer.file_aliases["output"]:
                    raise Error("invalid_file", f"{qid}: output {alias} already has a File", qualified_id=qid)
                producer.file_aliases["output"][alias] = path
        for (reader_key, port_id), expected_path in readers[key].items():
            reader = stages[reader_key]
            if expected_path is not None and path != expected_path:
                raise Error(
                    "invalid_file", f"{reader.qid}: expected {expected_path} on this input file port, got {path}",
                    qualified_id=reader.qid,
                )
            if path in reader.inputs and reader.inputs[path].qid != binding.qid:
                raise Error(
                    "invalid_file",
                    f"{qid}: different files use input path {path} for {reader.qid}",
                    qualified_id=qid,
                )
            if (
                not reader.transfer
                and not reader.json_reader
                and target is not None
                and reader.target.ssh != target.ssh
            ):
                raise Error(
                    "invalid_file",
                    f"{qid}: connect a Transfer to copy the file between execution hosts",
                    qualified_id=qid,
                )
            if producer is not None:
                parents[reader.key].add(producer_key)
            reader.inputs[path] = binding
            if port_id:
                reader.file_arguments[port_id] = path
                alias = declared_files(reader, "inputs").get(port_id, {}).get("alias")
                if alias is not None:
                    reader.file_aliases["input"][alias] = path
    for stage in stages.values():
        outputs = declared_files(stage, "outputs")
        for port_id, port in outputs.items():
            if port["type"] != FILE_PORT:
                continue
            if "alias" in port:
                if port["alias"] not in stage.file_aliases["output"]:
                    raise Error("missing_output", f"{stage.qid}: connect a File to output {port['alias']}",
                                qualified_id=stage.qid)
                continue
            path = port["path"]
            if not relative_path(path):
                raise Error("invalid_file", f"{stage.qid}: invalid output path {path!r}", qualified_id=stage.qid)
            if path not in stage.outputs:
                stage.outputs[path] = publication(stage, path, stage.qid)
        for port_id, port in stage.target.interface.get("inputs", {}).items():
            connected = (port_id in stage.file_arguments if port["type"] == FILE_PORT
                         else port_id in stage.scalar_arguments or port_id in stage.scalar_dependencies)
            if not connected:
                raise Error("missing_input", f"{stage.qid}: connect input {port_id}", qualified_id=stage.qid)

        for port in instance_file_declarations("inputs", stage.node.get("file_inputs", ())).values():
            alias = port["alias"]
            if alias not in stage.file_aliases["input"]:
                raise Error("missing_input", f"{stage.qid}: connect a File to input {alias}",
                            qualified_id=stage.qid)
        collections = {binding.workdir_collection for binding in stage.outputs.values()}
        if any(collections):
            if len(collections) != 1:
                raise Error("invalid_file", f"{stage.qid}: all outputs must use the same workdir collection",
                            qualified_id=stage.qid)
            root = str(PurePosixPath(stage.target.directory) / collections.pop())
            stage.target = replace(stage.target, run_directory=root)
            for binding in stage.outputs.values():
                binding.producer_run_root = root
        if stage.target.parameter_generator:
            if len(stage.outputs) > 1:
                raise Error("invalid_file", f"{stage.qid}: connect at most one output File", qualified_id=stage.qid)
            filename = next(iter(stage.outputs), stage.target.parameter_file)
            if PurePosixPath(filename).suffix not in {".json", ".prm", ".yaml", ".yml"}:
                raise Error("invalid_file", f"{stage.qid}: unsupported parameter file format for {filename}", qualified_id=stage.qid)
            stage.target = replace(stage.target, parameter_file=filename)
        if stage.json_reader and len(stage.inputs) != 1:
            raise Error("invalid_file", f"{stage.qid}: connect exactly one JSON file", qualified_id=stage.qid)
        if stage.transfer and (len(stage.inputs) != 1 or len(stage.outputs) != 1):
            raise Error(
                "invalid_file",
                f"{stage.qid}: Transfer requires one source file and one destination file",
                qualified_id=stage.qid,
            )
    return parents


def check_run_policy(choices, qid):
    if choices["run_policy"]["value"] not in {"always", "if_missing"}:
        raise Error(
            "invalid_configuration", f"{qid}: run_policy must be always or if_missing"
        )


def instance_arguments(choices, qid):
    try:
        arguments = json.loads(choices["arguments"]["value"])
    except ValueError:
        arguments = None
    if not isinstance(arguments, list) or any(
        not isinstance(value, str) or "\0" in value for value in arguments
    ):
        raise Error(
            "invalid_configuration",
            f"{qid}: arguments must be a JSON array of strings without NUL",
            qualified_id=qid,
        )
    if "{parameters_file}" in arguments:
        raise Error(
            "invalid_configuration",
            f"{qid}: connect the parameter file to an input File port and reference that input",
            qualified_id=qid,
        )
    return arguments


def script_target(target, choices, hosts, qid):
    host = hosts.get(choices["host"]["value"])
    script = choices["script"]["value"]
    if host is None:
        raise Error(
            "invalid_configuration", f"{qid}: choose a configured execution host", qualified_id=qid
        )
    if not script.endswith(".py") or any(
        not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*", part) for part in script.split("/")
    ):
        raise Error(
            "invalid_configuration",
            f"{qid}: choose a relative Python script under the configured directory",
            qualified_id=qid,
        )
    script = str(PurePosixPath(target.script_directory) / script)
    return replace(
        target, directory=host.workdir, launcher=host.launcher, scheduler=host.scheduler,
        ssh=host.ssh, workflow_directory=host.workflowdir, run_directory=host.rundir,
        parameter_directory=host.parameter_directory, slurm=host.slurm,
        visualizer_root=host.visualizer_root, visualizer_url=host.visualizer_url, host_name=host.name, script_path=script,
        argv=[script, *instance_arguments(choices, qid)],
    )


def plan(network, config, registry, discover_child, skipped=None, excluded=None, *, canonical=False, profiles=None):
    from json_values import pointer_parts, selection_options
    from parameter_files import bind_configuration, entry, validate_parameter_values
    from workflow_groups import flatten_workflow

    profiles = profiles or {}
    network = deepcopy(network)
    check("network#/$defs/network" if canonical else "network", network, "invalid_network")
    backend = network.get("backend", IDENTITY)
    if backend["id"] != IDENTITY["id"] or backend.get("plugin"):
        raise Error(
            "incompatible_backend", "The root graph requires an orchestrator registry"
        )
    if "registry_digest" in backend and backend["registry_digest"] != registry["__backend"]["registry_digest"]:
        raise Error("stale_registry", "The network was saved with a different registry")
    if "plugin" in network:
        raise Error(
            "invalid_network", "Plugin initialization belongs to a CORAL child workflow"
        )
    occupied = set()
    identify(network, "", occupied)
    authored = network
    if not canonical:
        from instance_ports import lower_native_ports
        network = deepcopy(authored)
        lower_native_ports(network, registry)
    workflow = flatten_workflow(network["workflow"], registry)
    check_root_connections(workflow, registry)
    # File roles describe the authored graph, even if every reader is
    # later skipped by run_when or excluded by partial execution.
    file_sources = {str(edge["source"]) for edge in workflow["edges"].values() if "source_output" in edge}
    for node in workflow["nodes"].values():
        profile = scope_at(profiles, node["qualified_id"], config)
        target = profile.targets.get(node["type"])
        definition = node_registry(registry, node)[node["type"]]
        if target and target.delegated and not definition.get("_unavailable") and node.get("node_type") == "network":
            child = node["value"]
            if target.python_plugins:
                if node.get("configuration", {}).keys() & {"mpi_enabled", "mpi_processes"}:
                    raise Error("invalid_configuration", f"{node['qualified_id']}: coral-python does not support MPI settings.",
                                qualified_id=node["qualified_id"])
                if "plugin" in child:
                    raise Error("invalid_network", "coral-python does not accept native plugin initialization.",
                                qualified_id=node["qualified_id"])
            if canonical or not child.get("plugin"):
                native_graph(child, definition["value"]["registry"])
    if excluded is not None:
        workflow = without_unavailable(workflow, registry, excluded)
    configuration_bindings, execution_edges, workflow_inputs, primitive_values, runtime_inputs, domains = bind_configuration(workflow, registry, canonical=canonical)
    execution_workflow = {**workflow, "edges": execution_edges}
    scalar_edges = {
        f"scalar-{key}": {"source": source, "target": key} for key, (source, _) in runtime_inputs.items()
    }
    all_parents = dependencies({**workflow, "edges": {**execution_edges, **scalar_edges}})
    inactive = set()
    for key in TopologicalSorter(all_parents).static_order():
        node = workflow["nodes"][key]
        definition = node_registry(registry, node)[node["type"]]
        profile = scope_at(profiles, node["qualified_id"], config)
        effective = configuration_bindings[key]
        if node["type"] in profile.targets:
            validate_parameter_values(definition["configuration"], effective, node["qualified_id"])
        condition = node.get("run_when")
        if condition is not None:
            if not definition.get("supports_run_when"):
                raise Error("unsupported_feature", "This node does not support run_when", qualified_id=node["qualified_id"])
            selected = entry(effective, condition["path"], node["qualified_id"])["value"]
            if selected != condition["equals"]:
                inactive.add(key)
                if skipped is not None:
                    skipped[node["qualified_id"]] = "condition_false"
        if all_parents[key] & inactive:
            inactive.add(key)
            if skipped is not None:
                skipped.setdefault(node["qualified_id"], "dependency_skipped")
    if inactive:
        workflow = {**workflow, "nodes": {key: node for key, node in workflow["nodes"].items()
                                         if key not in inactive}}
        execution_workflow = {**workflow, "edges": {
            key: edge for key, edge in execution_edges.items()
            if str(edge["source"]) not in inactive and str(edge["target"]) not in inactive
        }}
    stages = {}
    native_registries = {}
    for key, node in workflow["nodes"].items():
        qid = node["qualified_id"]
        profile = scope_at(profiles, qid, config)
        if node["type"] in FILE_TYPES or (node["type"] in VALUE_TYPES and key not in runtime_inputs):
            continue
        choices = configuration_bindings[key]
        if node["type"] in JSON_READERS or key in runtime_inputs:
            if node["type"] in JSON_READERS:
                pointer_parts(choices["pointer"]["value"], qid)
                if JSON_READERS[node["type"]] == "selection":
                    selection_options(choices["options"]["value"], qid)
            source, port = runtime_inputs.get(key, (None, None))
            stages[key] = Stage(key, qid, replace(local_file_target(profile), dependency_ports=False),
                                node, choices, (False, 1, 1, "", ""), scalar_source=source,
                                scalar_configuration=configuration_bindings.get(source) if source else None,
                                scalar_source_port=port,
                                scalar_output_port=argument_at(registry[node["type"]], "outputs", 0)["port_id"])
            continue
        if node["type"] == TRANSFER_TYPE:
            if (
                node.get("node_type", "void_function") != "void_function"
                or "value" in node
                or "parameter_bindings" in node
            ):
                raise Error(
                    "invalid_network", f"{qid}: set Transfer options in configuration"
                )
            check_run_policy(choices, qid)
            stages[key] = Stage(
                key,
                qid,
                local_file_target(profile),
                node,
                choices,
                (False, 1, 1, "", ""),
            )
            continue
        definitions = node_registry(registry, node)
        target = profile.targets.get(node["type"])
        if target is None or node["type"] not in definitions:
            raise Error("unknown_node", f"{qid}: unavailable node {node['type']!r}", qualified_id=qid)
        if node.get("node_type", target.node_type) != target.node_type:
            raise Error(
                "invalid_network", f"{qid}: expected node_type {target.node_type}"
            )
        if "parameter_bindings" in node or (not target.delegated and "value" in node):
            raise Error(
                "invalid_network",
                f"{qid}: unexpected parameter resource or value on an executable node",
            )
        if target.script_directory:
            target = script_target(target, choices, profile.hosts, qid)
        elif target.instance_argv:
            target = replace(target, argv=instance_arguments(choices, qid))
        expected_definition = definitions[node["type"]]
        has_instance_files = any(node.get(f"file_{side}") for side in ("inputs", "outputs"))
        for side in ("inputs", "outputs"):
            entries = node.get(f"file_{side}")
            if not entries:
                continue
            family = expected_definition.get("dynamic_ports", {}).get(side)
            if not family:
                raise Error("incompatible_port", f"{qid}: this node does not accept instance file {side}", qualified_id=qid)
            try:
                expected_definition = instance_file_ports(expected_definition, side, entries)
            except ValueError as exc:
                raise Error("incompatible_port", f"{qid}: {exc}", qualified_id=qid) from exc
        for field in ("arguments", "inputs", "outputs"):
            expected = expected_definition[field]
            actual = node.get(field, expected)
            if field == "arguments":
                ignored = {"file_path"}
                if not has_instance_files:
                    ignored.add("max_connections")
                expected, actual = [
                    [{key: value for key, value in arg.items() if key not in ignored} for arg in args]
                    for args in (expected, actual)
                ]
            if actual != expected:
                raise Error("invalid_network", f"{qid}: {field} disagrees with the target registry",
                            qualified_id=qid)
        settings = (False, 1, 1, "", "") if target.parameter_generator else resources(target, choices, qid)
        check_run_policy(choices, qid)
        if target.delegated:
            if node.get("node_type") != "network":
                raise Error(
                    "invalid_network", f"{qid}: a CORAL node requires node_type network"
                )
            child = node["value"]
            engine = "coral-python" if target.python_plugins else "coral"
            backend = child.get("backend", {"id": engine})
            plugins = target.python_plugins.split(",") if target.python_plugins else [target.plugin_id]
            if backend["id"] != engine or (
                (target.plugin_id or target.python_plugins) and "plugin" in backend
                and backend["plugin"] not in plugins
            ):
                raise Error(
                    "incompatible_backend",
                    f"{qid}: child requires a different CORAL plugin",
                )
            child_registry = definitions[node["type"]]["value"]["registry"]
            if child.get("plugin"):
                child_registry = discover_child(target, child["plugin"])
                native_graph(child, child_registry)
            native_registries[key] = child_registry
        stages[key] = Stage(
            key, qid, target, node, choices, settings,
            workflow_inputs=workflow_inputs.get(key, {}),
        )
    from parameter_files import parameter_handle_path

    path_sources = {
        str(edge["source"]) for edge in workflow["edges"].values()
        if parameter_handle_path(edge.get("source_handle", ""), "output") == ("path",)
    }
    parents = bind_files(
        execution_workflow, stages, registry, config, configuration_bindings, primitive_values,
        path_sources, domains, file_sources, profiles,
    )
    for key, (source, _) in runtime_inputs.items():
        if key in stages:
            parents[key].add(source)
    return authored, stages, parents, native_registries, occupied, primitive_values


def parameter_text(parameters, name):
    parameters = clean_parameters(parameters)
    if name.endswith(".json"):
        return encode(parameters)

    def lines(tree, indent):
        for key, item in tree.items():
            if any(char in key for char in "\r\n#="):
                raise Error("invalid_parameters", f"Invalid PRM entry name {key!r}")
            if isinstance(item.get("value"), str):
                value = item["value"]
                if any(char in value for char in "\r\n#"):
                    raise Error("invalid_parameters", f"Invalid PRM value for {key!r}")
                yield f"{indent}set {key} = {value}"
            else:
                yield f"{indent}subsection {key}"
                yield from lines(item, indent + "  ")
                yield f"{indent}end"

    return "\n".join(lines(parameters, "")) + "\n"
