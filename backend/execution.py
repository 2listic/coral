"""Run configured programs locally, over SSH, or through Slurm."""

import json
import os
import re
import shlex
import shutil
import sys
import signal
import subprocess
import time
from threading import Lock
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from copy import deepcopy
from dataclasses import dataclass, replace
from pathlib import Path, PurePosixPath

from directory_permissions import POLICY_ENV, guarded, preflight
from file_artifacts import (
    CHECK_FILE,
    SLURM_INPUT_FAILURE,
    cached_outputs,
    cached_collection,
    collection_digest,
    bind_collection_inputs,
    is_collection,
    make_collection_directory,
    file_digest,
    check_inputs,
    check_output_names,
    input_digests,
    input_paths,
    publish_outputs,
    resolve_references,
    stage_directory,
    stage_fingerprint,
    static_replay_context,
)
from json_values import read_json_value, selection_options
from parameter_files import LITERAL_KINDS, stage_parameter_files
from primitive_values import evaluate_expression, primitive_scalar, scalar_text
from parameter_materialization import render_parameters, template_for, validate_resolved_parameter_schema
from protocol import (
    DEFAULT_PARALLEL_STAGES,
    Error,
    JSON_READERS,
    check,
    diagnostic,
    encode,
    native_graph,
    read,
    write,
)
from run_bash import record_stage
from scheduling import admission_lock, scheduling_request

POLL_INTERVAL = 0.5
MARKER = re.compile(r"[A-Za-z0-9_-]+\.(running|succeeded|failed|cancelled)")
# The owner holds stdin open while its process group may continue running.
# This works locally and across SSH so worker death cannot orphan a solver.
PROCESS_SUPERVISOR = """
import os, select, signal, subprocess, sys
with open('run.log', 'wb') as log:
    process = subprocess.Popen(sys.argv[1:], stdin=subprocess.DEVNULL,
                              stdout=log, stderr=subprocess.STDOUT,
                              start_new_session=True)
    while process.poll() is None:
        if select.select([sys.stdin], [], [], 0.2)[0] and not os.read(0, 1):
            try:
                os.killpg(process.pid, signal.SIGTERM)
                process.wait(timeout=4)
            except ProcessLookupError:
                pass
            except subprocess.TimeoutExpired:
                os.killpg(process.pid, signal.SIGKILL)
            break
    sys.exit(process.wait())
"""


TRANSFER_SUPERVISOR = """
import os, select, signal, subprocess, sys
owner = int(sys.argv[1])
process = subprocess.Popen(sys.argv[2:], start_new_session=True)
while process.poll() is None:
    if select.select([owner], [], [], 0.2)[0] and not os.read(owner, 1):
        try:
            os.killpg(process.pid, signal.SIGTERM)
            process.wait(timeout=4)
        except ProcessLookupError:
            pass
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
        break
sys.exit(process.wait())
"""


def ssh_options(connection):
    options = [
        "-o",
        "ControlPath=none",
        "-o",
        "ClearAllForwardings=yes",
        "-o",
        "BatchMode=yes",
        "-o",
        "StrictHostKeyChecking=yes",
        "-o",
        "ConnectTimeout=10",
        "-o",
        "ServerAliveInterval=5",
        "-o",
        "ServerAliveCountMax=2",
    ]
    if connection.get("known_hosts_file"):
        known_hosts = json.dumps(connection["known_hosts_file"], ensure_ascii=False)
        options.extend(["-o", f"UserKnownHostsFile={known_hosts}"])
    if connection.get("identity_file"):
        options.extend(["-o", "IdentitiesOnly=yes", "-i", connection["identity_file"]])
    return options


class Machine:
    def __init__(self, target, *, deadline=None):
        self.target = target
        self.deadline = deadline
        self.ssh = []
        if target.ssh:
            connection = target.ssh
            self.ssh = [
                "ssh",
                "-T",
                *ssh_options(connection),
                "-p",
                connection.get("port", "22"),
            ]
            if connection.get("user"):
                self.ssh.extend(["-l", connection["user"]])
            self.ssh.extend(["--", connection["host"]])

    def for_file(self, binding):
        return Machine(binding.target, deadline=self.deadline) if binding.target is not None else self

    def invocation(self, argv, cwd=None):
        if not self.ssh:
            return argv, cwd
        command = shlex.join(argv)
        if cwd is not None:
            command = f"cd {shlex.quote(str(cwd))} && exec {command}"
        return [*self.ssh, command], None

    def call(self, argv, cwd=None, data=None, required=True, *, checks=()):
        # Scheduler control uses the installation's credentials. The compute
        # payload itself enters the guard on the allocated node.
        if POLICY_ENV in os.environ and (not argv or argv[0] not in {
            "sbatch", "scontrol", "squeue", "sacct", "scancel",
        }):
            if argv[:2] in (["python3", "-c"], [sys.executable, "-c"]):
                argv = [argv[0], "-I", "-S", *argv[1:]]
            argv = guarded(self.target, argv, checks)
        command, local_cwd = self.invocation(argv, cwd)
        timeout = min(45, self.deadline - time.monotonic()) if self.deadline is not None else 45
        if timeout <= 0:
            raise Error("discovery_timeout", f"{self.target.name}: discovery deadline exceeded")
        try:
            result = subprocess.run(
                command,
                cwd=local_cwd,
                input=data if data is not None else b"",
                capture_output=True,
                check=False,
                timeout=timeout,
            )
        except subprocess.TimeoutExpired as error:
            code = "discovery_timeout" if self.deadline is not None else "target_unavailable"
            raise Error(code, f"{self.target.name}: {argv[0]} timed out") from error
        except OSError as error:
            raise Error("target_unavailable", f"{self.target.name}: {error}") from error
        if result.returncode and (required or self.ssh and result.returncode == 255):
            details = (result.stderr or result.stdout).decode(errors="replace").strip()
            raise Error(
                "target_error",
                f"{self.target.name}: {argv[0]} exited {result.returncode}: {details[-3000:]}",
            )
        return result

    def put(self, directory, name, contents):
        if self.ssh or POLICY_ENV in os.environ:
            self.call(
                ["sh", "-c", 'cat > "$1"', "sh", name], directory, contents.encode()
            )
        else:
            (Path(directory) / name).write_text(contents, encoding="utf-8")

    def get(self, directory, name, required=True):
        if self.ssh or POLICY_ENV in os.environ:
            result = self.call(["cat", "--", name], directory, required=required)
            return result.stdout if result.returncode == 0 else None
        path = Path(directory) / name
        return path.read_bytes() if (required or path.is_file()) else None

    def files(self, directory, subdir="."):
        if self.ssh or POLICY_ENV in os.environ:
            result = self.call(
                ["find", subdir, "-type", "f", "-print0"], directory, required=False
            )
            return [os.fsdecode(item) for item in result.stdout.split(b"\0") if item]
        root = Path(directory)
        return [
            str(path.relative_to(root))
            for path in (root / subdir).rglob("*")
            if path.is_file()
        ]


