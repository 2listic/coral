"""Resolve, check and publish the files declared by a stage."""

import hashlib
import json
import sys
from pathlib import PurePosixPath

from executable_ports import expand_arguments
from file_ports import REFERENCE
from protocol import Error, encode, read, values

SLURM_INPUT_FAILURE = ".input-failure"
RESERVED = {
    "job.sh",
    "run.log",
    "network.json",
    "status",
    ".exit-code",
    ".exit-code.tmp",
    ".stdout.json",
    SLURM_INPUT_FAILURE,
}
CHECK_FILE = """
if [ -e "$1" ] || [ -L "$1" ]; then
    if [ -f "$1" ] && [ -r "$1" ] && { [ "$2" = input ] || [ ! -L "$1" ]; }; then
        exit 0
    fi
    exit 2
fi
exit 1
"""
HASH_FILE = """
import hashlib, sys
digest = hashlib.sha256()
with open(sys.argv[1], 'rb') as stream:
    for chunk in iter(lambda: stream.read(1024 * 1024), b''):
        digest.update(chunk)
print(digest.hexdigest())
"""
# Every publisher locks the destination directories in the same order. Keep the
# previous regular files until the whole batch commits, including across mounts.
PUBLISH_FILES = """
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
"""

# Reserved exit status of the publication helper after rolling back a collision.
PUBLISH_EXISTS = 3


def present(machine, path, kind, qid):
    try:
        result = machine.call(["sh", "-c", CHECK_FILE, "sh", path, kind], required=False)
    except Error as error:
        raise Error(error.code, str(error), qualified_id=qid) from error
    if result.returncode == 0:
        return True
    if result.returncode == 1:
        return False
    raise Error(
        "invalid_file", f"{kind.capitalize()} is not a readable file: {path}",
        qualified_id=qid,
    )


def stage_directory(stage, run_id):
    return str(PurePosixPath(stage.target.run_root) / run_id / stage.qid)


def input_paths(stage, run_id):
    return {
        name: binding.input_path(run_id, stage.target.directory)
        for name, binding in stage.inputs.items()
    }


def file_digest(machine, path):
    python = "python3" if machine.ssh else sys.executable
    return machine.call([python, "-c", HASH_FILE, path]).stdout.decode().strip()


def input_digests(stage, machine, run_id, available):
    inputs = {}
    for name, path in input_paths(stage, run_id).items():
        binding = stage.inputs[name]
        inputs[name] = (
            file_digest(machine.for_file(binding), path) if binding.qid in available else None
        )
    return inputs


def program_digests(stage, machine):
    return {path: file_digest(machine, path)
            for path in (stage.target.binary, stage.target.plugin, stage.target.script_path) if path}


def static_replay_context(stage, machine, artifacts, *, argv, input_hashes=None):
    if input_hashes is None:
        available = set(check_inputs(stage, machine))
        input_hashes = {
            name: file_digest(machine.for_file(binding), binding.final_path(None, stage.target.directory))
            if binding.qid in available else None
            for name, binding in stage.inputs.items() if binding.producer_qid is None
        }
    return {
        "programs": program_digests(stage, machine),
        "execution": {
            "argv": argv, "parameters": values(stage.choices),
            "resources": list(stage.resources), "scheduler": stage.target.scheduler,
        },
        "inputs": {name: value for name, value in input_hashes.items()
                   if stage.inputs[name].producer_qid is None},
        "effective": {name: hashlib.sha256(text.encode("utf-8")).hexdigest()
                      for name, text in artifacts.items()},
    }


