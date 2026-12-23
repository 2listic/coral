"""Record dispatched stages and export a sequential Bash replay without launching it."""

import hashlib
import json
import re
import shlex
import threading
from pathlib import PurePosixPath

from directory_permissions import binds_machine_resources
from executable_ports import relative_path
from protocol import Error, read


_lock = threading.Lock()
_MAX_BYTES = 8 * 1024 * 1024


def start_recording(run):
    if not binds_machine_resources():
        try:
            (run / "commands.jsonl").touch(mode=0o600, exist_ok=False)
        except OSError:
            pass  # A missing or incomplete journal disables export, never execution.


def record_stage(run, stage, machine, directory, kind, files=None, **details):
    """Append one dispatch decision per stage, after resolution and cache lookup."""
    journal = run / "commands.jsonl"
    if not journal.is_file() or binds_machine_resources():
        return
    try:
        inputs = {}
        for name, text in (files or {}).items():
            if not relative_path(name):
                return
            path = run / "inputs" / stage.qid / name
            path.parent.mkdir(parents=True, exist_ok=True)
            data = text.encode("utf-8")
            path.write_bytes(data)
            inputs[name] = hashlib.sha256(data).hexdigest()
        entry = dict(stage=stage.key, kind=kind, directory=directory, ssh=machine.ssh,
                     inputs=inputs, delegated=stage.target.delegated and not stage.transfer, **details)
        with _lock, journal.open("a", encoding="utf-8") as stream:
            stream.write(json.dumps(entry) + "\n")
    except (OSError, UnicodeError):
        pass


def _script(run, plan, entries):
    # A Slurm parent is journalled before its job ID can unblock a child.
    # Preserve the dispatch order, but wait for each payload before continuing.
    stages = plan["stages"]
    seen = set()
    fresh = set()
    for entry in entries:
        key = entry["stage"]
        if key in seen or not seen.issuperset(plan["parents"][key]):
            raise ValueError("Invalid dispatch order")
        seen.add(key)
        if entry["kind"] != "cached":
            fresh.add(stages[key]["qid"])
    if seen != stages.keys():
        raise ValueError("Missing stage")

    # Substitute only generated stage paths. Cached snapshots and external
    # inputs continue to refer to the exact paths consumed by this run.
    paths = re.compile(r"(?<=/)" + re.escape(run.name) + r"(?=/([A-Za-z0-9_-]+))")

    def word(value):
        parts = []
        start = 0
        for match in paths.finditer(value):
            if match[1] in fresh:
                parts.append(shlex.quote(value[start:match.start()]))
                start = match.end()
        parts.append(shlex.quote(value[start:]))
        return '"$replay_id"'.join(parts)

    def command(argv):
        return " ".join(word(arg) for arg in argv)

    lines = [
        "#!/usr/bin/env bash",
        "# Recorded by Coral. Review commands, paths and embedded settings before running.",
        "# Requires the original programs, external inputs and access to the same hosts.",
        "set -euo pipefail",
        "umask 077",
        'replay_id="replay-$(date +%s)-$$-$RANDOM"',
        '''printf 'Replay directory ID: %s\\n' "$replay_id"''',
    ]
    total = 0
    for entry in entries:
        stage = stages[entry["stage"]]
        qid = stage["qid"]
        kind = entry["kind"]
        if not re.fullmatch(r"[A-Za-z0-9_-]+", qid):
            raise ValueError("Invalid stage ID")
        lines.extend(["", f"# Stage {qid}"])
        if kind == "cached":
            lines.append("# Cache hit. Reuse the original outputs.")
            continue
        directory = entry["directory"]
        if PurePosixPath(directory).parts[-2:] != (run.name, qid):
            raise ValueError("Unexpected stage directory")
        body = [
            "mkdir -p -- " + shlex.quote(str(PurePosixPath(directory).parent.parent)) + '/"$replay_id"',
            "mkdir -- " + word(directory),
            "cd -- " + word(directory),
        ]
        names = [*stage["outputs"], *entry["inputs"]]
        if not all(map(relative_path, names)):
            raise ValueError("Invalid stage file name")
        folders = {str(PurePosixPath(name).parent) for name in names}
        if entry["delegated"]:
            folders.add("status")
        for folder in sorted(folders - {"."}):
            body.append("mkdir -p -- " + shlex.quote(folder))
        for name, digest in entry["inputs"].items():
            path = run / "inputs" / qid / name
            if not path.resolve().is_relative_to(run.resolve() / "inputs" / qid):
                raise ValueError("Unexpected input path")
            total += path.stat().st_size
            if total > _MAX_BYTES:
                raise Error("export_unavailable", "Recorded inputs exceed the Bash export limit")
            data = path.read_bytes()
            if hashlib.sha256(data).hexdigest() != digest:
                raise ValueError("Changed input snapshot")
            body.append("printf '%s' " + word(data.decode("utf-8")) + " > " + shlex.quote(name))
        if kind == "execute":
            body.append(command(entry["argv"]) + " </dev/null")
        elif kind == "slurm":
            # Never reuse scheduler IDs or leave the replay job held.
            options = [arg for arg in entry["sbatch"]
                       if not arg.startswith(("--hold", "--dependency=", "--kill-on-invalid-dep=", "--job-name="))]
            body.append(command([*options, "--wait", "job.sh"]) + " </dev/null")
        elif kind not in {"transfer", "materialize", "internal"}:
            raise ValueError("Unknown dispatch type")
        if entry["ssh"]:
            delimiter = "CORAL_" + hashlib.sha256("\n".join(body).encode()).hexdigest()[:16]
            lines.extend([shlex.join(entry["ssh"]) + f" bash -s -- \"$replay_id\" <<'{delimiter}'",
                          "set -euo pipefail", "umask 077", "replay_id=$1", *body, delimiter])
        else:
            lines.extend(["(", *body, ")"])
        if kind == "transfer" and entry["commands"]:
            # The transfer itself runs on the controller, including SSH pipes.
            lines.append(" | ".join(command(argv) for argv in entry["commands"]))
    return "\n".join(lines) + "\n"


def export_run_bash(run):
    if binds_machine_resources():
        raise Error("unsupported_operation", "Bash export is disabled for managed profiles")
    if read(run / "state.json")["state"] != "succeeded":
        raise Error("export_unavailable", "Bash export requires a successful run")
    try:
        journal = run / "commands.jsonl"
        if journal.stat().st_size > _MAX_BYTES:
            raise Error("export_unavailable", "Command journal exceeds the Bash export limit")
        with journal.open(encoding="utf-8") as stream:
            entries = [json.loads(line) for line in stream]
        script = _script(run, read(run / "plan.json"), entries)
    except (OSError, KeyError, TypeError, ValueError, AttributeError) as error:
        raise Error("export_unavailable", "Missing or incomplete command recording") from error
    if len(script.encode()) > _MAX_BYTES or "\x00" in script:
        raise Error("export_unavailable", "Cannot represent this recording as a Bash script within 8 MiB")
    return {"run_id": run.name, "script": script}