def resolve_python_command(target, machine):
    """Resolve on the execution host, including the target PATH, before hashing and running."""
    if not target.python_plugins or PurePosixPath(target.binary).is_absolute():
        return target
    command = ["/bin/sh", "-c", 'command -v "$1"', "sh", target.binary]
    found = machine.call(launch_environment(target, command), required=False)
    path = found.stdout.decode().rstrip("\n")
    if found.returncode or not PurePosixPath(path).is_absolute():
        raise Error("target_unavailable", f"coral-python executable not found on PATH: {target.binary}")
    return replace(target, binary=path)


def discover(target, initialization=None, *, deadline=None):
    machine = Machine(target, deadline=deadline)
    if deadline is not None and time.monotonic() >= deadline:
        raise Error("discovery_timeout", f"{target.name}: discovery deadline exceeded")
    preflight(machine, target)
    if target.parameter_generator:
        return template_for(target, machine)[0]
    target = resolve_python_command(target, machine)
    if machine.call(["test", "-x", target.binary], required=False).returncode:
        raise Error("target_unavailable", f"Executable is missing or not executable: {target.binary}")
    if not target.delegated:
        return {}
    if target.plugin and machine.call(["test", "-r", target.plugin], required=False).returncode:
        raise Error("target_unavailable", f"Plugin is missing or unreadable: {target.plugin}")
    machine.call(["mkdir", "-p", target.directory])
    directory = (
        machine.call(["mktemp", "-d", f"{target.directory}/.register-XXXXXXXX"])
        .stdout.decode()
        .strip()
    )
    try:
        command = [target.binary, "-p", target.python_plugins or target.plugin, "register"]
        if initialization is not None and not target.python_plugins:
            machine.put(
                directory, "initialization.json", encode({"plugin": initialization})
            )
            command.append("initialization.json")
        machine.call(launch_environment(target, command), directory)
        result = json.loads(machine.get(directory, "node_types.json"))
        check("native-registry", result, "invalid_registry")
        for key, definition in result.items():
            if key.startswith("__"):
                continue
            if definition["type"] != key:
                raise Error("invalid_registry", f"Native ID disagrees with key {key!r}")
            for direction in ("inputs", "outputs"):
                expected = {i for i, argument in enumerate(definition["arguments"])
                            if argument["connection_type"] in {direction[:-1], "pass_through"}}
                if set(definition[direction]) != expected:
                    raise Error("invalid_registry", f"{key}: inconsistent {direction}")
        if target.python_plugins:
            result["__backend"] = {
                "id": "coral-python", "type_matching": "coral-python",
                "plugins": [{"id": name} for name in target.python_plugins.split(",")],
            }
        elif target.plugin_id:
            result["__backend"] = {"id": "coral", "plugin": target.plugin_id}
        return result
    finally:
        try:
            # Give an expired registration a small independent cleanup budget.
            cleanup = Machine(target, deadline=time.monotonic() + 2) if deadline is not None else machine
            cleanup.call(["rm", "-rf", "--", directory], required=False)
        except Error:
            pass


def launch_environment(target, command, **overrides):
    environment = {**target.environment, **overrides}
    if not environment:
        return command
    return [
        "env", *(f"{name}={value}" for name, value in sorted(environment.items())),
        *command,
    ]