def stage_fingerprint(stage, machine, inputs, files, argv, previous_scalar=None, scalar_arguments=None, run_id=None, *, programs=None):
    choices = values(stage.choices)
    choices.pop("run_policy", None)
    choices.pop("exclusive", None)
    data = {
        "inputs": inputs,
        "files": files,
        "choices": choices,
        "argv": argv,
        "programs": program_digests(stage, machine) if programs is None else programs,
        "target": [stage.target.directory, stage.target.ssh, stage.target.scheduler],
        # Hashes are keyed by file path. Swapping two ports or aliases can
        # change the computation without changing any of those bytes.
        "file_arguments": stage.file_arguments,
        "file_aliases": stage.file_aliases,
        "interface": stage.target.interface,
        "scalar_arguments": stage.scalar_arguments if scalar_arguments is None else scalar_arguments,
        "outputs": {
            name: [binding.location, binding.optional, binding.producer_workdir, binding.overwrite]
            for name, binding in stage.outputs.items()
        },
    }
    if previous_scalar is not None:
        data["scalar_source"] = {
            key: previous_scalar[key] for key in ("input_value", "output_value", "port_values") if key in previous_scalar
        }
    if stage.target.run_root != stage.target.directory:
        data["run_root"] = stage.target.run_root
    if stage.target.workflow_directory:
        data["workflow_directory"] = stage.target.workflow_directory
    if stage.target.scheduler == "slurm":
        data["slurm"] = stage.resources[2:]
    def fingerprint(material):
        serialized = json.dumps(material, sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(serialized.encode()).hexdigest()

    resolved = data
    if run_id and stage.target.parameter_generator and any(REFERENCE.search(text) for text in files.values()):
        effective, _ = resolve_references(stage, files, [], run_id, scalar_arguments)
        resolved = {**data, "files": effective}
    collections = {name: [binding.resolved_output, binding.collection_digest] for name, binding in stage.inputs.items()
                   if binding.workdir_collection and binding.resolved_output}
    if collections:
        resolved = {**resolved, "input_collections": collections}
    return fingerprint(resolved)


def is_collection(stage):
    return any(binding.workdir_collection for binding in stage.outputs.values())


# A collection is a versioned working directory. Preserve native relative paths,
# including checkpoint partitions and piece files referenced by VTK indexes.
CREATE_COLLECTION = """
import os, sys
from pathlib import PurePosixPath
flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
fd = os.open(sys.argv[1], os.O_RDONLY | os.O_DIRECTORY)
try:
    parts = PurePosixPath(sys.argv[2]).parts
    for index, part in enumerate(parts):
        try:
            os.mkdir(part, dir_fd=fd)
        except FileExistsError:
            if index == len(parts) - 1:
                raise
        child = os.open(part, flags, dir_fd=fd)
        os.close(fd)
        fd = child
finally:
    os.close(fd)
"""


def make_collection_directory(stage, machine, directory):
    root = stage.target.directory
    machine.call(["mkdir", "-p", "--", root])
    python = "python3" if machine.ssh else sys.executable
    machine.call([python, "-c", CREATE_COLLECTION, root, str(PurePosixPath(directory).relative_to(root))])


COLLECTION_DIGEST = """
import hashlib, json, os, stat, sys
from pathlib import Path
root = Path(sys.argv[1])
if not root.is_dir() or root.is_symlink():
    sys.exit(1)
digest = hashlib.sha256()
for directory, dirs, names in os.walk(root):
    dirs.sort()
    for name in sorted(names + [d for d in dirs if (Path(directory) / d).is_symlink()]):
        path = Path(directory) / name
        mode = path.lstat().st_mode
        if stat.S_ISLNK(mode):
            value = ['link', os.readlink(path)]
        elif stat.S_ISREG(mode):
            part = hashlib.sha256()
            with path.open('rb') as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                    part.update(chunk)
            value = ['file', part.hexdigest()]
        else:
            raise ValueError(f'Unsupported object in output collection: {path}')
        digest.update(json.dumps([str(path.relative_to(root)), value]).encode())
print(digest.hexdigest())
"""


def collection_digest(machine, directory):
    python = "python3" if machine.ssh else sys.executable
    result = machine.call([python, "-c", COLLECTION_DIGEST, directory], required=False)
    return result.stdout.decode().strip() if result.returncode == 0 else None


def bind_collection_inputs(stage, previous):
    for name, binding in stage.inputs.items():
        if binding.workdir_collection and (record := previous(binding.producer_qid)):
            binding.resolved_output = record.get("declared_outputs", {}).get(name)
            binding.collection_digest = record.get("collection_digest")


def cached_collection(stage, machine, run, fingerprint):
    if not can_cache_outputs(stage) or not is_collection(stage):
        return None
    for path in run.parent.glob(f"run-*/{stage.qid}/state.json"):
        if path.parent.parent == run:
            continue
        record = read(path)
        if (record.get("fingerprint") != fingerprint or record["state"] != "succeeded"
                or record.get("reused") or not record.get("collection_digest")):
            continue
        directory = stage_directory(stage, path.parent.parent.name)
        if record.get("directory") == directory and collection_digest(machine, directory) == record["collection_digest"]:
            return record
    return None


def check_inputs(stage, machine, run_id=None):
    available = []
    for name, path in (
        input_paths(stage, run_id).items()
        if run_id
        else (
            (name, binding.final_path(None, stage.target.directory))
            for name, binding in stage.inputs.items()
            if binding.producer_qid is None
        )
    ):
        binding = stage.inputs[name]
        if present(machine.for_file(binding), path, "input", binding.qid):
            available.append(binding.qid)
        elif not binding.optional:
            raise Error(
                "missing_input", f"{stage.qid}: required input does not exist: {path}",
                qualified_id=binding.qid,
            )
    return available


def check_output_names(stage, materialized):
    generated = stage.target.parameter_generator and not stage.transfer
    reserved = (RESERVED | {".stdout.json"}) | {"state.json"} if generated else RESERVED | materialized.keys()
    paths = stage.outputs.keys() | materialized.keys() if generated else stage.outputs
    for path in paths:
        if path.split("/", 1)[0] in reserved:
            raise Error(
                "invalid_file",
                f"{stage.qid}: output conflicts with a workflow file: {path}",
                qualified_id=stage.outputs[path].qid if path in stage.outputs else stage.qid,
            )


def resolve_references(stage, files, argv, run_id, scalar_arguments=None):
    directory = PurePosixPath(stage_directory(stage, run_id))
    inputs = input_paths(stage, run_id)
    paths = {
        "input": inputs,
        "input_dir": {name: str(PurePosixPath(path).parent) for name, path in inputs.items()},
        "output": {name: str(directory / name) for name in stage.outputs},
    }

    for direction, aliases in stage.file_aliases.items():
        paths[direction].update({alias: paths[direction][path] for alias, path in aliases.items()})
    paths["input_dir"].update({
        alias: str(PurePosixPath(paths["input"][alias]).parent)
        for alias in stage.file_aliases["input"]
    })

    directories = {
        "workdir": stage.target.directory,
        "rundir": str(directory),
        "workflowdir": stage.target.workflow_directory,
    }

    def expand(value):
        def replace(match):
            direction, name, variable = match.groups()
            if variable:
                if not directories[variable]:
                    raise Error("missing_workflow_directory",
                                f"{stage.qid}: {{workflowdir}} requires a workflow location",
                                qualified_id=stage.qid)
                return directories[variable]
            if name not in paths[direction]:
                raise Error(
                    "unbound_file", f"{stage.qid}: {match[0]} needs a connected file"
                )
            return paths[direction][name]

        return REFERENCE.sub(replace, value)

    def expand_json(value):
        if isinstance(value, dict):
            return {key: expand_json(item) for key, item in value.items()}
        if isinstance(value, list):
            return [expand_json(item) for item in value]
        return expand(value) if isinstance(value, str) else value

    resolved = {}
    for name, contents in files.items():
        if not REFERENCE.search(contents):
            resolved[name] = contents
        elif name.endswith(".json"):
            resolved[name] = encode(expand_json(json.loads(contents)))
        elif stage.target.parameter_generator and name.endswith((".yaml", ".yml")):
            from parameter_materialization import yaml_codec
            yaml = yaml_codec()
            resolved[name] = yaml.safe_dump(expand_json(yaml.safe_load(contents)), allow_unicode=True, sort_keys=False)
        else:
            resolved[name] = expand(contents)
    arguments = [expand(value) for value in argv]
    arguments = expand_arguments(
        arguments, stage.target.interface, stage.choices,
        lambda name: inputs[stage.file_arguments[name]],
        lambda name: paths["output"][stage.target.interface["outputs"][name]["path"]],
        lambda name: (stage.scalar_arguments if scalar_arguments is None else scalar_arguments).get(
            name, "{inputs." + name + "}"
        ),
        stage.qid,
    )
    return resolved, arguments


def can_cache_outputs(stage):
    return (
        stage.choices.get("run_policy", {}).get("value") == "if_missing"
        and not any("from" in port for port in stage.target.interface.get("outputs", {}).values())
        and any(not binding.optional for binding in stage.outputs.values())
        and all(binding.location != "rundir" for binding in stage.outputs.values())
    )


def cached_outputs(stage, machine, run, fingerprint):
    if not can_cache_outputs(stage):
        return None
    required = [binding for binding in stage.outputs.values() if not binding.optional]
    paths = None
    for path in run.parent.glob(f"run-*/{stage.qid}/state.json"):
        if path.parent.parent == run:
            continue
        record = read(path)
        if record["state"] != "succeeded" or record.get("fingerprint") != fingerprint:
            continue
        if paths is None:
            paths = {
                name: binding.final_path(run.name, stage.target.directory)
                for name, binding in stage.outputs.items()
                if binding.location != "rundir"
            }
            paths = {
                name: destination
                for name, destination in paths.items()
                if present(machine, destination, "output", stage.outputs[name].qid)
            }
            if any(binding.path not in paths for binding in required):
                return None
            hashes = {
                name: file_digest(machine, destination)
                for name, destination in paths.items()
            }
        if (
            record.get("declared_outputs") == paths
            and record.get("output_hashes") == hashes
        ):
            return paths, hashes
    return None


def publish_outputs(stage, machine, run_id):
    result = {}
    hashes = {}
    pending = []
    directory = PurePosixPath(stage_directory(stage, run_id))
    for name, binding in stage.outputs.items():
        source = str(directory / name)
        if not present(machine, source, "output", binding.qid):
            if binding.optional:
                continue
            raise Error(
                "missing_output",
                f"{stage.qid}: required output was not created: {source}",
                qualified_id=binding.qid,
            )
        destination = binding.final_path(run_id, stage.target.directory)
        if binding.location != "rundir" and not binding.workdir_collection:
            pending.append((source, destination, binding.workflow_directory or stage.target.directory, binding.overwrite))
        result[name] = destination
        hashes[name] = file_digest(machine, source)
    if pending:
        python = "python3" if machine.ssh else sys.executable
        try:
            published = machine.call(
                [python, "-c", PUBLISH_FILES, str(PUBLISH_EXISTS)],
                data=encode(pending).encode(), required=False,
            )
        except Error as error:
            raise Error("output_publish_failed", f"{stage.qid}: {error}") from error
        details = (published.stderr or published.stdout).decode(errors="replace").strip()
        if published.returncode == PUBLISH_EXISTS:
            names = {destination: name for name, destination in result.items()}
            raise Error(
                "output_publish_failed",
                f"{stage.qid}: {names.get(details, details)} already exists at {details}. "
                "Choose another File path, select rundir for a per-run file, or enable overwrite. "
                "Set the stage run_policy to if_missing to reuse a verified matching result.",
            )
        if published.returncode:
            raise Error("output_publish_failed", f"{stage.qid}: {details[-3000:]}")
    return result, hashes