def stage_argv(stage, directory):
    if stage.transfer or stage.target.parameter_generator or stage.json_reader or stage.scalar_source:
        return []
    target = stage.target
    mpi, ranks, *_ = stage.resources
    if target.delegated:
        argv = [
            target.binary,
            "-p",
            target.python_plugins or target.plugin,
            "run",
            "network.json",
            "--touch-dir",
            "status",
        ]
    else:
        argv = [target.binary]
        argv.extend(directory if arg == "{run_directory}" else arg for arg in target.argv or ())
    if target.mpi_mode == "application":
        return launch_environment(
            target,
            argv,
            DEALIIX_MPI_LAUNCHER=target.launcher,
            DEALIIX_MPI_PROCESSES=str(ranks if mpi else 1),
            DEALIIX_MPI_ENABLED="true" if mpi else "false",
        )
    if mpi:
        rank_flag = (
            "--ntasks" if PurePosixPath(target.launcher).name == "srun" else "-np"
        )
        argv = [target.launcher, rank_flag, str(ranks), *argv]
    return launch_environment(target, argv)


def materialize(stage, registry, occupied):
    machine = Machine(stage.target)
    commands = []
    if stage.transfer:
        source = next(iter(stage.inputs.values()))
        if (POLICY_ENV not in os.environ and bool(source.target.ssh) != bool(stage.target.ssh)
                and not shutil.which("scp")):
            raise Error("target_unavailable", f"{stage.qid}: scp is not available")
        for target in (stage.target, source.target):
            if target.ssh:
                Machine(target).call(["sh", "-c", "command -v python3"])
        return {}
    if stage.json_reader or stage.scalar_source:
        return {}
    if stage.target.parameter_generator:
        filename = stage.target.parameter_file
        sources = {}
        for port, argument in (("template", "source"), ("schema", "schema_source")):
            if port in stage.file_arguments:
                binding = stage.inputs[stage.file_arguments[port]]
                if binding.producer_qid:
                    return {}  # Its bytes become available after the producer finishes.
                sources[argument] = binding.final_path(None, stage.target.directory)
        return {filename: render_parameters(stage, machine, **sources)}
    if stage.target.script_path:
        target = stage.target
        machine.call(["test", "-x", target.binary])
        if machine.call(["test", "-f", target.script_path], required=False).returncode:
            raise Error(
                "target_error",
                f"{stage.qid}: expected a regular Python script at {target.script_path!r} "
                f"on execution host {target.host_name!r}",
                qualified_id=stage.qid,
            )
        root = machine.call(["realpath", target.script_directory]).stdout.decode().rstrip("\n")
        script = machine.call(["realpath", target.script_path]).stdout.decode().rstrip("\n")
        if not PurePosixPath(script).is_relative_to(root):
            raise Error("invalid_configuration", f"{stage.qid}: the script is outside its configured directory", qualified_id=stage.qid)
    if stage.resources[0]:
        command = ["sh", "-c", 'command -v "$1"', "sh", stage.target.launcher]
        result = machine.call(launch_environment(stage.target, command), required=False)
        if result.returncode:
            raise Error(
                "mpi_unavailable",
                f"{stage.qid}: MPI launcher {stage.target.launcher!r} is unavailable on the execution host",
                qualified_id=stage.qid,
            )
    if stage.target.environment or stage.target.mpi_mode == "application":
        commands.append("env")
    if stage.target.scheduler == "slurm":
        commands.extend(["sbatch", "squeue", "scancel", "scontrol"])
    if stage.target.ssh:
        commands.append("python3")
    for command in commands:
        machine.call(launch_environment(stage.target, ["sh", "-c", 'command -v "$1"', "sh", command]))
    if stage.target.delegated:
        stage.target = resolve_python_command(stage.target, machine)
        child = deepcopy(stage.node["value"])
        if stage.target.plugin:
            plugin = child.setdefault("plugin", {})
            mpi = plugin.setdefault("MPI", {})
            mpi["enabled"] = stage.resources[0] and stage.target.mpi_mode == "backend"
            if mpi["enabled"]:
                mpi.setdefault("max_num_threads", 1)
        artifacts = {}

        def load(source):
            if "{rundir}" in source:
                raise Error("invalid_parameters", f"{stage.qid}: select a parameter source available before execution")
            _, paths = resolve_references(stage, {}, [source], "run-preview")
            return machine.get(stage.target.directory, paths[0]).decode("utf-8")

        stage_parameter_files(child, load, registry, artifacts, occupied, stage.workflow_inputs)
        check("network-execution", child, "invalid_network")
        native_graph(child, registry)
        artifacts["network.json"] = encode(child)
        return artifacts
    return {}


def mark(directory, qid, state):
    for path in directory:
        (path / f"{qid}.{state}").touch(exist_ok=True)


def mirror(machine, directory, touch):
    if touch:
        for name in machine.files(directory, "status"):
            filename = PurePosixPath(name).name
            if MARKER.fullmatch(filename):
                for path in touch:
                    (path / filename).touch(exist_ok=True)


def stopped(run):
    return (run / "cancel").is_file()


def run_direct(machine, argv, directory, run, tick):
    remote = machine is not None and bool(machine.ssh)
    supervisor = ["python3" if remote else sys.executable, "-c", PROCESS_SUPERVISOR, *argv]
    if machine is not None and POLICY_ENV in os.environ:
        supervisor = guarded(machine.target, [supervisor[0], "-I", "-S", *supervisor[1:]])
    invocation, local_cwd = machine.invocation(supervisor, directory) if remote else (supervisor, directory)
    with (run / "transport.log").open("wb") as log:
        process = subprocess.Popen(
            invocation,
            cwd=local_cwd,
            stdout=log,
            stderr=subprocess.STDOUT,
            stdin=subprocess.PIPE,
            start_new_session=True,
        )
        try:
            while process.poll() is None and not stopped(run.parent):
                tick()
                time.sleep(POLL_INTERVAL)
        finally:
            if process.poll() is None:
                try:
                    process.stdin.close()
                    process.wait(timeout=8)
                except ProcessLookupError:
                    pass
                except subprocess.TimeoutExpired:
                    os.killpg(process.pid, signal.SIGKILL)
            if not process.stdin.closed:
                process.stdin.close()
        return process.wait()


def scp_command(connection, path, local, *, download):
    host = connection["host"]
    if ":" in host:
        host = "[" + host + "]"
    user = connection.get("user")
    if download:
        # SFTP expands source globs even when arguments bypass a local shell.
        special = "*?[]" + chr(92)
        path = "".join(chr(92) + char if char in special else char for char in path)
    remote = (f"{user}@" if user else "") + f"{host}:{path}"
    endpoints = [remote, local] if download else [local, remote]
    return [
        "scp",
        "-s",
        *ssh_options(connection),
        "-P",
        connection.get("port", "22"),
        "--",
        *endpoints,
    ]


def transfer_commands(source_path, source, destination_path, destination):
    if POLICY_ENV in os.environ:
        # Keep each file open inside its own host's filesystem guard.
        reader, _ = source.invocation(guarded(source.target, ["cat", "--", source_path]))
        writer, _ = destination.invocation(guarded(
            destination.target, ["sh", "-c", 'cat > "$1"', "sh", destination_path]
        ))
        return [reader, writer]
    if source.ssh and destination.ssh:
        if source.target.ssh == destination.target.ssh:
            command, _ = destination.invocation(
                ["cp", "--", source_path, destination_path]
            )
            return [command]
        reader, _ = source.invocation(["cat", "--", source_path])
        writer, _ = destination.invocation(
            ["sh", "-c", 'cat > "$1"', "sh", destination_path]
        )
        return [reader, writer]
    if source.ssh:
        return [
            scp_command(source.target.ssh, source_path, destination_path, download=True)
        ]
    if destination.ssh:
        return [
            scp_command(
                destination.target.ssh, destination_path, source_path, download=False
            )
        ]
    return [["cp", "--", source_path, destination_path]]


def stream_copy(commands, stage_run):
    # The kernel pipe bounds memory and the upload applies backpressure to the download.
    # Both processes have a separate liveness pipe in case their owner dies.
    reader_command, writer_command = commands
    with (stage_run / "run.log").open("wb") as log:
        lease, owner = os.pipe()
        processes = []

        def start(command, stdin, stdout):
            process = subprocess.Popen(
                [sys.executable, "-c", TRANSFER_SUPERVISOR, str(lease), *command],
                stdin=stdin, stdout=stdout, stderr=log, pass_fds=(lease,),
            )
            processes.append(process)
            return process

        try:
            reader = start(reader_command, subprocess.DEVNULL, subprocess.PIPE)
            try:
                start(writer_command, reader.stdout, log)
            finally:
                # The writer owns the read end so an early exit also stops the reader.
                reader.stdout.close()
            while not stopped(stage_run.parent):
                reader_status, writer_status = (process.poll() for process in processes)
                failure = writer_status or reader_status
                if failure:
                    return failure
                if reader_status == writer_status == 0:
                    return 0
                time.sleep(POLL_INTERVAL)
            return 1
        finally:
            os.close(owner)
            os.close(lease)
            for process in processes:
                try:
                    process.wait(timeout=8)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


def run_transfer(stage, stage_run, run_id, available, record, machine):
    source = next(iter(stage.inputs.values()))
    destination = next(iter(stage.outputs.values()))
    source_path = source.input_path(run_id, stage.target.directory)
    destination_path = str(
        PurePosixPath(stage_directory(stage, run_id)) / destination.path
    )
    record.update(source_file=source_path, destination_file=destination_path)
    if source.qid not in available:
        record_stage(stage_run.parent, stage, machine, record["directory"], "transfer", commands=[])
        return 0  # Only an optional input can be absent here. Output validation still applies.
    commands = transfer_commands(
        source_path, Machine(source.target), destination_path, Machine(stage.target)
    )
    record["commands"] = commands
    write(stage_run / "state.json", record)
    if stopped(stage_run.parent):
        return 1
    record_stage(stage_run.parent, stage, machine, record["directory"], "transfer", commands=commands)
    if len(commands) == 2:
        return stream_copy(commands, stage_run)
    return run_direct(None, commands[0], stage_run, stage_run, lambda: None)


def submit_slurm(stage, machine, directory, argv, dependency_ids, inputs, *, job_name=None, on_submit=None):
    mpi, ranks, nodes, partition, limit = stage.resources
    # Inputs may disappear while a job waits in the Slurm queue.
    checks = []
    for name, path in inputs.items():
        binding = stage.inputs[name]
        check_input = shlex.join(["sh", "-c", CHECK_FILE, "sh", path, "input"])
        checks.append(
            f"{check_input} || {{ rc=$?; "
            + ('[ "$rc" = 1 ] || ' if binding.optional else "")
            + f"{{ printf '%s %s\\n' {shlex.quote(binding.qid)} \"$rc\" > {SLURM_INPUT_FAILURE}; "
            + f"printf '%s\\n' {shlex.quote('Unavailable input: ' + path)} >&2; exit 1; }}; }}"
        )
    preflight = "\n".join(checks)
    script = (
        f"#!/bin/sh\n(\n{preflight}\n{shlex.join(argv)}\n)\nstatus=$?\n"
        'printf "%s\\n" "$status" > .exit-code.tmp\n'
        'mv .exit-code.tmp .exit-code\nexit "$status"\n'
    )
    if POLICY_ENV in os.environ:
        # Cover the batch input checks, redirections and status files too.
        payload = guarded(stage.target, ["/bin/sh", "-c", script])
        script = "#!/bin/sh\nexec " + shlex.join(payload) + "\n"
    else:
        machine.put(directory, "job.sh", script)
    command = [
        "sbatch",
        "--parsable",
        f"--job-name={job_name or 'dealiix-' + stage.key}",
        f"--nodes={nodes}",
        f"--ntasks={ranks if mpi else 1}",
        f"--time={limit}",
        "--output=run.log",
        "--error=run.log",
    ]
    if job_name is not None:
        # Keep the job held until the worker has durably recorded its returned id.
        command.append("--hold")
    if partition:
        command.append(f"--partition={partition}")
    if dependency_ids:
        command.extend(
            [
                "--kill-on-invalid-dep=yes",
                "--dependency=afterok:" + ":".join(dependency_ids),
            ]
        )
    if on_submit:
        on_submit(command, script)
    if POLICY_ENV in os.environ:
        # Never submit a script that a different stage could have replaced.
        response = machine.call(command, directory, data=script.encode()).stdout.decode().strip()
    else:
        response = machine.call([*command, "job.sh"], directory).stdout.decode().strip()
    job_id = response.split(";", 1)[0]
    if not re.fullmatch(r"[0-9]+", job_id):
        raise Error("slurm_error", f"Unexpected sbatch response {response!r}")
    return job_id


def slurm_input_failure(stage, machine, directory, inputs):
    failure = machine.get(directory, SLURM_INPUT_FAILURE, required=False)
    if not failure:
        return None
    fields = failure.decode(errors="replace").split()
    if len(fields) != 2 or fields[1] not in {"1", "2"}:
        return None
    qid, code = fields
    for name, binding in stage.inputs.items():
        if binding.qid == qid:
            return {
                "code": "missing_input" if code == "1" else "invalid_file",
                "message": f"{stage.qid}: unavailable input: {inputs[name]}",
                "qualified_id": qid,
            }
    return None


@dataclass
class SlurmHold:
    confirmed: bool = False
    owned: bool = False


def sync_slurm_hold(machine, job_id, job_state, reason, priority, pause, hold):
    held = priority == "0" or reason in {"JobHeldUser", "JobHeldAdmin"}
    hold.confirmed = job_state == "PENDING" and held
    if pause:
        action = "hold" if job_state == "PENDING" and not held else None
    else:
        action = "release" if hold.owned else None
    if action is None:
        return
    try:
        result = machine.call(["scontrol", action, job_id], required=False)
    except Error:
        # Keep the job ID and retry on the next observation.
        return
    if action == "hold" and result.returncode == 0:
        hold.owned = True
    if action == "release" and (result.returncode == 0 or not held):
        hold.owned = False
        hold.confirmed = False


class SlurmQueue:
    """Share one queue observation per poll interval between stages on this host."""
    def __init__(self):
        self.lock = Lock()
        self.jobs = set()
        self.queue = {}
        self.observed = set()
        self.refresh_at = 0

    def observe(self, machine, job_id):
        with self.lock:
            self.jobs.add(job_id)
            if time.monotonic() >= self.refresh_at:
                result = machine.call(
                    ["squeue", "-h", "-j", ",".join(sorted(self.jobs)), "-o", "%i|%T|%r|%Q"],
                    required=False,
                )
                self.queue = {}
                if result.returncode == 0:
                    for line in result.stdout.decode().splitlines():
                        fields = line.strip().split("|", 3)
                        if len(fields) == 4:
                            self.queue[fields[0]] = fields[1:]
                self.refresh_at = time.monotonic() + 0.9
                self.observed = self.jobs.copy()
            if job_id not in self.observed:
                return False  # Newly submitted after this shared snapshot.
            return self.queue.get(job_id)

    def forget(self, job_id):
        with self.lock:
            self.jobs.discard(job_id)


def cancel_slurm_admission(machine, job_name):
    """Cancel only jobs belonging to this journaled admission, including a lost reply."""
    if not re.fullmatch(r"dealiix-[0-9a-f]{32}", job_name):
        raise Error("slurm_error", "Invalid recorded Slurm job name")
    try:
        machine.call(["scancel", "--job-name", job_name])
    except Error as error:
        # Older Slurm clients use --name or --jobname for the same filter.
        if error.code != "target_error" or not re.search(
            r"(?:unrecognized|unknown|invalid) option[^\n]*job-name", str(error), re.IGNORECASE
        ):
            raise
        machine.call(["scancel", "--name", job_name])


def wait_slurm(machine, directory, job_id, run, tick, update, hold, queue):
    failures = 0
    while not stopped(run.parent):
        tick()
        queued = queue.observe(machine, job_id)
        if queued is False:
            time.sleep(1)
            continue
        if queued:
            failures = 0
            state, reason, priority = queued
            update("queued" if state in {"PENDING", "CONFIGURING"} else "running")
            request = scheduling_request(run.parent)
            sync_slurm_hold(
                machine, job_id, state, reason, priority,
                bool(request and request["pause"]), hold,
            )
        else:
            hold.confirmed = False
            status = machine.get(directory, ".exit-code", required=False)
            if status is not None:
                return int(status)
            result = machine.call(
                [
                    "sacct",
                    "-n",
                    "-P",
                    "-X",
                    "-j",
                    job_id,
                    "-o",
                    "JobIDRaw,State,ExitCode",
                ],
                required=False,
            )
            for line in result.stdout.decode().splitlines():
                fields = line.split("|")
                if len(fields) < 3 or not fields[1]:
                    continue
                found_id, state, exit_code = fields[:3]
                if found_id != job_id:
                    continue
                state = state.split()[0].rstrip("+")
                if state == "COMPLETED":
                    return 0
                if state == "CANCELLED":
                    return None
                if state in {
                    "FAILED",
                    "TIMEOUT",
                    "NODE_FAIL",
                    "OUT_OF_MEMORY",
                    "BOOT_FAIL",
                    "DEADLINE",
                    "PREEMPTED",
                    "REVOKED",
                    "SPECIAL_EXIT",
                }:
                    return int(exit_code.split(":")[0]) or 1
            failures += 1
            if failures >= 30:
                raise Error(
                    "slurm_error", f"Unable to determine state of Slurm job {job_id}"
                )
        time.sleep(1)
    machine.call(["scancel", job_id])
    return None


def execute_stage(stage, artifacts, run, touch, tickets, predecessors, expected, hold, queue):
    target = stage.target
    machine = Machine(target)
    stage_run = run / stage.qid
    stage_run.mkdir(exist_ok=True)
    directory = stage_directory(stage, run.name)
    record = {
        "qualified_id": stage.qid,
        "state": "running",
        "target": target.name,
        "directory": directory,
        "remote": bool(target.ssh),
    }
    write(stage_run / "state.json", record)
    mark(touch, stage.qid, "running")
    code = None
    job_id = None
    cancelled = False
    try:
        bind_collection_inputs(stage, lambda qid: read(run / qid / "state.json"))
        available = check_inputs(stage, machine, run.name)
        for qid in available:
            mark(touch, qid, "succeeded")
        input_hashes = input_digests(stage, machine, run.name, available)
        fingerprint_argv = stage_argv(stage, "{run_directory}")
        replay_context = static_replay_context(stage, machine, artifacts, argv=fingerprint_argv,
                                               input_hashes=input_hashes)
        if expected is not None and replay_context != expected:
            raise Error("replay_input_changed", f"{stage.qid}: the recorded context changed after admission")
        previous_scalar = read(run / stage.scalar_source / "state.json") if stage.scalar_source else None
        scalar_arguments = dict(stage.scalar_arguments)
        for port, (source, source_port) in stage.scalar_dependencies.items():
            state = read(run / source / "state.json")
            value = state["port_values"][source_port]
            scalar_arguments[port] = scalar_text(value)

        schema_source = None
        if target.parameter_generator:
            paths = input_paths(stage, run.name)
            sources = {argument: paths[stage.file_arguments[port]]
                       for port, argument in (("template", "source"), ("schema", "schema_source"))
                       if port in stage.file_arguments}
            if sources:
                artifacts = {target.parameter_file: render_parameters(stage, machine, **sources)}
                schema_source = sources.get("schema_source")
        check_output_names(stage, artifacts)
        fingerprint = stage_fingerprint(
            stage, machine, input_hashes, artifacts, fingerprint_argv,
            previous_scalar, scalar_arguments, run_id=run.name, programs=replay_context["programs"],
        )
        record.update(fingerprint=fingerprint, replay_context=replay_context, input_hashes=input_hashes)
        unresolved = artifacts
        artifacts, argv = resolve_references(
            stage, artifacts, stage_argv(stage, directory), run.name, scalar_arguments
        )
        if schema_source and artifacts != unresolved:
            validate_resolved_parameter_schema(stage, machine, schema_source, artifacts[target.parameter_file])
        record["argv"] = argv
        scalar_outputs = {name: port for name, port in target.interface.get("outputs", {}).items() if "from" in port}
        if any("stdout_json" in port["from"] for port in scalar_outputs.values()):
            argv = ["sh", "-c", 'exec "$@" > .stdout.json', "sh", *argv]

        if is_collection(stage):
            previous = cached_collection(stage, machine, run, fingerprint)
            if previous:
                for key in ("directory", "declared_outputs", "output_hashes", "collection_digest"):
                    record[key] = previous[key]
                record.update(reused=True)
                record_stage(run, stage, machine, record["directory"], "cached")
                code = 0
                return "succeeded"
            make_collection_directory(stage, machine, directory)
        else:
            machine.call(["mkdir", "-p", "--", target.directory, str(PurePosixPath(directory).parent)])
            machine.call(["mkdir", "--", directory])
        cached = None if is_collection(stage) else cached_outputs(stage, machine, run, fingerprint)
        if cached is not None:
            outputs, hashes = cached
            # A downstream reader must see this run's bytes even if a later
            # publisher atomically replaces the permanent file.
            for name, path in outputs.items():
                snapshot = str(PurePosixPath(directory) / name)
                if snapshot != path:
                    machine.call(["mkdir", "-p", "--", str(PurePosixPath(snapshot).parent)])
                    machine.call(["cp", "--", path, snapshot])
                    if file_digest(machine, snapshot) != hashes[name]:
                        raise Error("artifact_changed", f"{stage.qid}: cached output changed during copy: {name}",
                                    qualified_id=stage.outputs[name].qid)
            record.update(declared_outputs=outputs, output_hashes=hashes, output_snapshots=sorted(outputs), reused=True)
            record_stage(run, stage, machine, directory, "cached")
            code = 0
            return "succeeded"
        for name in stage.outputs:
            machine.call(["mkdir", "-p", str((PurePosixPath(directory) / name).parent)])
        if target.delegated and not stage.transfer:
            machine.call(["mkdir", "--", "status"], directory)
        for name, text in artifacts.items():
            (stage_run / name).parent.mkdir(parents=True, exist_ok=True)
            (stage_run / name).write_text(text, encoding="utf-8")
            machine.put(directory, name, text)
        tick = lambda: (
            mirror(machine, directory, touch)
            if target.delegated and not stage.transfer
            else None
        )
        if stopped(run):
            return "cancelled"
        if stage.json_reader or stage.scalar_source:
            record_stage(run, stage, machine, directory, "internal")
        if stage.json_reader:
            binding = next(iter(stage.inputs.values()))
            path = input_paths(stage, run.name)[binding.path]
            contents = machine.for_file(binding).get("/", path)
            output_type = JSON_READERS[stage.node["type"]]
            options = (selection_options(stage.choices["options"]["value"], stage.qid)
                       if output_type == "selection" else None)
            pointer = stage.choices["pointer"]["value"]
            result = read_json_value(contents, pointer, output_type, options, stage.qid)
            record["port_values"] = {stage.scalar_output_port: result}
            code = 0
        elif stage.scalar_source:
            kind = LITERAL_KINDS[stage.node["type"]]
            source_value = previous_scalar["port_values"][stage.scalar_source_port]
            value = primitive_scalar(scalar_text(source_value), kind, stage.qid)
            upstream = deepcopy(stage.scalar_configuration or {})
            if "value" in upstream and "input_value" in previous_scalar:
                upstream["value"]["value"] = scalar_text(previous_scalar["input_value"])
            record["input_value"] = value
            result = evaluate_expression(
                stage.choices["output_value"]["value"], value, kind, upstream, stage.qid
            )
            record["port_values"] = {stage.scalar_output_port: result}
            code = 0
        elif stage.transfer:
            code = run_transfer(stage, stage_run, run.name, available, record, machine)
        elif target.parameter_generator:
            record_stage(run, stage, machine, directory, "materialize", artifacts)
            code = 0
        elif target.scheduler == "slurm":
            import hashlib

            paths = input_paths(stage, run.name)
            tag = hashlib.sha256(f"{run.name}:{stage.qid}".encode()).hexdigest()[:32]
            record["slurm_job_name"] = "dealiix-" + tag
            # Journal the unique name before sbatch. A lost reply can still leave a job queued.
            write(stage_run / "state.json", record)
            job_id = submit_slurm(
                stage,
                machine,
                directory,
                argv,
                predecessors,
                paths,
                job_name=record["slurm_job_name"],
                on_submit=lambda command, script: record_stage(
                    run, stage, machine, directory, "slurm", {**artifacts, "job.sh": script},
                    argv=argv, sbatch=command,
                ),
            )
            record.update(
                job_id=job_id, state="queued", dependency_job_ids=predecessors
            )
            write(stage_run / "state.json", record)
            if stopped(run):
                machine.call(["scancel", job_id])
                return "cancelled"
            machine.call(["scontrol", "release", job_id])
            tickets[stage.key] = job_id

            def update(state):
                if record["state"] != state:
                    record["state"] = state
                    write(stage_run / "state.json", record)

            try:
                code = wait_slurm(machine, directory, job_id, stage_run, tick, update, hold, queue)
            finally:
                queue.forget(job_id)
            cancelled = code is None
        else:
            record_stage(run, stage, machine, directory, "execute", artifacts, argv=argv)
            code = run_direct(machine, argv, directory, stage_run, tick)
        tick()
        if code == 0 and not stopped(run) and scalar_outputs:
            values = {}
            for name, port in scalar_outputs.items():
                source = port["from"]
                if "stdout_json" in source:
                    path, pointer = ".stdout.json", source["stdout_json"]
                else:
                    path = target.interface["outputs"][source["file"]]["path"]
                    pointer = source["json_pointer"]
                values[name] = read_json_value(machine.get(directory, path), pointer, port["type"],
                                               port.get("choices"), stage.qid)
            record["port_values"] = values
        if code == 0 and not stopped(run) and stage.outputs:
            if any(binding.location != "rundir" for binding in stage.outputs.values()):
                current = check_inputs(stage, machine, run.name)
                if input_digests(stage, machine, run.name, current) != input_hashes:
                    raise Error("input_changed", f"{stage.qid}: an input changed during execution")
            outputs, hashes = publish_outputs(stage, machine, run.name)
            record.update(declared_outputs=outputs, output_hashes=hashes, output_snapshots=sorted(outputs))
            if is_collection(stage):
                record["collection_digest"] = collection_digest(machine, directory)
                if not record["collection_digest"]:
                    raise Error("output_publish_failed", f"{stage.qid}: could not fingerprint the output collection")
        elif code and not stopped(run):
            error = slurm_input_failure(stage, machine, directory, paths) if job_id else None
            record["error"] = error or {
                "code": "process_failed",
                "message": f"Program exited with status {code}",
            }
    except (Error, OSError, ValueError) as error:
        record["error"] = diagnostic(error, "execution_error")
        if record.get("slurm_job_name"):
            try:
                cancel_slurm_admission(machine, record["slurm_job_name"])
            except Error as cleanup_error:
                record["error"] = {
                    "code": "slurm_cleanup_failed", "qualified_id": stage.qid,
                    "message": f"{error}. Could not confirm cancellation of {record['slurm_job_name']}: {cleanup_error}",
                }
    finally:
        if "error" in record:
            record["error"].setdefault("qualified_id", stage.qid)
        if record.get("error", {}).get("code") == "slurm_cleanup_failed":
            state = "failed"
        elif stopped(run) or cancelled:
            state = "cancelled"
        elif code == 0 and "error" not in record:
            state = "succeeded"
        else:
            state = "failed"
        if state != "succeeded":
            record.pop("port_values", None)
        record.update(state=state, exit_code=code)
        write(stage_run / "state.json", record)
        mark(touch, stage.qid, state)
        for name, binding in stage.outputs.items():
            if state != "succeeded" or name in record.get("declared_outputs", {}):
                mark(touch, binding.qid, "cancelled" if state == "failed" and binding.qid != stage.qid else state)
    return state


def compatible_slurm(left, right):
    return left.scheduler == right.scheduler == "slurm" and left.ssh == right.ssh


def mark_waiting(run, stage, reason):
    directory = run / stage.qid
    directory.mkdir(exist_ok=True)
    record = {"qualified_id": stage.qid, "state": "queued", "waiting_for": reason}
    path = directory / "state.json"
    if not path.is_file() or read(path) != record:
        write(path, record)


def execute(stages, parents, artifacts, run, touch, expected, max_parallel_stages=DEFAULT_PARALLEL_STAGES):
    pending = set(stages)
    active = {}
    results = {}
    tickets = {}
    holds = {}
    last_scheduling = None
    queues = {}
    capacity = max(1, min(len(stages), max_parallel_stages))
    with ThreadPoolExecutor(max_workers=capacity) as pool:
        while pending or active:
            exclusive_waiting = False
            for key in stages:
                if key not in pending:
                    continue
                stage = stages[key]
                blocked_by = next((parent for parent in sorted(parents[key])
                                   if results.get(parent) in {"failed", "cancelled"}), None)
                if stopped(run) or blocked_by is not None:
                    pending.remove(key)
                    results[key] = "cancelled"
                    stage_dir = run / stage.qid
                    stage_dir.mkdir(exist_ok=True)
                    record = {"qualified_id": stage.qid, "state": "cancelled"}
                    if blocked_by is not None:
                        cause = stages[blocked_by].qid
                        record["error"] = {"code": "dependency_failed", "qualified_id": cause,
                                           "message": f"Dependency {cause} did not complete"}
                    write(stage_dir / "state.json", record)
                    mark(touch, stage.qid, "cancelled")
                    for binding in stage.outputs.values():
                        mark(touch, binding.qid, "cancelled")
                    continue
                predecessors = []
                for parent in sorted(parents[key]):
                    if results.get(parent) == "succeeded":
                        continue
                    if (
                        parent not in tickets
                        or stages[parent].outputs
                        or any("from" in port for port in stages[parent].target.interface.get("outputs", {}).values())
                        or any(source == stages[parent].qid for source, _ in stage.scalar_dependencies.values())
                        or not compatible_slurm(stages[parent].target, stage.target)
                    ):
                        mark_waiting(run, stage, "dependencies")
                        break
                    predecessors.append(tickets[parent])
                else:
                    if (
                        exclusive_waiting
                        or any(stages[other].exclusive for other in active.values())
                        or (stage.exclusive and active)
                    ):
                        exclusive_waiting = exclusive_waiting or stage.exclusive
                        mark_waiting(run, stage, "exclusive stage")
                        continue
                    if len(active) >= capacity:
                        mark_waiting(run, stage, "parallel stage limit")
                        continue
                    with admission_lock(run):
                        request = scheduling_request(run)
                        if stopped(run) or (request and request["pause"]):
                            continue
                        pending.remove(key)
                        hold = holds[key] = SlurmHold()
                        queue = None
                        if stage.target.scheduler == "slurm":
                            host = tuple(sorted(stage.target.ssh.items()))
                            if host not in queues:
                                queues[host] = SlurmQueue()
                            queue = queues[host]
                        future = pool.submit(
                            execute_stage,
                            stage,
                            artifacts[key],
                            run,
                            touch,
                            tickets,
                            predecessors,
                            expected.get(stage.qid),
                            hold,
                            queue,
                        )
                        active[future] = key
            request = scheduling_request(run)
            if request and request["revision"]:
                if request["pause"]:
                    state = "paused" if all(holds[key].confirmed for key in active.values()) else "draining"
                else:
                    state = "resuming" if any(holds[key].owned for key in active.values()) else "active"
                scheduling = {"revision": request["revision"], "state": state}
                if scheduling != last_scheduling:
                    write(run / "scheduling-state.json", scheduling)
                    last_scheduling = scheduling
            if active:
                finished, _ = wait(
                    active, timeout=POLL_INTERVAL, return_when=FIRST_COMPLETED
                )
                for future in finished:
                    key = active.pop(future)
                    del holds[key]
                    results[key] = future.result()
            elif pending:
                time.sleep(POLL_INTERVAL)
    return results
