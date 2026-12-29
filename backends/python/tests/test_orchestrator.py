"""Exercise the CLI using real local executables and isolated run directories."""

import base64
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from orchestrator_cli import COMMAND
from execution import (
    Machine, SlurmHold, SlurmQueue, materialize, slurm_input_failure, stage_argv, stream_copy,
    submit_slurm, sync_slurm_hold,
)
from executable_ports import compile_tree
from file_artifacts import resolve_references
from file_ports import instance_file_ports
from protocol import FILE_TYPES, Error, FileBinding, Stage, configuration, describe, leaf, plan, read, write
from run_bash import export_run_bash, record_stage, start_recording
from workflow_archive import access_workflows

CLI = Path(__file__).resolve().parents[1] / "src/orchestrator"


def stage(name, **fields):
    return {"type": f"orchestrator::{name}", "node_type": "void_function", **fields}


def config_port(port_id, path, kind, **metadata):
    return {"port_id": port_id, "name": path[-1], "configuration_path": path, "type": kind, **metadata}


def linkage(source, target):
    return {"source": source, "target": target, "source_output": 0, "target_input": 0}


def file_node(
    path,
    *,
    input_file=False,
    output_file=False,
    optional=False,
    location="workdir",
    kind="GenericFile",
    target="auto",
):
    return stage(
        kind,
        configuration={
            key: leaf(value, "[Anything]", "")
            for key, value in {
                "path": path,
                "input_file": str(input_file).lower(),
                "output_file": str(output_file).lower(),
                "optional": str(optional).lower(),
                "location": location,
                **({"target": target} if kind != "GenericFile" else {}),
            }.items()
        },
    )


def file_edge(source, target, *, produced):
    return {
        **linkage(source, target),
        "source_output": 1 if produced else 0,
        "target_input": 0 if produced else 1,
    }


def fixture_file_ports(nodes, edges, settings):
    """Assign explicit per-instance File ports in native workflow fixtures."""
    nodes, edges = deepcopy((nodes, edges))
    targets = {f"orchestrator::{stage['node_id']['value']}": stage for stage in settings["Executables"].values()}
    changed = set()
    for side, stage_key, file_key, edge_port in (
        ("inputs", "target", "source", "target_input"),
        ("outputs", "source", "target", "source_output"),
    ):
        ports_by_node = {}
        for edge in edges.values():
            stage_id = str(edge[stage_key])
            stage = nodes[stage_id]
            peer = nodes[str(edge[file_key])]
            target = targets.get(stage["type"], {})
            if target.get("instance_file_ports", {}).get("value") != "true" or peer["type"] not in FILE_TYPES:
                continue
            if stage.get(f"file_{side}") and stage_id not in ports_by_node:
                continue
            if not edge.get(edge_port):
                continue
            path = peer["configuration"]["path"]["value"]
            ports = ports_by_node.setdefault(stage_id, {})
            port_id = ports.setdefault(path, f"{side[:-1]}_{len(ports) + 1}")
            edge[edge_port] = list(ports.values()).index(port_id) + 1
        for stage_id, ports in ports_by_node.items():
            nodes[stage_id][f"file_{side}"] = [{"port_id": port_id, "id": port_id} for port_id in ports.values()]
            changed.add(stage_id)
    if changed:
        config = configuration(settings)
        registry = describe(config, dict.fromkeys(config.targets, {}))
        for stage_id in changed:
            node = nodes[stage_id]
            definition = registry[node["type"]]
            for side in ("inputs", "outputs"):
                if entries := node.get(f"file_{side}"):
                    definition = instance_file_ports(definition, side, entries)
            node.update({key: definition[key] for key in ("arguments", "inputs", "outputs")})
    return nodes, edges


class OrchestratorTest(unittest.TestCase):
    def test_local_executable_walkthrough(self):
        guide = Path(__file__).resolve().parents[3] / "docs/run-executable-local.md"
        source = guide.read_text(encoding="utf-8").split("```json\n")[1].split("\n```")[0]
        self.write_profile(compile_tree(json.loads(source.replace("/home/alex/coral-test", str(self.root)))))
        work = self.root / "work"
        work.mkdir()
        (work / "input.txt").write_text("case 01\n")
        self.write_graph({
            "0": file_node("input.txt", kind="LocalFile", input_file=True),
            "1": stage("copy"),
            "2": file_node("copy.txt", kind="LocalFile", output_file=True, location="rundir"),
        }, {
            "0": linkage(0, 1),
            "1": linkage(1, 2),
        })
        self.invoke("validate", self.network)
        result = self.invoke("run", self.network)
        output = Path(result["nodes"]["1"]["directory"]) / "copy.txt"
        self.assertEqual(output.read_text(), "case 01\n")

    def test_batch_slurm_observations(self):
        machine = unittest.mock.Mock()
        machine.call.return_value = SimpleNamespace(returncode=0, stdout=b"10|RUNNING|None|1\n11|PENDING|Resources|2\n")
        queue = SlurmQueue()
        with patch("execution.time.monotonic", return_value=0):
            self.assertEqual(queue.observe(machine, "10")[0], "RUNNING")
            self.assertIs(queue.observe(machine, "11"), False)
        with patch("execution.time.monotonic", return_value=1):
            self.assertEqual(queue.observe(machine, "11")[0], "PENDING")
            self.assertEqual(queue.observe(machine, "10")[0], "RUNNING")
        self.assertEqual(machine.call.call_count, 2)
        self.assertIn("10,11", machine.call.call_args.args[0])

    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="orchestrator-tests-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.runs = self.root / "records"
        self.jobs = self.root / "execution"
        self.config = self.root / "backend.config.json"
        self.network = self.root / "network.json"
        self.write_target("Success", "printf '{}\\n' > copied.json\n")
        self.write_target("Failure", "exit 3\n")
        self.write_target("Slow", "sleep 30\n")

    def read_profile(self):
        return read(self.config)["configuration"]

    def write_profile(self, tree):
        write(self.config, {"backend": {"id": "orchestrator"}, "configuration": tree})

    def write_target(self, name, script, argv=None):
        program = self.root / name
        program.write_text("#!/bin/sh\n" + script)
        program.chmod(0o700)
        data = (
            self.read_profile()
            if self.config.exists()
            else {
                "General": {"runs_directory": leaf(str(self.runs), "[DirectoryName]", "")},
                "Hosts": {"local": self.host(self.jobs)},
                "Executables": {},
                "Default node settings": {"Parameters": {"Parameters": {}}},
            }
        )
        data["Executables"][name] = {
            "kind": leaf("General executable", "[Anything]", ""),
            "target": leaf("local", "[Anything]", ""),
            "node_id": leaf(name, "[Anything]", ""),
            "binary": leaf(str(program), "[FileName]", ""),
            "instance_file_ports": leaf("true", "[Bool]", ""),
            "dependency_ports": leaf("true", "[Bool]", ""),
        }
        if argv is not None:
            data["Executables"][name]["argv"] = {
                index: leaf(argument, "[Anything]", "")
                for index, argument in argv.items()
            }
        self.write_profile(data)

    def host(self, directory):
        return {"connection": leaf("Local", "", ""), "root": leaf(str(directory), "", ""),
                "directories": {key: leaf(str(directory), "[DirectoryName]", "") for key in ("workdir", "rundir")}}

    def write_graph(self, nodes, edges):
        nodes, edges = fixture_file_ports(nodes, edges, self.read_profile())
        write(
            self.network,
            {
                "backend": {"id": "orchestrator"},
                "workflow": {"nodes": nodes, "edges": edges},
            },
        )

    def test_coral_elementary_values_accept_defaults_and_native_connections(self):
        from instance_ports import lower_native_ports
        from parameter_files import lower_coral_values

        kind = "std::vector<double>"
        registry = {kind: {"type": kind, "node_type": "elementary_constructor",
                           "arguments": [{"port_id": "result", "name": "result", "type": kind, "connection_type": "output"}], "inputs": [], "outputs": [0]}}
        nodes = {
            "0": {"type": kind, "qualified_id": "0", "value": "[1.0]"},
            "1": {"type": kind, "qualified_id": "1", "value": "[]",
                  "configuration": {"value": leaf("[2.0]", "[Anything]", "")}},
            "2": {"type": kind, "qualified_id": "2", "value": "[]",
                  "configuration": {"value": leaf("[3.0]", "[Anything]", "")}},
            "3": {"type": "Consumer", "qualified_id": "3"},
        }
        edges = {
            "0": {"source": 0, "source_output": 0, "target": 1,
                  "target_handle": "value"},
            "1": {"source": 1, "source_output": 0, "target": 3, "target_input": 0},
        }
        workflow = {"nodes": nodes, "edges": edges}
        lower_native_ports({"workflow": workflow}, registry)
        lower_coral_values(workflow, registry, {})
        self.assertEqual(nodes["2"]["value"], "[3.0]")
        self.assertNotIn("configuration_exposures", nodes["1"])
        self.assertEqual(edges, {"1": {"source": 0, "source_output": 0,
                                       "target": 3, "target_input": 0}})

    def test_executable_interface_declares_args_files_and_scalar_results(self):
        self.write_target("Producer", """printf '%s' "$2" > "$1"
printf '{"result": 2.5}'
printf 'message to stderr' >&2
""")
        self.write_target("Consumer", 'test "$(cat "$1")" = "3" && test "$2" = "2.5" && test "$3" = "two words"')
        self.write_target("Portless", "true")
        config = self.read_profile()
        for name in ("Producer", "Consumer", "Portless"):
            del config["Executables"][name]["instance_file_ports"]
            del config["Executables"][name]["dependency_ports"]
        stages = compile_tree({"Executables": {
            "Producer": {
                "inputs": {"cycles": {"type": "int"}},
                "outputs": {"mesh": {"type": "file", "path": "solution.vtk"},
                            "result": {"type": "double", "from": {"stdout_json": "/result"}}},
                "argv": [{"source": "Output", "argument": "mesh"}, {"source": "Input", "argument": "cycles"}],
            },
            "Consumer": {
                "inputs": {"mesh": {"type": "file"}, "result": {"type": "double"}},
                "config": {"solver": {"label": "two words"}},
                "argv": ["{inputs.mesh}", "{inputs.result}", {"source": "Parameter", "argument": "solver.label"}],
                "locked": {"mpi_enabled": True, "run_policy": True},
            },
        }})["Executables"]
        for name, definition in stages.items():
            config["Executables"][name].update(definition)
        self.write_profile(config)
        registry = self.exchange("describe")["result"]
        self.assertNotIn("mpi_enabled", registry["orchestrator::Consumer"]["configuration"])
        self.assertNotIn("run_policy", registry["orchestrator::Consumer"]["configuration"])
        self.assertEqual(registry["orchestrator::Portless"]["inputs"], {})
        self.assertEqual(registry["orchestrator::Portless"]["outputs"], {})
        self.assertEqual(set(registry["orchestrator::Producer"]["outputs"]), {"mesh", "result"})
        self.write_graph(
            {"0": {"type": "int", "value": "3"}, "1": stage("Producer"),
             "2": file_node("solution.vtk", input_file=True, output_file=True, location="rundir"),
             "3": stage("Consumer"), "4": stage("Portless")},
            {"0": {**linkage(0, 1), "source_output": 0, "target_input": 0},
             "1": {**linkage(1, 2), "source_output": 0, "target_input": 0},
             "2": {**linkage(2, 3), "source_output": 0, "target_input": 0},
             "3": {**linkage(1, 3), "source_output": 1, "target_input": 1}},
        )
        self.assertEqual(self.invoke("validate", self.network), {"valid": True})
        run = self.invoke("run", self.network)
        self.assertEqual(run["state"], "succeeded", run["nodes"])
        self.assertEqual(run["nodes"]["1"]["port_values"], {"result": 2.5})
        self.assertEqual(run["nodes"]["3"]["argv"][-2:], ["2.5", "two words"])

    def test_json_readers_publish_typed_values_after_the_file_producer(self):
        self.write_target(
            "WriteJson",
            """printf '%s\n' '{"results":[{"x/y":2.5,"i":7,"enabled":false,"text":"mesh","mode":"pilot"}]}' > values.json\n""",
        )
        variants = (
            ("Double", "x~1y", 2.5),
            ("Int", "i", 7),
            ("Bool", "enabled", False),
            ("String", "text", "mesh"),
            ("Selection", "mode", "pilot"),
        )
        nodes = {
            "0": stage("WriteJson"),
            "1": file_node("values.json", input_file=True, output_file=True, location="rundir"),
        }
        edges = {"0": file_edge(0, 1, produced=True)}
        for index, (kind, field, _) in enumerate(variants, start=2):
            options = {"options": leaf('["pilot","full run"]', "[Anything]", "")} if kind == "Selection" else {}
            nodes[str(index)] = stage(f"ReadJson{kind}", configuration={
                "pointer": leaf(f"/results/0/{field}", "[Anything]", ""), **options
            })
            edges[str(index)] = linkage(1, index)
        handle = "value"
        for number, (source, coral_type, default) in enumerate(
            ((2, "double", "0"), (6, "std::string", ""), (7, "double", "0")),
            start=7,
        ):
            nodes[str(number)] = {
                "type": coral_type,
                "configuration": {"value": leaf(default, "[Anything]", "")},
            }
            edges[str(number)] = {"source": source, "source_output": 0, "target": number, "target_handle": handle}
        self.write_graph(nodes, edges)
        self.assertEqual(self.invoke("validate", self.network), {"valid": True})
        result = self.invoke("run", self.network)
        for index, (_, _, expected) in enumerate(variants, start=2):
            self.assertEqual(result["nodes"][str(index)]["port_values"]["Result"], expected)
        self.assertEqual(result["nodes"]["7"]["input_value"], 2.5)
        self.assertEqual(result["nodes"]["8"]["port_values"]["result"], "pilot")
        self.assertEqual(result["nodes"]["9"]["port_values"]["result"], 2.5)

        nodes["2"]["configuration"]["pointer"]["value"] = "/missing"
        self.write_graph(nodes, edges)
        failure = self.invoke("run", self.network, success=False)
        self.assertIn("JSON Pointer '/missing' does not exist", failure["message"])

    def invoke(self, *args, success=True):
        result = subprocess.run(
            [
                *COMMAND,
                "--configuration",
                str(self.config),
                *map(str, args),
            ],
            cwd=self.root,
            capture_output=True,
            check=False,
            text=True,
            timeout=15,
        )
        if success:
            self.assertEqual(result.returncode, 0, result.stderr)
            return json.loads(result.stdout) if result.stdout else None
        self.assertNotEqual(result.returncode, 0, result.stdout)
        return json.loads(result.stderr)["error"]

    def exchange(self, operation, *, backend_profile=None, **fields):
        request = {"version": 1, "operation": operation, **fields}
        if backend_profile is not None:
            request = {"request": request, "backend_profile": backend_profile}
        result = subprocess.run(
            [*COMMAND, "--configuration", str(self.config), "exchange"],
            input=json.dumps(request),
            cwd=self.root, capture_output=True, text=True, check=False, timeout=15,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    def test_discover_candidates_without_running_or_installing_them(self):
        before = self.config.read_bytes()
        digest = self.exchange("describe")["result"]["__backend"]["configuration_digest"]
        marker = self.root / "executed"
        for name in ("Success", "another.probe"):
            program = self.root / name
            program.write_text(f"#!/bin/sh\ntouch '{marker}'\n")
            program.chmod(0o700)
        with patch.dict(os.environ, PATH=str(self.root)):
            fields = {"configuration_digest": digest, "scope": "local"}
            found = self.exchange("discover_nodes", **fields)["result"]
            ids = {item["label"]: item["id"] for item in found["candidates"]}
            self.assertEqual(self.exchange("discover_nodes", query="absent", **fields)["result"]["candidates"], [])
            request = dict(fields, candidate_ids=[ids["Success"], ids["another.probe"]])
            proposal = self.exchange("inspect_discovered_nodes", **request)["result"]
            draft = proposal["configuration"]
            self.assertEqual(draft["Executables"]["Success"], self.read_profile()["Executables"]["Success"])
            self.assertIn("Success_2", draft["Executables"])
            self.assertEqual(self.config.read_bytes(), before)
            (self.root / "another.probe").chmod(0o600)
            self.assertEqual(self.exchange("inspect_discovered_nodes", **request)["error"]["code"], "stale_candidate")
            self.assertEqual(self.config.read_bytes(), before)
            (self.root / "another.probe").chmod(0o700)
        registry = self.exchange("configure", configuration=draft, configuration_digest=digest)["result"]
        self.assertIn("orchestrator::another_probe", registry)
        self.assertEqual(self.exchange("inspect_discovered_nodes", **request)["error"]["code"], "stale_configuration")
        self.assertFalse(marker.exists())

    def test_candidate_draft_for_an_embedded_profile_only_changes_that_profile(self):
        before = self.config.read_bytes()
        profile = read(self.config)
        del profile["configuration"]["Executables"]["Success"]
        original = self.exchange("describe", backend_profile=profile)["result"]
        self.assertNotIn("orchestrator::Success", original)
        fields = {"configuration_digest": original["__backend"]["configuration_digest"], "scope": "local"}
        with patch.dict(os.environ, PATH=str(self.root)):
            found = self.exchange("discover_nodes", backend_profile=profile, query="Success", **fields)["result"]
            draft = self.exchange("inspect_discovered_nodes", backend_profile=profile,
                                  candidate_ids=[found["candidates"][0]["id"]], **fields)["result"]
        reviewed = {**profile, "configuration": draft["configuration"]}
        active = self.exchange("describe", backend_profile=reviewed)["result"]
        self.assertIn("orchestrator::Success", active)
        self.assertNotIn("orchestrator::Success", self.exchange("describe", backend_profile=profile)["result"])
        self.assertEqual(self.config.read_bytes(), before)

    def test_source_proposal_preserves_existing_names_and_reserved_types(self):
        tree = self.read_profile()
        tree["Executables"]["Success"]["file_target_id"] = leaf("Custom", "[Anything]", "")
        self.write_profile(tree)
        before = self.config.read_bytes()
        digest = self.exchange("describe")["result"]["__backend"]["configuration_digest"]
        result = self.exchange(
            "import_workflow_source", configuration_digest=digest, language="bash",
            source="/bin/Success\n/bin/Custom\n/bin/LocalFile\n/bin/Success",
            options={"mode": "propose", "local_workdir": str(self.jobs)},
        )["result"]
        for edit in result["edits"]:
            section, name = edit["path"]
            self.assertNotIn(name, tree[section])
            tree[section][name] = edit["entry"]
        self.assertIn("local_2", tree["Hosts"])
        for index, name in enumerate(("Success_2", "Custom_2", "LocalFile_2", "Success_3")):
            entry = tree["Executables"][name]
            self.assertEqual(entry["target"]["value"], "local_2")
            self.assertEqual(result["document"]["workflow"]["nodes"][str(index)]["type"],
                             "orchestrator::" + entry["node_id"]["value"])
        self.assertEqual(self.exchange("configure", validate_only=True, configuration=tree,
                                       configuration_digest=digest)["result"], {"valid": True, "problems": []})
        overlay = {"backend": {"id": "orchestrator"}, "configuration": tree}
        header = self.exchange("describe", backend_profile=overlay)["result"]["__backend"]
        checked = self.exchange("validate", backend_profile=overlay, network=result["document"],
                                configuration_digest=header["configuration_digest"],
                                registry_digest=header["registry_digest"])
        self.assertTrue(checked["result"]["valid"], checked)
        self.assertEqual(self.config.read_bytes(), before)

    def test_node_discovery_uses_the_selected_host(self):
        from node_discovery import node_discovery
        from protocol import configuration_digest

        tree = self.read_profile()
        tree["Hosts"]["cluster"] = {**self.host(self.jobs), "connection": leaf("SSH", "", ""), "address": leaf("compute", "[Anything]", "")}
        config = configuration(tree)
        request = {"scope": "cluster", "configuration_digest": configuration_digest(config)}
        remote = self.root / "remote path"
        remote.mkdir()
        program = remote / "remote-tool"
        program.write_text("#!/bin/sh\nexit 1\n")
        program.chmod(0o700)

        def simulate_ssh(machine, argv, *, data):
            self.assertIn("compute", machine.ssh)
            return subprocess.run([sys.executable, *argv[1:]], input=data, capture_output=True,
                                  env={**os.environ, "PATH": str(remote)}, check=True)

        with patch.object(Machine, "call", simulate_ssh):
            result = node_discovery(config, request)
            self.assertEqual([item["label"] for item in result["candidates"]], ["remote-tool"])
            request["candidate_ids"] = [result["candidates"][0]["id"]]
            proposal = node_discovery(config, request)
            self.assertIn("not filtered for safety", proposal["instructions"])
            self.assertIn("arbitrary commands", proposal["instructions"])
            entry = proposal["configuration"]["Executables"]["remote-tool"]
            self.assertEqual(entry["binary"]["value"], str(program))
            self.assertEqual(entry["target"]["value"], "cluster")
            with self.assertRaisesRegex(Error, "no longer available"):
                node_discovery(config, {**request, "scope": "local"})

    def test_partial_discovery_reports_each_omitted_target(self):
        for name in ("Slow", "Failure"):
            (self.root / name).unlink()
        capture = subprocess.run([*COMMAND, "--configuration", str(self.config), "exchange"],
                                 input=json.dumps({"version": 1, "operation": "describe"}),
                                 capture_output=True, text=True, check=True)
        registry = json.loads(capture.stdout)["result"]
        self.assertIn("orchestrator::Success", registry)
        for name in ("Slow", "Failure"):
            kind = f"orchestrator::{name}"
            self.assertNotIn(kind, registry)
            self.assertIn(str(self.root / name), registry["__backend"]["unavailable_targets"][kind])
            self.assertIn(kind, capture.stderr)

    def test_backend_settings_require_the_envelope_and_backend_identity(self):
        settings = self.read_profile()
        write(self.config, settings)
        self.assertEqual(self.exchange("describe")["error"]["code"], "invalid_configuration")
        self.write_profile(settings)
        self.assertIn("result", self.exchange("describe"))

        for identity in (
            {"id": "coral"},
            {"id": "orchestrator", "plugin": "other"},
            {"id": "orchestrator", "version": "wrong"},
        ):
            with self.subTest(identity=identity):
                write(self.config, {"backend": identity, "configuration": settings})
                self.assertEqual(self.exchange("describe")["error"]["code"], "incompatible_backend")

    def test_compile_profile_and_replace_arguments_for_an_instance(self):
        source = self.root / "profile-source.json"
        write(source, {
            "General": {"runs_directory": str(self.runs)},
            "Hosts": {"local": {"connection": "Local", "root": str(self.jobs), "directories": {"workdir": str(self.jobs), "rundir": str(self.jobs)}}},
            "Executables": {"Print": {
                "kind": "General executable", "target": "local", "node_id": "Print", "binary": "/bin/echo",
                "argv": ["default", "two words"], "instance_argv": True,
            }},
        })
        compiled = self.invoke("compile-profile", source)
        write(self.config, compiled)
        registry = self.exchange("describe")["result"]
        self.assertEqual(registry["__backend"]["configuration"], compiled["configuration"])
        self.assertEqual(registry["orchestrator::Print"]["inputs"], {})
        self.assertEqual(registry["orchestrator::Print"]["outputs"], {})
        self.write_graph({
            "0": stage("Print"),
            "1": stage("Print", configuration={"arguments": leaf('["replacement value"]', "[Anything]", "")}),
        }, {})
        nodes = self.invoke("run", self.network)["nodes"]
        self.assertEqual(nodes["0"]["argv"], ["/bin/echo", "default", "two words"])
        self.assertEqual(nodes["1"]["argv"], ["/bin/echo", "replacement value"])

        compiled["configuration"]["Executables"]["Print"]["argv"] = ["plain JSON"]
        write(self.config, compiled)
        self.assertEqual(self.exchange("describe")["error"]["code"], "invalid_configuration")

    def test_orchestrator_owns_mpi_launch(self):
        tree = self.read_profile()
        tree["Hosts"]["local"]["mpi"] = compile_tree({"launcher": "/bin/echo", "mpi_processes": 4})
        target = configuration(tree).targets["orchestrator::Success"]
        self.assertEqual(target.mpi_processes, "4")
        stage = Stage("0", "0", target, {"type": "orchestrator::Success"}, {}, (True, 4, 1, "", ""))
        self.assertEqual(stage_argv(stage, str(self.jobs))[:4], ["/bin/echo", "-np", "4", target.binary])
        stage.resources = (False, 4, 1, "", "")
        self.assertEqual(stage_argv(stage, str(self.jobs))[0], target.binary)
        tree["Hosts"]["local"]["mpi"]["coral_mode"] = leaf("application", "", "")
        with self.assertRaisesRegex(Error, "coral_mode"):
            configuration(tree)

    def test_enabled_mpi_requires_the_host_launcher_before_launch(self):
        settings = self.read_profile()
        settings["Hosts"]["local"]["mpi"] = {
            "launcher": leaf(str(self.root / "absent-mpirun"), "[Anything]", ""),
        }
        self.write_profile(settings)
        self.write_graph({"0": stage("Success")}, {})
        self.assertEqual(self.invoke("validate", self.network), {"valid": True})
        self.write_graph({"0": stage("Success", configuration={
            "mpi_enabled": leaf("true", "[Bool]", ""),
        })}, {})
        error = self.invoke("validate", self.network, success=False)
        self.assertEqual((error["code"], error["qualified_id"]), ("mpi_unavailable", "0"))
        self.assertFalse(self.runs.exists())

    def test_workflow_archive_and_runtime_directory_keywords(self):
        archive = self.root / "workflow archive"
        archive.mkdir()
        tree = self.read_profile()
        tree["Hosts"]["local"]["directories"]["workflowdir"] = leaf(str(archive), "[Anything]", "")
        tree["workflow_locations"] = {
            "shared": {"target": leaf("local","",""),"directory": leaf(str(archive), "[Anything]", ""),
                       "writable": leaf("true", "[Bool]", "")},
        }
        target = tree["Executables"]["Success"]
        target["argv"] = {
            str(index): leaf(value, "[Anything]", "")
            for index, value in enumerate(["{workdir}", "{rundir}", "{workflowdir}"])
        }
        self.write_profile(tree)
        header = self.exchange("describe")["result"]["__backend"]
        self.assertEqual(header["workflow_locations"], [{"id": "shared", "label": "shared", "writable": True}])
        params = {"location_id": "shared", "configuration_digest": header["configuration_digest"]}
        write(archive / "backend-settings.json", {"configuration": {}})
        self.assertEqual(self.exchange("list_workflows", **params)["result"]["entries"], [])
        params["workflow_name"] = "example.json"
        self.write_graph({"0": stage("Success")}, {})
        document = read(self.network)
        saved = self.exchange("write_workflow", **params, network=document, expected_revision=None)["result"]
        self.assertEqual(self.exchange("read_workflow", **params)["result"], {**saved, "network": document})
        self.assertEqual(self.exchange("write_workflow", **params, network=document, expected_revision=None)["error"]["code"],
                         "workflow_conflict")

        config = configuration(tree)
        resolved_target = config.targets["orchestrator::Success"]
        self.assertEqual(resolved_target.workflow_directory, str(archive))
        stage_plan = Stage("0", "0", resolved_target, document["workflow"]["nodes"]["0"], {}, (False, 1, 1, "", ""))
        run = "run-test"
        artifacts, argv = resolve_references(
            stage_plan, {"input.prm": "set root = {workflowdir}"}, stage_argv(stage_plan, "unused"), run
        )
        self.assertEqual(artifacts["input.prm"], f"set root = {archive}")
        self.assertEqual(argv[-3:], [str(self.jobs), str(self.jobs / run / "0"), str(archive)])

    def test_remote_archive_uploads_via_scp_and_checks_revision_before_publish(self):
        archive = self.root / "remote workflow archive"
        archive.mkdir()
        target = SimpleNamespace(ssh={"host": "example.test", "user": "researcher"})
        location = SimpleNamespace(directory=str(archive), target=target, writable=True)
        config = SimpleNamespace(workflow_locations={"shared": location})
        self.write_graph({ "0": stage("Success") }, {})
        document = read(self.network)
        request = {
            "operation": "write_workflow", "location_id": "shared",
            "workflow_name": "example.json", "network": document,
            "expected_revision": None,
        }
        run = subprocess.run
        uploads = []

        class ArchiveHost:
            def call(self, command, data=None, required=True):
                return run(command, input=data, capture_output=True, check=required)

        def copy(command, **_kwargs):
            self.assertEqual(command[:2], ["scp", "-s"])
            local, remote = command[-2:]
            host, path = remote.split(":", 1)
            self.assertEqual(host, "researcher@example.test")
            uploads.append(path)
            Path(path).write_bytes(Path(local).read_bytes())

        with patch("workflow_archive.Machine", return_value=ArchiveHost()), patch(
                "workflow_archive.subprocess.run", side_effect=copy):
            first = access_workflows(config, request)
            request["expected_revision"] = first["revision"]
            request["network"] = {**document, "author": "edited"}
            second = access_workflows(config, request)
            self.assertNotEqual(first["revision"], second["revision"])
            with self.assertRaises(Error) as conflict:
                access_workflows(config, request)
        self.assertEqual(conflict.exception.code, "workflow_conflict")
        self.assertEqual(read(archive / "example.json"), request["network"])
        self.assertEqual(len(uploads), 3)
        self.assertEqual(list(archive.iterdir()), [archive / "example.json"])

    def test_profile_overlays_do_not_offer_or_accept_configure_validation(self):
        profile = read(self.config)
        header = self.exchange("describe", backend_profile=profile)["result"]["__backend"]
        self.assertNotIn("configure_validation", header["features"])
        denied = self.exchange(
            "configure", backend_profile=profile, validate_only=True,
            configuration_digest=header["configuration_digest"], configuration=profile["configuration"],
        )
        self.assertEqual(denied["error"]["code"], "invalid_request")
        self.assertFalse(self.config.with_name(self.config.name + ".lock").exists())

    def test_validate_only_checks_the_active_revision_without_writes_or_discovery(self):
        before = self.config.read_bytes()
        header = self.exchange("describe")["result"]["__backend"]
        self.assertIn("configure_validation", header["features"])
        settings = self.read_profile()
        success = settings["Executables"]["Success"]
        del success["instance_file_ports"]
        probe = self.root / "probe"
        (self.root / "Success").write_text(f"#!/bin/sh\ntouch '{probe}'\n")
        request = {"validate_only": True, "configuration_digest": header["configuration_digest"],
                   "configuration": settings}
        self.assertEqual(self.exchange("configure", **request)["result"], {"valid": True, "problems": []})
        self.assertFalse(probe.exists())

        settings["Hosts"]["local"]["directories"]["rundir"]["value"] = str(self.runs)
        success["target"]["value"] = "missing"
        del success["binary"]
        self.assertEqual(self.exchange("configure", **request)["result"], {
            "valid": False, "problems": [
                {"path": ["Executables", "Success", "binary"], "message": "This field is required."},
                {"path": ["Executables", "Success", "target"], "message": "Choose a configured execution environment."},
            ],
        })
        settings["Executables"]["Success"] = self.read_profile()["Executables"]["Success"]
        result = self.exchange("configure", **request)["result"]
        self.assertFalse(result["valid"])
        self.assertEqual(result["problems"][0]["path"], ["Hosts", "local", "directories", "rundir"])
        request["configuration_digest"] = "sha256:" + "0" * 64
        self.assertEqual(self.exchange("configure", **request)["error"]["code"], "stale_configuration")
        self.assertEqual(self.config.read_bytes(), before)
        self.assertFalse(self.config.with_name(self.config.name + ".lock").exists())

    def test_configure_reports_all_schema_errors_without_saving(self):
        before = self.config.read_bytes()
        header = self.exchange("describe")["result"]["__backend"]
        settings = self.read_profile()
        settings["Hosts"]["local"]["directories"]["rundir"]["value"] = str(self.runs)  # Semantic error.
        program = settings["Executables"]["Success"]
        program["target"]["value"] = "missing"
        program["instance_file_ports"]["value"] = "yes"
        del program["binary"]
        request = {"configuration_digest": header["configuration_digest"], "configuration": settings}
        error = self.exchange("configure", **request)["error"]
        self.assertEqual(error["code"], "invalid_configuration")
        self.assertEqual(error["message"].splitlines(), [
            "Executables / Success / binary: This field is required.",
            "Executables / Success / instance_file_ports: true or false.",
            "Executables / Success / target: Choose a configured execution environment.",
        ])
        settings["Executables"]["Success"] = self.read_profile()["Executables"]["Success"]
        error = self.exchange("configure", **request)["error"]
        self.assertEqual(error["code"], "invalid_configuration")
        self.assertIn("distinct from runs_directory", error["message"])
        self.assertEqual(self.config.read_bytes(), before)

    def test_configure_discovers_without_a_file_and_writes_through_the_backend(self):
        import os

        def send(operation, **fields):
            response = subprocess.run(
                [*COMMAND, "exchange"],
                env={**os.environ, "XDG_CONFIG_HOME": str(self.root), "XDG_STATE_HOME": str(self.root)},
                input=json.dumps({"version": 1, "operation": operation, **fields}),
                capture_output=True, check=True, text=True, timeout=15,
            )
            return json.loads(response.stdout)

        path = self.root / "dealiix/orchestrator.json"
        registry = send("describe")["result"]
        initial = registry["__backend"]
        self.assertEqual(initial["configuration"]["Default node settings"]["Parameters"], {"Parameters": {}})
        self.assertEqual(registry["orchestrator::Parameters"]["configuration"]["parameters"], {})
        self.assertTrue(initial["configuration_file"])
        self.assertFalse(path.exists())
        request = {
            "configuration_digest": initial["configuration_digest"],
            "configuration": self.read_profile(),
        }
        self.assertEqual(send("configure", validate_only=True, **request)["result"],
                         {"valid": True, "problems": []})
        self.assertFalse(path.parent.exists())
        updated = send("configure", **request)["result"]
        self.assertIn("orchestrator::Success", updated)
        expected = self.read_profile()
        self.assertEqual(read(path)["configuration"], expected)
        self.assertNotEqual(updated["__backend"]["configuration_digest"], request["configuration_digest"])
        self.assertEqual(send("configure", **request)["error"]["code"], "stale_configuration")
        self.assertEqual(send("describe")["result"], updated)

    def test_native_preflight_rejects_bad_edges_inside_nested_coral_graphs(self):
        from protocol import identify, native_graph

        def definition(kind, direction, **fields):
            return {
                "type": kind, "node_type": "void_function", **fields,
                "arguments": [
                    {"port_id": "value", "name": "value", "type": kind, "connection_type": direction}
                ],
                "inputs": [0] if direction == "input" else [],
                "outputs": [0] if direction == "output" else [],
            }

        registry = {"string": definition("string", "output"), "int": definition("int", "input")}
        child = {
            "nodes": {"0": {"type": "string"}, "1": {"type": "int"}, "2": {"type": "string"}},
            "edges": {"0": linkage(0, 1)},
        }
        network = {"workflow": {"nodes": {
            "0": {"type": "coral::Network", "node_type": "network", "value": {"workflow": child}},
        }, "edges": {}}}
        identify(network, "", set())
        with self.assertRaisesRegex(Error, "string is incompatible with int") as incompatible:
            native_graph(network, registry)
        self.assertEqual(incompatible.exception.qualified_id, "0_1")
        registry["int"]["arguments"][0]["type"] = "string"
        native_graph(network, registry)
        child["edges"]["1"] = linkage(2, 1)
        with self.assertRaisesRegex(Error, "target port accepts at most 1"):
            native_graph(network, registry)
        child["edges"] = {"0": linkage(1, 0)}
        with self.assertRaisesRegex(Error, "unknown source port"):
            native_graph(network, registry)

    def test_native_selection_edges_check_the_offered_domain(self):
        from protocol import identify, native_graph

        def definition(kind, direction, choices):
            return {"type": kind, "node_type": "void_function",
                    "arguments": [{"port_id": "method", "name": "method", "type": "selection", "choices": choices,
                                   "connection_type": direction}],
                    "inputs": [0] if direction == "input" else [],
                    "outputs": [0] if direction == "output" else []}

        registry = {"producer": definition("producer", "output", ["CG"]),
                    "consumer": definition("consumer", "input", ["GMRES", "CG"])}
        graph = {"workflow": {"nodes": {"0": {"type": "producer"}, "1": {"type": "consumer"}},
                              "edges": {"0": linkage(0, 1)}}}
        identify(graph, "", set())
        native_graph(graph, registry)
        registry["producer"]["arguments"][0]["choices"].append("LU")
        with self.assertRaisesRegex(Error, "selection.*incompatible"):
            native_graph(graph, registry)

    def test_execution_service_validates_full_messages_and_revisions(self):
        self.write_graph({"0": stage("Success")}, {})
        registry = self.exchange("describe")["result"]
        header = registry["__backend"]
        schema = read(CLI.parents[3] / "schemas" / "execution-service.schema.json")
        self.assertEqual(set(header["operations"]), set(schema["$defs"]["operation"]["enum"]) - {"list_workflows", "read_workflow", "write_workflow", "migrate"})
        revisions = {key: header[key] for key in ("registry_digest", "configuration_digest")}
        self.assertTrue(header["configuration_file"])
        self.assertEqual(header["configuration"], self.read_profile())
        self.assertEqual(header["configuration_schema"]["title"], "Orchestrator configuration")
        network = read(self.network)
        request = {"network": network, **revisions}
        self.assertEqual(self.exchange("validate", **request)["result"], {"valid": True, "nodes": {}})
        self.assertEqual(self.exchange("submit", network=network)["error"]["code"], "invalid_request")
        for unsupported in ("1.1", "1", 2, True):
            with self.subTest(version=unsupported):
                self.assertEqual(self.exchange("describe", version=unsupported)["error"]["code"], "incompatible_protocol")
        self.assertEqual(self.exchange("describe", run_id="a")["error"]["code"], "invalid_request")
        network["workflow"]["nodes"]["0"]["configuration"] = {"a": 1}
        self.assertEqual(self.exchange("validate", **request)["error"]["code"], "invalid_request")
        request["network"] = read(self.network)
        result = self.exchange("submit", **request)["result"]
        run_id = result["run_id"]
        for _ in range(25):
            result = self.exchange("status", run_id=run_id)["result"]
            if result["state"] == "succeeded":
                break
            self.assertIn(result["state"], {"queued", "running"}, result)
            time.sleep(0.1)
        self.assertEqual(result["state"], "succeeded")
        self.assertEqual(result["nodes"]["0"], {"qualified_id": "0", "state": "succeeded"})
        self.assertIsInstance(self.exchange("logs", run_id=run_id)["result"]["logs"]["0"], str)
        listing = self.exchange("outputs", run_id=run_id)["result"]["outputs"]
        self.assertEqual(set(listing), {"0"})
        entry, = listing["0"]
        self.assertEqual((entry["name"], entry["media_type"]), ("copied.json", "application/json"))
        artifact = self.exchange("artifact", run_id=run_id, qualified_id="0", name=entry["name"],
                                 artifact_revision=entry["artifact_revision"], offset=0)["result"]
        self.assertEqual(artifact["media_type"], "application/json")
        self.assertIsNone(artifact["next_offset"])
        self.assertEqual(self.exchange("artifact", run_id=run_id, qualified_id="0", name="../plan.json", offset=0)["error"]["code"], "unknown_output")

        self.write_target("Added", "exit 0")
        self.assertEqual(self.exchange("submit", **request)["error"]["code"], "stale_configuration")
        header = self.exchange("describe")["result"]["__backend"]
        request["configuration_digest"] = header["configuration_digest"]
        self.assertEqual(self.exchange("submit", **request)["error"]["code"], "stale_registry")

    def test_legacy_pipeline_import_is_unsupported(self):
        pipeline = {"pipeline": {"nodes": [], "edges": []}}
        result = self.exchange("migrate", document=pipeline)
        self.assertEqual(result["error"]["code"], "unsupported_operation")

    def test_exclusive_stage_waits_without_inheriting_unrelated_failure(self):
        occupied = self.root / "busy"
        self.write_target("Occupy", 'touch "$1"; sleep 1; rm "$1"; exit 3', argv={"0": str(occupied)})
        self.write_target("Exclusive", 'test ! -e "$1"', argv={"0": str(occupied)})
        profile = self.read_profile()
        profile["General"]["max_parallel_stages"] = leaf("0", "[Integer]", "")
        profile["Executables"]["Exclusive"]["allow_exclusive"] = leaf("true", "[Bool]", "")
        self.write_profile(profile)
        self.write_graph({
            "0": stage("Occupy"),
            "1": stage("Exclusive", configuration={"exclusive": leaf("true", "[Bool]", "")}),
        }, {})
        run_id = self.invoke("submit", self.network)["run_id"]
        waited = False
        for _ in range(25):
            state = self.invoke("status", run_id)
            waited |= state["nodes"]["1"].get("waiting_for") == "exclusive stage"
            if state["state"] == "failed":
                break
            time.sleep(0.1)
        self.assertTrue(waited)
        self.assertEqual(state["nodes"]["0"]["state"], "failed")
        self.assertEqual(state["nodes"]["1"]["state"], "succeeded")

    def test_replay_uses_saved_parameters_and_checks_input_bytes(self):
        self.write_target("Copy", 'cat "$1" > copied.txt', argv={"0": "{input:source.txt}"})
        self.jobs.mkdir()
        data = self.jobs / "source.txt"
        data.write_text("original")
        self.write_graph({"0": stage("Copy"), "1": file_node("source.txt", input_file=True)}, {
            "0": file_edge(1, 0, produced=False),
        })
        source = self.invoke("run", self.network)["run_id"]
        config = self.read_profile()
        config["Executables"]["Copy"]["argv"]["0"]["value"] = "/different/path"
        self.write_profile(config)

        def replay():
            result = self.exchange("replay", run_id=source)["result"]
            self.assertEqual(result["source_run_id"], source)
            for _ in range(25):
                state = self.exchange("status", run_id=result["run_id"])["result"]
                if state["state"] in {"succeeded", "failed"}:
                    return state
                time.sleep(0.1)
            self.fail("Replay did not finish")

        result = replay()
        self.assertEqual(result["state"], "succeeded")
        self.assertEqual((self.jobs / result["run_id"] / "0/copied.txt").read_text(), "original")
        data.write_text("edited")
        edited = self.exchange("replay", run_id=source)["error"]
        self.assertEqual((edited["code"], edited["qualified_id"]), ("replay_unavailable", "0"))
        data.unlink()
        missing = self.exchange("replay", run_id=source)["error"]
        self.assertEqual((missing["code"], missing["qualified_id"]), ("replay_unavailable", "1"))

    def test_replay_forwards_fresh_output_and_requires_recorded_context(self):
        flag = self.root / "already-ran"
        self.write_target("Produce", 'if test -f "$1"; then echo B; else echo A; fi > "$2"; touch "$1"',
                          argv={"0": str(flag), "1": "{output:sample.txt}"})
        self.write_target("Consume", 'cp "$1" observed.txt', argv={"0": "{input:sample.txt}"})
        self.write_graph({"0": stage("Produce"), "1": file_node("sample.txt", input_file=True,
                         output_file=True, location="rundir"), "2": stage("Consume")},
                         {"0": file_edge(0, 1, produced=True), "1": file_edge(1, 2, produced=False)})
        source = self.invoke("run", self.network)["run_id"]
        self.assertEqual((self.jobs / source / "2/observed.txt").read_text().strip(), "A")
        replay = self.exchange("replay", run_id=source)["result"]["run_id"]
        for _ in range(50):
            state = self.exchange("status", run_id=replay)["result"]
            if state["state"] in {"succeeded", "failed"}:
                break
            time.sleep(0.1)
        self.assertEqual(state["state"], "succeeded", state)
        self.assertEqual((self.jobs / replay / "2/observed.txt").read_text().strip(), "B")
        (self.runs / source / "plan.json").unlink()
        self.assertEqual(self.exchange("replay", run_id=source)["error"]["code"], "replay_unavailable")

    def test_remote_viewer_reference_for_a_pvd_collection(self):
        tree = self.read_profile()
        tree["Hosts"]["local"].update({
            "visualizer_url": leaf("https://viewer.example/render", "[Anything]", ""),

        })
        tree["Hosts"]["local"]["directories"]["visualizer_root"] = leaf(str(self.jobs), "[DirectoryName]", "")
        self.write_profile(tree)
        self.write_target("Dataset", 'mkdir -p pieces && touch "steps 1.pvd" pieces/step.vtu')
        self.write_graph({"0": stage("Dataset")}, {})
        run = self.invoke("run", self.network)["run_id"]
        files = self.exchange("outputs", run_id=run)["result"]["outputs"]["0"]
        collection = next(entry for entry in files if entry["name"] == "steps 1.pvd")
        self.assertEqual(collection["viewer_url"], f"https://viewer.example/render/api/open?file={run}%2F0%2Fsteps+1.pvd")
        tree["Hosts"]["local"]["visualizer_url"]["value"] = "file:///tmp/viewer"
        with self.assertRaisesRegex(Error, "HTTP"):
            configuration(tree)

    def test_artifact_replacement_between_chunks(self):
        self.write_target("Large", 'dd if=/dev/zero of=large.bin bs=1048576 count=2 2>/dev/null')
        self.write_graph({"0": stage("Large")}, {})
        run = self.invoke("run", self.network)["run_id"]
        args = {"run_id": run, "name": "large.bin", "qualified_id": "0"}
        listed = self.exchange("outputs", run_id=run)["result"]["outputs"]["0"]
        revision = next(item["artifact_revision"] for item in listed if item["name"] == "large.bin")
        chunk = self.exchange("artifact", **args, offset=0, artifact_revision=revision)["result"]
        self.assertIsNotNone(chunk["next_offset"])
        (self.jobs / run / "0/large.bin").write_bytes(b"replacement")
        for offset in (0, chunk["next_offset"]):
            self.assertEqual(self.exchange("artifact", **args, offset=offset,
                             artifact_revision=revision)["error"]["code"], "artifact_changed")
        fresh = self.exchange("artifact", **args, offset=0)["result"]
        self.assertNotEqual(fresh["artifact_revision"], chunk["artifact_revision"])

    def test_mixed_availability_requires_consent_for_partial_execution(self):
        import shutil
        self.write_target("Mesh", "touch mesh-ready")
        self.write_target("Remote", "exit 0")
        self.write_graph({"0": stage("Mesh"), "1": stage("Remote"), "2": stage("Mesh")}, {"0": linkage(1, 2)})
        registry = self.exchange("describe")["result"]
        codec = "import {saveWorkflow} from './protocol/workflow.mjs'; import fs from 'node:fs'; const [g,r]=JSON.parse(fs.readFileSync(0)); console.log(JSON.stringify(saveWorkflow(g,r)))"
        saved = json.loads(subprocess.run([shutil.which("node"), "--input-type=module", "-e", codec],
            cwd=CLI.parents[3], input=json.dumps([read(self.network), registry]),
            capture_output=True, text=True, check=True).stdout)
        (self.root / "Remote").rename(self.root / "offline")
        current = self.exchange("describe")["result"]
        self.assertNotIn("orchestrator::Remote", current)
        self.assertIn("orchestrator::Mesh", current)
        args = {"network": saved, **{k: current["__backend"][k] for k in ("configuration_digest", "registry_digest")}}
        for op in ("validate", "submit"):
            warning = self.exchange(op, **args)["error"]
            self.assertEqual(warning["code"], "partial_execution_available")
            self.assertEqual(warning["partial"]["unavailable"], [["1"], ["2"]])
        self.assertFalse(list(self.runs.glob("run-*")))
        token = warning["partial"]["token"]
        refusal = self.exchange("submit", **args, accept_partial="expired")["error"]
        self.assertEqual(refusal["code"], "partial_execution_available")
        run = self.exchange("submit", **args, accept_partial=token)["result"]["run_id"]
        for _ in range(40):
            state = self.exchange("status", run_id=run, network=saved)["result"]
            if state["state"] == "failed":
                break
            time.sleep(0.1)
        self.assertEqual(state["nodes"]["0"]["state"], "succeeded")
        self.assertTrue((self.jobs / run / "0/mesh-ready").is_file())
        for key in ("1", "2"):
            self.assertEqual(state["nodes"][key]["error"]["node_path"], [key])
        (self.root / "offline").rename(self.root / "Remote")
        self.assertEqual(self.exchange("submit", **args, accept_partial=token)["error"]["code"], "invalid_consent")

    def test_python_target_type_policy_and_configuration(self):
        from protocol import compatible_native_port

        python = {"__backend": {"type_matching": "coral-python"}}
        for source, target in (("bool", "int"), ("bool", "float"), ("int", "float"),
                               ("any", "list"), ("str", "any")):
            self.assertTrue(compatible_native_port([source], target, python))
            self.assertFalse(compatible_native_port([source], target, {}))
        for source, target in (("int", "bool"), ("float", "int"), ("str", "std::string"),
                               ("const X", "X")):
            self.assertFalse(compatible_native_port([source], target, python))
        self.assertTrue(compatible_native_port(["Rectangle", "Shape"], "Shape", python))

        profile = read(CLI.parents[1] / "examples/coral-python.config.json")["configuration"]
        target = profile["Executables"]["PythonMath"]
        target["binary"]["value"] = "coral"
        targets = configuration(profile).targets
        self.assertEqual(targets["orchestrator::PythonMath"].node_type, "network")
        for field in ("plugin", "plugin_id", "python_plugins", "script_directory"):
            target[field] = leaf("invalid", "", "")
            with self.assertRaisesRegex(Error, field):
                configuration(profile)
            del target[field]

    @unittest.skipUnless(os.environ.get("CORAL_PYTHON_BINARY"), "Set CORAL_PYTHON_BINARY to the coral-python CLI with math")
    def test_coral_python_math(self):
        binary = Path(os.environ["CORAL_PYTHON_BINARY"]).absolute()
        profile = read(CLI.parents[1] / "examples/coral-python.config.json")["configuration"]
        profile["General"]["runs_directory"]["value"] = str(self.runs)
        profile["Hosts"]["local"] = self.host(self.jobs)
        target = profile["Executables"]["PythonMath"]
        target["binary"]["value"] = str(binary)
        target["environment"]["XDG_STATE_HOME"] = leaf(str(self.root / "state"), "[Anything]", "")
        self.write_profile(profile)
        registry = self.exchange("describe")["result"]
        stage_type = "orchestrator::PythonMath"
        self.assertIn(stage_type, registry, registry["__backend"].get("unavailable_targets"))
        stage = registry[stage_type]
        self.assertNotIn("mpi_enabled", stage["configuration"])
        child = stage["value"]["registry"]
        self.assertEqual(child["__backend"]["type_matching"], "coral-python")
        self.assertEqual(child["int"]["outputs"]["result"]["type"], "int")
        self.assertEqual(child["print_number"]["inputs"]["value"]["type"], "float")

        header = registry["__backend"]
        self.assertIn("source_language:python", header["features"])
        before = self.config.read_bytes()
        fields = {"configuration_digest": header["configuration_digest"], "language": "python"}
        source = "import math\na = math.sqrt(36)\nb = multiply(a, 7)\nprint_number(b)"
        draft = self.exchange("import_workflow_source", **fields, source=source)["result"]
        self.assertEqual(self.config.read_bytes(), before)
        graph = draft["document"]
        self.assertEqual(len(graph["workflow"]["nodes"]["0"]["workflow"]["nodes"]), 5)
        self.assertTrue(self.exchange("validate", network=graph, registry_digest=draft["registry_digest"],
                                      configuration_digest=draft["configuration_digest"])["result"]["valid"])
        write(self.network, graph)
        result = self.invoke("run", self.network)
        self.assertIn("Print: 42", (Path(result["nodes"]["0"]["directory"]) / "run.log").read_text())

        # atan2(y, x) is sensitive to argument order, unlike multiply(a, b).
        source = "import math\nprint_number(math.atan2(0, 1))"
        draft = self.exchange("import_workflow_source", **fields, source=source)["result"]
        write(self.network, draft["document"])
        result = self.invoke("run", self.network)
        self.assertIn("Print: 0.0", (Path(result["nodes"]["0"]["directory"]) / "run.log").read_text())

        # Use the same CLI by name on the execution host, including for replay fingerprints.
        target["binary"]["value"] = binary.name
        target["environment"]["PATH"] = leaf(f"{binary.parent}:{os.environ['PATH']}", "[Anything]", "")
        self.write_profile(profile)
        graph = read(CLI.parents[1] / "examples/coral-python.network.json")
        write(self.network, graph)
        touch = self.root / "touch"
        result = self.invoke("run", self.network, "--touch-dir", touch)
        for key in ("0", "0_0", "0_1"):
            self.assertEqual(result["nodes"][key]["state"], "succeeded")
            self.assertTrue((touch / f"{key}.succeeded").is_file())
        stage = result["nodes"]["0"]
        self.assertEqual(stage["argv"][-2:], [str(binary), "exchange"])
        directory = Path(stage["directory"])
        self.assertNotIn("plugin", read(directory / "network.json"))
        self.assertIn("Print: 42", (directory / "run.log").read_text())

        graph["workflow"]["nodes"]["0"]["configuration"] = {"mpi_enabled": True}
        write(self.network, graph)
        error = self.invoke("validate", self.network, success=False)
        self.assertIn("mpi_enabled", error["message"])

    def test_registry_and_materialized_program(self):
        self.invoke("register")
        registry = read(self.root / "node_types.json")
        self.assertEqual(registry["__backend"]["id"], "orchestrator")
        self.assertIn("configuration", registry["__backend"])
        self.assertIn("configure", registry["__backend"]["operations"])
        for name in ("LocalFile", "RemoteFile", "Transfer", "Selection", "Success"):
            with self.subTest(node=name):
                key = f"orchestrator::{name}"
                definition = registry[key]
                self.assertNotIn("type", definition)
                self.assertEqual(definition["display_name"], name)
                self.assertEqual(definition["palette_section"], "Orchestrator")
        self.assertTrue(registry["orchestrator::GenericFile"]["hidden"])
        for name in ("LocalFile", "RemoteFile"):
            self.assertFalse(registry[f"orchestrator::{name}"].get("hidden", False))
        self.assertTrue(registry["orchestrator::Success"]["configuration_exposable"])
        self.assertNotIn("parameters", registry["orchestrator::Success"]["configuration"])
        self.write_graph({"0": stage("Success")}, {})
        self.assertEqual(self.invoke("validate", self.network), {"valid": True})
        touch = self.root / "touch"
        result = self.invoke("run", self.network, "--touch-dir", touch)
        self.assertTrue((touch / "0.succeeded").is_file())
        directory = Path(result["nodes"]["0"]["directory"])
        self.assertEqual(read(directory / "copied.json"), {})
        self.assertEqual(
            self.invoke("outputs", result["run_id"])["outputs"], {"0": ["copied.json"]}
        )

    def test_configured_arguments_use_target_paths_and_preserve_boundaries(self):
        self.jobs = self.root.resolve() / "execution with spaces"
        settings = self.read_profile()
        settings["Hosts"]["local"] = self.host(self.jobs)
        self.write_profile(settings)
        self.jobs.mkdir()
        source = self.jobs / "settings.json"
        write(source, {"Degree": 3})
        self.write_target(
            "Flags",
            "set -eu\n"
            'test "$#" -eq 5\n'
            'test "$1" = --parameters\n'
            f'test "$2" = "{source}"\n'
            'test "$3" = --working-directory\n'
            'test "$4" = "$PWD"\n'
            'test "$5" = "literal with spaces; still one argument"\n'
            'cp "$2" copied.json\n',
            argv={
                "3": "{run_directory}",
                "0": "--parameters",
                "4": "literal with spaces; still one argument",
                "2": "--working-directory",
                "1": "{input:settings.json}",
            },
        )
        self.write_target("NoArgs", 'test "$#" -eq 0\n', argv={})
        self.write_graph({
            "0": stage("Flags"), "1": stage("NoArgs"),
            "2": file_node("settings.json", input_file=True),
        }, {"0": file_edge(2, 0, produced=False)})
        result = self.invoke("run", self.network)
        directory = Path(result["nodes"]["0"]["directory"])
        self.assertEqual(read(directory / "copied.json"), {"Degree": 3})
        self.assertEqual(len(result["nodes"]["1"]["argv"]), 1)

    def test_inline_workflow_requires_one_json_object_source(self):
        self.write_graph({"0": stage("Success")}, {})
        workflow_json = self.network.read_text(encoding="utf-8")
        self.assertEqual(self.invoke("validate", "--workflow-json", workflow_json), {"valid": True})
        for arguments, code in (
            ((), "invalid_arguments"),
            ((self.network, "--workflow-json", workflow_json), "invalid_arguments"),
            (("--workflow-json", "{"), "invalid_input"),
            (("--workflow-json", "null"), "invalid_input"),
        ):
            with self.subTest(arguments=arguments):
                error = self.invoke("validate", *arguments, success=False)
                self.assertEqual(error["code"], code)

    def test_child_orchestrator_runs_an_inline_workflow(self):
        child_profile = self.root / "child profile.json"
        child_records = self.root / "child records"
        settings = self.read_profile()
        child_settings = {
            "General": {"runs_directory": leaf(str(child_records), "[DirectoryName]", "")},
            "Hosts": {"local": self.host(self.root / "child workdir")},
            "Executables": {"Success": settings["Executables"]["Success"]},
        }
        write(child_profile, {"backend": {"id": "orchestrator"}, "configuration": child_settings})
        child_json = json.dumps({
            "workflow": {"nodes": {"0": stage("Success")}, "edges": {}},
        }, indent=2)
        child_argv = (
            COMMAND[1], "--configuration", str(child_profile), "run", "--workflow-json", child_json,
        )
        settings["Executables"]["Child"] = {
            "kind": leaf("General executable", "", ""),
            "target": leaf("local", "[Anything]", ""),
            "dependency_ports": leaf("true", "[Bool]", ""),
            "node_id": leaf("Child", "[Anything]", ""),
            "binary": leaf(COMMAND[0], "[FileName]", ""),
            "argv": {
                str(index): leaf(arg, "[Anything]", "") for index, arg in enumerate(child_argv)
            },
        }
        self.write_profile(settings)
        self.write_graph({"0": stage("Child")}, {})

        result = self.invoke("run", self.network)
        self.assertEqual(result["state"], "succeeded")
        child_run, = child_records.glob("run-*")
        self.assertEqual(
            read(child_run / "network.json")["workflow"]["nodes"]["0"]["type"],
            "orchestrator::Success",
        )

    def test_target_environment_is_passed_as_values(self):
        self.write_target("Env", 'test "$DEALIIX_TEST_VALUE" = "$1"', argv={"0": "two words; $literal"})
        config = self.read_profile()
        config["Executables"]["Env"]["environment"] = {"DEALIIX_TEST_VALUE": leaf("two words; $literal", "[Anything]", "")}
        self.write_profile(config)
        self.write_graph({"0": stage("Env")}, {})
        self.assertEqual(self.invoke("run", self.network)["state"], "succeeded")

    def test_python_script_instances_choose_their_script_arguments_and_host(self):
        scripts = self.root / "scripts"
        scripts.mkdir()
        other = self.root / "other-host"
        settings = self.read_profile()
        settings["Hosts"]["other"] = self.host(other)
        settings["Executables"]["Python"] = {
            key: leaf(value, "[Anything]", "") for key, value in {
                "kind": "General interpreter", "script_source": "Instance", "target": "local", "node_id": "Python", "display_name": "Run python script",
                "dependency_ports": "true",
                "binary": sys.executable, "script_directory": str(scripts),
            }.items()
        }
        settings["Executables"]["Python"]["environments"] = compile_tree({
            "extra": {"target": "other", "binary": sys.executable},
        })
        self.write_profile(settings)
        nodes = {}
        for index, (host, word) in enumerate((("local", "first value $literal"), ("other", "second"))):
            filename = f"script{index}.py"
            (scripts / filename).write_text(
                "import sys\nfrom pathlib import Path\n"
                f"Path('receipt').write_text({filename!r} + ': ' + sys.argv[1])\n"
            )
            nodes[str(index)] = stage("Python", configuration={
                key: leaf(value, "[Anything]", "") for key, value in {
                    "host": host, "script": filename, "arguments": json.dumps([word]),
                }.items()
            })
        self.write_graph(nodes, {})
        result = self.invoke("run", self.network)
        self.assertEqual(result["state"], "succeeded")
        for index, (directory, word) in enumerate(((self.jobs, "first value $literal"), (other, "second"))):
            receipt = directory / result["run_id"] / str(index) / "receipt"
            self.assertEqual(receipt.read_text(), f"script{index}.py: {word}")
        self.assertEqual(self.exchange("describe")["result"]["orchestrator::Python"]["display_name"],
                         "Run python script")

        nodes["0"]["configuration"]["script"]["value"] = "missing.py"
        self.write_graph(nodes, {})
        failure = self.invoke("validate", self.network, success=False)
        self.assertEqual(failure["code"], "target_error")
        self.assertEqual(failure.get("qualified_id"), "0")
        self.assertIn(str(scripts / "missing.py"), failure["message"])
        self.assertIn("execution host 'local'", failure["message"])

        (scripts / "outside.py").symlink_to(self.root / "outside.py")
        (self.root / "outside.py").touch()
        nodes["0"]["configuration"]["script"]["value"] = "outside.py"
        self.write_graph(nodes, {})
        self.assertEqual(self.invoke("validate", self.network, success=False)["code"], "invalid_configuration")

    def test_script_profile_and_instance_named_files(self):
        scripts = self.root / "scripts"
        scripts.mkdir()
        (scripts / "copy.py").write_text(
            "from pathlib import Path\nimport sys\nPath(sys.argv[2]).write_text(Path(sys.argv[1]).read_text())\n"
        )
        settings = self.read_profile()
        settings["Executables"]["Copy"] = {
            key: leaf(value, "[Anything]", "") for key, value in {
                "kind": "General interpreter", "script_source": "Instance", "target": "local", "node_id": "Copy", "binary": sys.executable,
                "script_directory": str(scripts),
            }.items()
        }
        settings["Executables"]["Copy"]["inputs"] = {"mesh": {"type": {
            "value": "file", "default_value": "file", "documentation": "Profile input",
            "editor": {"kind": "text"},
        }}}
        self.write_profile(settings)
        self.jobs.mkdir()
        (self.jobs / "input.txt").write_text("named handoff")
        registry = self.exchange("describe")["result"]
        file_type, script_type = "orchestrator::GenericFile", "orchestrator::Copy"
        def edge(source, output, target, input_):
            return {"source": {"node": source, "port": output}, "target": {"node": target, "port": input_}}
        write(self.network, {
            "version": 1, "registry": "orchestrator",
            "registries": {"orchestrator": {kind: {k: registry[kind][k] for k in ("inputs", "outputs", "dynamic_ports") if k in registry[kind]}
                                            for kind in (file_type, script_type)}},
            "workflow": {"nodes": {
                "0": {"kind": "registered", "type": file_type, "configuration": {"path": "input.txt", "input_file": True}},
                "1": {"kind": "registered", "type": script_type, "file_outputs": [{"id": "result", "port_id": "out"}],
                      "configuration": {"script": "copy.py", "arguments": json.dumps(["{inputs.mesh}", "{output:result}"])}},
                "2": {"kind": "registered", "type": file_type,
                      "configuration": {"path": "copied.txt", "input_file": False, "output_file": True, "location": "rundir"}},
            }, "edges": {"0": edge("0", "Read by", "1", "mesh"), "1": edge("1", "out", "2", "Produced by")}},
        })
        result = self.invoke("run", self.network)
        self.assertEqual(result["state"], "succeeded")
        self.assertEqual(Path(result["nodes"]["1"]["declared_outputs"]["copied.txt"]).read_text(), "named handoff")

    def test_inline_python_instances_publish_and_consume_their_own_files(self):
        settings = self.read_profile()
        settings["Executables"].update(compile_tree({"Executables": {"PythonEval": {
            "kind": "General executable", "target": "local",
            "node_id": "PythonEval",
            "binary": sys.executable,
            "instance_file_ports": True,
            "instance_argv": True,
            "argv": ["-c", "{config.code}"],
            "config": {"code": "pass"},
        }}})["Executables"])
        self.write_profile(settings)
        self.jobs.mkdir()
        contents = "x,y\n1,2\n"
        (self.jobs / "source.csv").write_text(contents)
        registry = self.exchange("describe")["result"]
        python, file = "orchestrator::PythonEval", "orchestrator::GenericFile"
        families = registry[python]["dynamic_ports"]
        self.assertEqual({side: family["binding"] for side, family in families.items()},
                         {"inputs": "alias", "outputs": "alias"})

        def inline(input_id, output_id):
            code = ("import sys\nfrom pathlib import Path\n"
                    "Path(sys.argv[2]).write_text(Path(sys.argv[1]).read_text())\n")
            arguments = json.dumps(["-c", "{config.code}", f"{{input:{input_id}}}", f"{{output:{output_id}}}"])
            return {
                "kind": "registered", "type": python, "configuration": {"code": code, "arguments": arguments},
                "file_inputs": [{"port_id": input_id, "id": input_id}],
                "file_outputs": [{"port_id": output_id, "id": output_id}],
            }

        def connection(source, output, target, input_):
            return {"source": {"node": source, "port": output},
                    "target": {"node": target, "port": input_}}

        document = {
            "version": 1, "registry": "orchestrator",
            "registries": {"orchestrator": {
                kind: {side: registry[kind][side] for side in ("inputs", "outputs", "dynamic_ports") if side in registry[kind]}
                for kind in (file, python)
            }},
            "workflow": {
                "nodes": {
                    "0": {"kind": "registered", "type": file,
                          "configuration": {"path": "source.csv", "input_file": True}},
                    "1": inline("source", "report"),
                    "2": {"kind": "registered", "type": file, "configuration": {
                        "path": "test.csv", "input_file": True, "output_file": True, "location": "rundir",
                    }},
                    "3": inline("previous", "copy"),
                    "4": {"kind": "registered", "type": file, "configuration": {
                        "path": "copied.csv", "input_file": False, "output_file": True, "location": "rundir",
                    }},
                },
                "edges": {
                    "0": connection("0", "Read by", "1", "source"),
                    "1": connection("1", "report", "2", "Produced by"),
                    "2": connection("2", "Read by", "3", "previous"),
                },
            },
        }
        with_missing_output = deepcopy(document)
        del with_missing_output["workflow"]["nodes"]["4"]
        write(self.network, with_missing_output)
        disconnected = self.invoke("validate", self.network, success=False)
        self.assertEqual(disconnected["code"], "invalid_edge")
        self.assertIn("at least 1", disconnected["message"])
        document["workflow"]["edges"]["3"] = connection("3", "copy", "4", "Produced by")
        write(self.network, document)
        result = self.invoke("run", self.network)
        self.assertEqual(result["state"], "succeeded")
        for node, name in (("1", "test.csv"), ("3", "copied.csv")):
            path = result["nodes"][node]["declared_outputs"][name]
            self.assertEqual(Path(path).read_text(), contents)

    def test_group_file_output_serves_internal_and_external_consumers(self):
        self.write_target("Emit", "printf 'data' > shared.txt\n")
        self.write_target("Read", 'cat "$1" > receipt.txt\n', argv={"0": "{input:shared.txt}"})
        registry = self.exchange("describe")["result"]
        artifact = "orchestrator::GenericFile"
        writer = "orchestrator::Emit"
        reader = "orchestrator::Read"

        def link(source, output, target, input_):
            return {"source": {"node": source, "port": output}, "target": {"node": target, "port": input_}}

        writer_node = {"kind": "registered", "type": writer,
                       "file_outputs": [{"port_id": "shared", "id": "shared"}]}
        reader_node = {"kind": "registered", "type": reader,
                       "file_inputs": [{"port_id": "shared", "id": "shared"}]}
        document = {
            "version": 1,
            "registry": "orchestrator",
            "registries": {"orchestrator": {
                type_name: {side: registry[type_name][side] for side in ("inputs", "outputs", "dynamic_ports")
                            if side in registry[type_name]}
                for type_name in (artifact, writer, reader)
            }},
            "workflow": {
                "nodes": {
                    "0": {
                        "kind": "group", "inputs": {},
                        "outputs": {"shared": {"node": "1", "port": "Read by"}},
                        "workflow": {
                            "nodes": {
                                "0": writer_node,
                                "1": {"kind": "registered", "type": artifact, "configuration": {
                                    "path": "shared.txt", "input_file": True,
                                    "output_file": True, "location": "rundir",
                                }},
                                "2": reader_node,
                            },
                            "edges": {
                                "0": link("0", "shared", "1", "Produced by"),
                                "1": link("1", "Read by", "2", "shared"),
                            },
                        },
                    },
                    "1": reader_node,
                    "2": reader_node,
                },
                "edges": {
                    "0": link("0", "shared", "1", "shared"),
                    "1": link("0", "shared", "2", "shared"),
                },
            },
        }
        write(self.network, document)
        self.assertTrue(self.invoke("validate", self.network)["valid"])
        run = self.invoke("run", self.network)
        self.assertEqual(run["state"], "succeeded")
        for node in ("0_2", "1", "2"):
            self.assertEqual((self.jobs / run["run_id"] / node / "receipt.txt").read_text(), "data")

    def test_ordered_file_inputs_across_group_boundary(self):
        names = ["left.txt", "right.txt"]
        argv = {"0": "{input:lhs}", "1": "{input:rhs}"}
        self.write_target("Join", 'cat "$1" "$2" > receipt.txt\n', argv=argv)
        profile = self.read_profile()
        profile["Executables"]["Join"]["outputs"] = {
            "receipt": {"type": leaf("file", "[Anything]", ""), "path": leaf("receipt.txt", "[Anything]", "")}
        }
        self.write_profile(profile)
        self.jobs.mkdir()
        for name in names:
            (self.jobs / name).write_text(name + "\n")
        registry = self.exchange("describe")["result"]
        file_type, reader = "orchestrator::GenericFile", "orchestrator::Join"
        self.assertEqual(list(registry[reader]["inputs"]), ["After"])
        self.assertEqual(registry[reader]["dynamic_ports"]["inputs"]["binding"], "alias")

        children = {
            "0": {
                "kind": "registered", "type": reader,
                "file_inputs": [{"port_id": key, "id": key} for key in ("lhs", "rhs")],
            },
        }
        inputs = {f"file-{i}": {"node": "0", "port": key} for i, key in enumerate(("lhs", "rhs"), 1)}
        nodes = {"2": {"kind": "group", "inputs": inputs, "outputs": {},
                       "workflow": {"nodes": children, "edges": {}}}}
        edges = {}
        for i, name in enumerate(names):
            nodes[str(i)] = {"kind": "registered", "type": file_type,
                             "configuration": {"path": name, "input_file": True, "location": "workdir"}}
            edges[str(i)] = {"source": {"node": str(i), "port": "Read by"},
                             "target": {"node": "2", "port": f"file-{i + 1}"}}
        document = {
            "version": 1, "registry": "orchestrator",
            "registries": {"orchestrator": {
                kind: {direction: registry[kind][direction] for direction in ("inputs", "outputs", "dynamic_ports") if direction in registry[kind]}
                for kind in (file_type, reader)
            }},
            "workflow": {"nodes": nodes, "edges": edges},
        }
        write(self.network, document)
        run = self.invoke("run", self.network)
        receipt = Path(run["nodes"]["2_0"]["directory"]) / "receipt.txt"
        self.assertEqual(receipt.read_text(), "left.txt\nright.txt\n")
        self.assertIn("receipt.txt", run["nodes"]["2_0"]["declared_outputs"])

        edges["0"]["target"]["port"], edges["1"]["target"]["port"] = "file-2", "file-1"
        write(self.network, document)
        swapped = self.invoke("run", self.network)
        receipt = Path(swapped["nodes"]["2_0"]["directory"]) / "receipt.txt"
        self.assertEqual(receipt.read_text(), "right.txt\nleft.txt\n")

        edges["1"]["target"]["port"] = "file-2"
        write(self.network, document)
        error = self.invoke("validate", self.network, success=False)
        self.assertEqual(error["code"], "invalid_edge")
        self.assertIn("at most 1", error["message"])

    def test_linked_parameters_use_the_child_profile_for_validation_and_execution(self):
        template = self.root / "linked-template.json"
        write(template, {"steps": 4})
        alternate = self.root / "alternate-template.json"
        write(alternate, {"steps": 9})
        active = self.exchange("describe")["result"]
        type_name = "orchestrator::LinkedParameters"
        self.assertNotIn(type_name, active)
        self.assertIn("linked_workflow_profiles", active["__backend"]["features"])
        root_profile = self.read_profile()
        child_profile = deepcopy(root_profile)
        child_profile["Default node settings"]["Parameters"] = {
            "LinkedParameters": {
                key: leaf(value, "[Anything]", "")
                for key, value in {
                    "filename": "settings.json",
                    "template": str(template),
                    "dependency_ports": "false",
                    "target": "local",
                }.items()
            }
        }
        profile_entry = {
            "node_path": ["child"],
            "document": {"backend": {"id": "orchestrator"}, "configuration": child_profile},
        }
        sibling_profile = deepcopy(profile_entry)
        sibling_profile["node_path"] = ["sibling"]
        sibling_tree = sibling_profile["document"]["configuration"]
        sibling_tree["Hosts"]["local"] = self.host(self.root / "other-execution")
        sibling_tree["Default node settings"]["Parameters"]["LinkedParameters"]["template"]["value"] = str(alternate)
        network = {
            "version": 1,
            "required_features": ["linked_workflow_profiles"],
            "registry": "orchestrator",
            "registries": {"orchestrator": {
                type_name: {
                    "inputs": {"schema": {"name": "JSON Schema", "type": "orchestrator::file"}},
                    "outputs": {"Output files": {"name": "Parameter file", "type": "orchestrator::file"}},
                },
            }},
            "workflow": {"nodes": {
                "0": {
                    "id": "child", "kind": "group", "inputs": {}, "outputs": {},
                    "workflow": {"nodes": {"0": {"kind": "registered", "type": type_name}}, "edges": {}},
                },
                "1": {
                    "id": "sibling", "kind": "group", "inputs": {}, "outputs": {},
                    "workflow": {"nodes": {"0": {"kind": "registered", "type": type_name}}, "edges": {}},
                },
            }, "edges": {}},
            "extensions": {"linked_workflow_profiles": [profile_entry, sibling_profile]},
        }
        request = {
            "network": network,
            **{key: active["__backend"][key] for key in ("registry_digest", "configuration_digest")},
        }
        validation = self.exchange("validate", **request)
        self.assertTrue(validation["result"]["valid"], validation)

        def verify(run_id, exchange, first_steps):
            for _ in range(25):
                result = exchange("status", run_id=run_id)["result"]
                if result["state"] == "succeeded":
                    break
                self.assertIn(result["state"], {"queued", "running"}, result)
                time.sleep(0.1)
            self.assertEqual(result["state"], "succeeded")
            for group, steps in (("child", first_steps), ("sibling", 9)):
                artifact = exchange("artifact", run_id=run_id, name="settings.json",
                                    node_path=[group, "0"], offset=0)["result"]
                self.assertEqual(json.loads(base64.b64decode(artifact["data"])), {"steps": steps})

        run_id = self.exchange("submit", **request)["result"]["run_id"]
        verify(run_id, self.exchange, 4)
        replay_id = self.exchange("replay", run_id=run_id)["result"]["run_id"]
        verify(replay_id, self.exchange, 4)
        self.assertEqual(self.exchange("describe")["result"], active)

        profile_entry["node_path"] = ["missing"]
        error = self.exchange("validate", **request)["error"]
        self.assertEqual(error["code"], "invalid_configuration")
        self.assertEqual(error["node_path"], ["missing"])
        profile_entry["node_path"] = ["sibling"]
        error = self.exchange("validate", **request)["error"]
        self.assertEqual(error["code"], "invalid_configuration")
        self.assertEqual(error["node_path"], ["sibling"])
        profile_entry["node_path"] = ["child"]

        unmatched = deepcopy(request)
        unmatched["network"]["workflow"]["nodes"]["2"] = {"kind": "registered", "type": type_name}
        error = self.exchange("validate", **unmatched)["error"]
        self.assertEqual(error["code"], "unknown_node")
        self.assertEqual(error["node_path"], ["2"])

        profile_entry["digest"] = "sha256:" + "0" * 64
        error = self.exchange("validate", **request)["error"]
        self.assertEqual(error["code"], "workflow_profile_mismatch")
        self.assertEqual(error["node_path"], ["child"])
        del profile_entry["digest"]

        destination = deepcopy(root_profile)
        destination["Hosts"]["local"] = self.host(self.root / "destination-execution")
        destination["Default node settings"]["Parameters"] = deepcopy(child_profile["Default node settings"]["Parameters"])
        destination["Default node settings"]["Parameters"]["LinkedParameters"]["template"]["value"] = str(alternate)
        self.write_profile(destination)
        profile_entry["document"]["portable"] = True
        parent = {"backend": {"id": "orchestrator"}, "configuration": root_profile}

        def with_parent(operation, **fields):
            return self.exchange(operation, backend_profile=parent, **fields)

        for exchange in (self.exchange, with_parent):
            discovery = exchange("describe")["result"]["__backend"]
            active_request = {**request, **{key: discovery[key] for key in ("registry_digest", "configuration_digest")}}
            run = exchange("submit", **active_request)["result"]["run_id"]
            verify(run, exchange, 9)

    def test_parameters_node_materializes_a_file_for_a_downstream_program(self):
        import yaml

        self.write_target("CopyParameters", 'cp "$1" receipt\n', argv={"0": "{input:settings.json}"})
        profile = self.read_profile()
        for suffix, template in {
            "json": '{"solver": {"steps": 4, "enabled": true, "list": [1, 2]}}',
            "yaml": 'solver:\n  steps: 4\n  enabled: true\n  list: [1, 2]\n',
            "prm": 'subsection solver\n  set steps = 4\n  set enabled = true\nend\n',
            "default": None,
        }.items():
            with self.subTest(suffix=suffix):
                filename = f"settings.{suffix if template is not None else 'json'}"
                target = {key: leaf(value, "[Anything]", "") for key, value in {
                    "target": "local", "filename": filename,
                }.items()}
                if template is not None:
                    source = self.root / f"template.{suffix}"
                    source.write_text(template)
                    target["template"] = leaf(str(source), "[Anything]", "")
                profile["Default node settings"]["Parameters"] = {"Parameters": target}
                profile["Executables"]["CopyParameters"]["argv"]["0"]["value"] = "{input:" + filename + "}"
                self.write_profile(profile)
                node = stage("Parameters", configuration={
                    "parameters": {"solver": {"steps": leaf("8", "[Integer]", "")}},
                })
                self.write_graph({
                    "0": node, "1": file_node(filename, input_file=True, output_file=True, location="rundir"),
                    "2": stage("CopyParameters"),
                }, {"0": file_edge(0, 1, produced=True), "1": file_edge(1, 2, produced=False)})
                result = self.invoke("run", self.network)
                self.assertEqual(result["state"], "succeeded")
                text = (self.jobs / result["run_id"] / "2" / "receipt").read_text()
                if suffix in {"json", "yaml"}:
                    self.assertEqual(yaml.safe_load(text), {"solver": {"steps": 8, "enabled": True, "list": [1, 2]}})
                elif suffix == "prm":
                    self.assertIn("set steps = 8", text)
                    self.assertIn("set enabled = true", text)
                else:
                    self.assertEqual(json.loads(text)["solver"]["steps"]["value"], "8")

    def test_preview_reads_the_template_on_the_file_owner(self):
        from jsonschema import Draft202012Validator

        tree = self.read_profile()
        tree["Default node settings"]["Parameters"] = {"Parameters": {"target": leaf("local", "[Anything]", "")}}
        other_root = self.root / "other"
        other_root.mkdir()
        (other_root / "template.yaml").write_text("steps: 3\nsolver:\n  enabled: true\n")
        tree["Hosts"]["other"] = self.host(other_root)
        tree["Executables"]["Success"]["target"] = leaf("other", "[Anything]", "")
        self.write_profile(tree)
        source = file_node("template.yaml", input_file=True, kind="LocalFile", target="Success")
        dest = file_node("solver.prm", output_file=True)
        dest["configuration"]["workdir_collection"] = leaf("grids", "[Anything]", "")
        def peer(node):
            return {key: node[key] for key in ("type", "configuration")}

        connections = {"inputs": {"template": [peer(source)]}, "outputs": {"Output files": [peer(dest)]}}
        from protocol import configuration_digest

        def preview():
            return self.exchange("resolve_files", target_type="orchestrator::Parameters",
                                 configuration_digest=configuration_digest(configuration(tree)),
                                 connections=connections)["result"]
        result = preview()
        self.assertEqual(result["message"], "Parameter file destination: {workdir}/grids/<run>/<stage>/solver.prm")
        self.assertEqual(result["inherited_configuration"]["parameters"]["steps"]["value"], "3")
        validator = Draft202012Validator(result["configuration_schema"])
        edited = deepcopy(result["inherited_configuration"])
        edited["parameters"]["steps"]["value"] = "8"
        edited["parameters"]["solver"]["enabled"]["value"] = "false"
        validator.validate(edited)
        edited["parameters"]["solver"]["enabled"]["value"] = "yes"
        self.assertFalse(validator.is_valid(edited))
        edited["parameters"]["solver"]["enabled"]["value"] = "false"
        edited["parameters"]["solver"]["new"] = leaf("cg", "[Anything]", "")
        self.assertFalse(validator.is_valid(edited))
        source["configuration"]["output_file"]["value"] = "true"
        deferred = preview()
        self.assertIn("execution", deferred["message"])
        self.assertNotIn("configuration_schema", deferred)
        connections["inputs"]["template"] = []
        empty = preview()
        self.assertEqual(empty["inherited_configuration"], {"parameters": {}})
        self.assertNotIn("configuration_schema", empty)
        tree["Default node settings"]["Parameters"]["Parameters"]["template"] = leaf(str(other_root / "template.yaml"), "[Anything]", "")
        self.write_profile(tree)
        self.assertEqual(preview()["configuration_schema"], result["configuration_schema"])

    def test_template_schema_uses_declared_choices_and_keeps_prm_values_as_text(self):
        from jsonschema import Draft202012Validator
        from parameter_materialization import merge_tree, parse_template, template_preview

        choice = leaf("cg", "[Selection cg|gmres ]", "Solver method")
        tree, prototype = parse_template("template.json", json.dumps({"method": choice}))
        preview = template_preview(tree, prototype, has_template=True)
        schema = Draft202012Validator(preview["configuration_schema"])
        schema.validate(preview["inherited_configuration"])
        self.assertEqual(merge_tree(tree, {"method": leaf("gmres", "[Anything]", "")}),
                         {"method": {**choice, "value": "gmres"}})
        self.assertFalse(schema.is_valid({"parameters": {"method": {"value": "direct"}}}))
        self.assertFalse(schema.is_valid({"parameters": {}}))

        tree, prototype = parse_template("template.prm", "set Tag = 123\n")
        preview = template_preview(tree, prototype, has_template=True)
        edited = preview["inherited_configuration"]
        edited["parameters"]["Tag"]["value"] = "case-A"
        Draft202012Validator(preview["configuration_schema"]).validate(edited)

    def test_parameters_publish_only_unconfigured_file_inputs(self):
        template, schema = self.root / "deck.json", self.root / "schema.json"
        write(template, {"steps": 4})
        write(schema, {"type": "object", "properties": {
            "steps": {"type": "integer", "maximum": 8, "default": 1},
            "method": {"type": "string", "default": "cg"},
        }})
        profile = self.read_profile()
        generators = profile["Default node settings"]["Parameters"] = {}
        for name, fixed in (("Neither", {}), ("Deck", {"template": str(template), "schema": ""}),
                            ("Rules", {"template": "", "schema": str(schema)}),
                            ("Both", {"template": str(template), "schema": str(schema)})):
            generators[name] = {key: leaf(value, "[Anything]", "") for key, value in {
                "target": "local", "dependency_ports": "false", **fixed,
            }.items()}
        self.write_profile(profile)
        registry = self.exchange("describe")["result"]
        for name, spec in generators.items():
            key = "orchestrator::" + name
            expected = {p for p in ("template", "schema") if not spec.get(p, {}).get("value")}
            self.assertEqual(set(registry[key]["inputs"]), expected)
            self.assertIn("Output files", registry[key]["outputs"])
            resolve = dict(target_type=key, configuration_digest=registry["__backend"]["configuration_digest"])
            preview = self.exchange("resolve_files", **resolve, connections={"inputs": {}, "outputs": {}})["result"]
            inherited = preview["inherited_configuration"]["parameters"]
            if "schema" not in expected:
                self.assertEqual(inherited["method"]["value"], "cg")
            if "template" not in expected:
                self.assertEqual(inherited["steps"]["value"], "4")
            for port in {"template", "schema"} - expected:
                node = file_node("replacement.json", input_file=True)
                peer = {k: node[k] for k in ("type", "configuration")}
                error = self.exchange("resolve_files", **resolve, connections={
                    "inputs": {port: [peer]}, "outputs": {},
                })["error"]
                self.assertEqual(error["code"], "invalid_edge")
        self.write_graph({"0": stage("Both", configuration={"parameters": {}})}, {})
        run = self.invoke("run", self.network)
        self.assertEqual(read(Path(run["nodes"]["0"]["directory"]) / "parameters.json"),
                         {"steps": 4, "method": "cg"})
        self.write_graph({"0": stage("Both", configuration={
            "parameters": {"steps": leaf("12", "[Integer]", "")},
        })}, {})
        self.assertEqual(self.invoke("validate", self.network, success=False)["code"], "invalid_parameters")

        portable = deepcopy(profile)
        generator = portable["Default node settings"]["Parameters"]["Both"]
        for port in ("template", "schema"):
            generator[port]["value"] = "/foreign/missing.json"
        restored = self.exchange("describe", backend_profile={
            "backend": {"id": "orchestrator"}, "configuration": portable, "portable": True,
        })["result"]
        self.assertEqual(restored["orchestrator::Both"]["inputs"], {})
        self.assertEqual(restored["__backend"]["configuration"]["Default node settings"]["Parameters"]["Both"],
                         generators["Both"])

    def test_parameters_accepts_a_connected_json_schema(self):
        profile = self.read_profile()
        profile["Default node settings"]["Parameters"] = {"Parameters": {"target": leaf("local", "[Anything]", "")}}
        self.write_profile(profile)
        self.jobs.mkdir()
        schema = self.jobs / "settings.schema.json"
        write(schema, {
            "type": "object",
            "$defs": {
                "Tolerance": {"type": "number", "maximum": 0.1},
            },
            "properties": {
                "scheme": {"type": "string", "enum": ["cg", "gmres"], "default": "cg"},
                "tolerance": {"$ref": "#/$defs/Tolerance", "description": "Convergence tolerance."},
                "override": {"anyOf": [{"type": "integer"}, {"type": "string"}]},
            },
            "required": ["scheme", "tolerance"],
            "additionalProperties": False,
        })
        types = "orchestrator::GenericFile", "orchestrator::Parameters"
        registry = self.exchange("describe")["result"]
        source = file_node(schema.name, input_file=True)
        connections = {"inputs": {"schema": [
            {key: source[key] for key in ("type", "configuration")}
        ]}, "outputs": {}}
        preview = self.exchange(
            "resolve_files", target_type=types[1],
            configuration_digest=registry["__backend"]["configuration_digest"],
            connections=connections,
        )["result"]
        hints = preview["inherited_configuration"]["parameters"]
        self.assertEqual(hints["scheme"]["editor"]["choices"], ["cg", "gmres"])
        self.assertEqual(hints["tolerance"]["editor"], {"kind": "number", "maximum": 0.1})
        self.assertEqual(hints["tolerance"]["documentation"], "Convergence tolerance.")
        self.assertEqual(hints["tolerance"]["value"], "")
        document = {
            "version": 1, "registry": "orchestrator",
            "registries": {"orchestrator": {
                name: {side: registry[name][side] for side in ("inputs", "outputs")}
                for name in types
            }},
            "workflow": {
                "nodes": {
                    "0": {"kind": "registered", "type": types[0],
                          "configuration": {"path": schema.name, "input_file": True, "location": "workdir"}},
                    "1": {"kind": "registered", "type": types[1],
                          "configuration": {"parameters": {"tolerance": 0.01, "override": 4}}},
                    "2": {"kind": "registered", "type": types[0],
                          "configuration": {"path": "settings.json", "input_file": False,
                                            "output_file": True, "location": "rundir"}},
                },
                "edges": {
                    "0": {"source": {"node": "0", "port": "Read by"}, "target": {"node": "1", "port": "schema"}},
                    "1": {"source": {"node": "1", "port": "Output files"},
                          "target": {"node": "2", "port": "Produced by"}},
                },
            },
        }
        write(self.network, document)
        run = self.invoke("run", self.network)
        output = Path(run["nodes"]["1"]["directory"]) / "settings.json"
        self.assertEqual(read(output), {"scheme": "cg", "tolerance": 0.01, "override": 4})
        document["workflow"]["nodes"]["1"]["configuration"]["parameters"]["tolerance"] = 0.2
        write(self.network, document)
        error = self.invoke("validate", self.network, success=False)
        self.assertEqual(error["code"], "invalid_parameters")
        self.assertIn("0.1", error["message"])

        prm = file_node("settings.prm", output_file=True, location="rundir")
        connections["outputs"]["Output files"] = [
            {key: prm[key] for key in ("type", "configuration")}
        ]
        preview = self.exchange(
            "resolve_files", target_type=types[1],
            configuration_digest=registry["__backend"]["configuration_digest"],
            connections=connections,
        )["error"]
        document["workflow"]["nodes"]["2"]["configuration"]["path"] = "settings.prm"
        write(self.network, document)
        preflight = self.invoke("validate", self.network, success=False)
        self.assertEqual(preview["code"], preflight["code"])
        self.assertEqual(preview["message"], preflight["message"])

        # A saved signature cannot re-enable a port removed by a profile change.
        profile["Default node settings"]["Parameters"]["Parameters"]["schema"] = leaf(str(schema), "[Anything]", "")
        self.write_profile(profile)
        document["workflow"]["nodes"]["2"]["configuration"]["path"] = "settings.json"
        document["workflow"]["nodes"]["1"]["configuration"]["parameters"]["tolerance"] = 0.01
        write(self.network, document)
        stale = self.invoke("validate", self.network, success=False)
        self.assertIn("schema", stale["message"].lower())

    def test_connected_template_persistent_destination_and_overwrite(self):
        profile = self.read_profile()
        profile["Default node settings"]["Parameters"] = {"Parameters": {"target": leaf("local", "[Anything]", "")}}
        self.write_profile(profile)
        self.jobs.mkdir()
        template = self.jobs / "template.yaml"
        template.write_text("steps: 3\nsolver: cg\n")
        destination = file_node("inputs/solver.json", input_file=True, output_file=True)
        self.write_target("Read", 'cp "$1" received.json', argv={"0": "{input:inputs/solver.json}"})
        nodes = {
            "0": file_node("template.yaml", input_file=True),
            "1": stage("Parameters", configuration={"parameters": {"steps": leaf("8", "[Integer]", "")}}),
            "2": destination, "3": stage("Read"),
        }
        edges = {"0": file_edge(0, 1, produced=False), "1": file_edge(1, 2, produced=True),
                 "2": file_edge(2, 3, produced=False)}
        self.write_graph(nodes, edges)
        first = self.invoke("run", self.network)
        output = self.jobs / "inputs/solver.json"
        original = {"steps": 8, "solver": "cg"}
        self.assertEqual(read(output), original)
        template.write_text("steps: 4\nsolver: gmres\n")
        failed = self.invoke("run", self.network, success=False)
        status = self.invoke("status", failed["run_id"])
        self.assertEqual(status["nodes"]["1"]["error"]["code"], "output_publish_failed")
        message = status["nodes"]["1"]["error"]["message"]
        self.assertIn(str(output), message)
        self.assertIn("if_missing", message)
        self.assertEqual(status["nodes"]["2"]["state"], "cancelled")
        self.assertEqual(status["nodes"]["2"]["error"]["code"], "not_produced")
        self.assertEqual(self.invoke("logs", failed["run_id"], "1")["logs"]["1"], message)
        self.assertEqual(read(output), original)

        destination["configuration"]["overwrite"] = leaf("true", "[Bool]", "")
        self.write_graph(nodes, edges)
        final = self.invoke("run", self.network)
        self.assertEqual(read(output), {"steps": 8, "solver": "gmres"})
        self.assertEqual(read(self.jobs / final["run_id"] / "3/received.json"), read(output))
        self.assertEqual(read(self.jobs / first["run_id"] / "1/inputs/solver.json"), original)
        self.assertIn("inputs/solver.json", self.invoke("outputs", first["run_id"])["outputs"]["1"])
        for updated, message in (
            ("solver: gmres\n", "parameter is absent"),
            ("steps: true\nsolver: gmres\n", "incompatible"),
        ):
            with self.subTest(template=updated):
                template.write_text(updated)
                error = self.invoke("validate", self.network, success=False)
                self.assertEqual(error["code"], "invalid_parameters")
                self.assertEqual(error["qualified_id"], "1")
                self.assertIn("parameters / steps", error["message"])
                self.assertIn(message, error["message"])
                self.assertEqual(read(output), {"steps": 8, "solver": "gmres"})

    def test_generated_template_used_on_execution(self):
        profile = self.read_profile()
        profile["Default node settings"]["Parameters"] = {"Parameters": {"target": leaf("local", "[Anything]", "")}}
        self.write_profile(profile)
        nodes = {
            "0": stage("Parameters", configuration={"parameters": {
                "steps": leaf("7", "[Integer]", ""), "method": leaf("direct", "[Anything]", ""),
            }}),
            "1": file_node("upstream.yaml", input_file=True, output_file=True, location="auto"),
            "2": stage("Parameters", configuration={"parameters": {"method": leaf("cg", "[Anything]", "")}}),
            "3": file_node("effective.json", output_file=True, location="auto"),
        }
        edges = {"0": file_edge(0, 1, produced=True), "1": file_edge(1, 2, produced=False),
                 "2": file_edge(2, 3, produced=True)}
        self.write_graph(nodes, edges)
        result = self.invoke("run", self.network)
        path = self.jobs / result["run_id"] / "2/effective.json"
        self.assertEqual(read(path), {"steps": 7, "method": "cg"})
        self.assertFalse((self.jobs / "effective.json").exists())
        del nodes["0"]["configuration"]["parameters"]["method"]
        self.write_graph(nodes, edges)
        self.assertEqual(self.invoke("validate", self.network), {"valid": True})
        failed = self.invoke("run", self.network, success=False)
        diagnostic = self.invoke("status", failed["run_id"])["nodes"]["2"]["error"]
        self.assertEqual(diagnostic["code"], "invalid_parameters")
        self.assertIn("parameters / method", diagnostic["message"])
        self.assertFalse((self.jobs / failed["run_id"] / "2/effective.json").exists())

    def test_publish_rolls_back_replacement_if_next_destination_conflicts(self):
        from file_artifacts import PUBLISH_FILES

        source = self.root / "new"
        source.write_text("replacement")
        old = self.root / "existing"
        old.write_text("original")
        link = self.root / "link"
        link.symlink_to(old)
        files = [[str(source), str(dest), str(self.root), True] for dest in (old, link)]
        result = subprocess.run([sys.executable, "-c", PUBLISH_FILES], input=json.dumps(files),
                                text=True, capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("non-regular file", result.stderr)
        self.assertEqual(old.read_text(), "original")
        self.assertTrue(link.is_symlink())

    def test_exposed_parameter_values_materialize_without_a_runtime_dependency(self):
        path = ["parameters", "Degree"]
        nodes = {
            str(index): stage("Parameters", configuration={"parameters": {"Degree": leaf(value, "[Integer]", "")}},
                              instance_ports={"inputs" if index == 1 else "outputs": [config_port("degree", path, "int")]})
            for index, value in enumerate(("3", "7"))
        }
        self.write_graph(nodes, {"0": {
            "source": 0, "target": 1, "source_handle": "degree", "target_handle": "degree",
        }})
        result = self.invoke("run", self.network)
        record = self.runs / result["run_id"]
        self.assertEqual(read(record / "network.json")["workflow"]["nodes"]["1"]["configuration"]["parameters"]["Degree"]["value"], "7")
        generated = Path(result["nodes"]["1"]["directory"]) / "parameters.json"
        self.assertEqual(read(generated)["Degree"]["value"], "3")
        self.assertEqual(read(record / "plan.json")["parents"]["1"], [])

    def test_root_literals_bind_to_matching_exposed_parameters(self):
        literals = [
            ("bool", "bool", "false", "true", "true"),
            ("int", "int", "0", "+003", "3"),
            ("double", "double", "0", "-1.25e-3", "-1.25e-3"),
            ("std::string", "string", "", "", ""),
            ("unsigned int", "unsigned int", "0", "4294967295", "4294967295"),
        ]
        registry = self.exchange("describe")["result"]
        parameters, ports, nodes, edges = {}, [], {}, {}
        for index, (type_name, port_type, default, supplied, _) in enumerate(literals, 1):
            definition = registry[type_name]
            self.assertEqual(definition["node_type"], "elementary_constructor")
            self.assertNotIn("arguments", definition)
            self.assertEqual(definition["inputs"], {
                "value": {"name": "value", "type": type_name, "configuration_path": ["value"]},
            })
            self.assertEqual(definition["outputs"], {"result": {"name": "result", "type": type_name}})
            self.assertEqual(definition["value"], default)
            self.assertEqual(definition["configuration"]["value"]["value"], default)
            path = ["parameters", port_type]
            parameters[port_type] = leaf("unused", "[Anything]", "")
            port_id = port_type.replace(" ", "_")
            ports.append(config_port(port_id, path, port_type))
            nodes[str(index)] = {"type": type_name, "value": supplied}
            edges[str(index)] = {
                "source": index,
                "source_output": 0,
                "target": 0,
                "target_handle": port_id,
            }
        self.assertEqual(registry["bool"]["display_name"], "bool")
        nodes["0"] = stage(
            "Parameters",
            configuration={"parameters": parameters},
            instance_ports={"inputs": ports},
        )
        self.write_graph(nodes, edges)
        result = self.invoke("run", self.network)
        self.assertEqual(result["state"], "succeeded")
        for index, value in enumerate((True, 3, -1.25e-3, "", 4294967295), 1):
            self.assertEqual(result["nodes"][str(index)], {
                "qualified_id": str(index), "state": "succeeded", "input_value": value, "port_values": {"result": value},
            })
        record = self.runs / result["run_id"]
        self.assertEqual(read(record / "plan.json")["parents"], {"0": []})
        saved = read(record / "network.json")["workflow"]["nodes"]
        self.assertEqual(saved["2"]["value"], "+003")
        written = read(Path(result["nodes"]["0"]["directory"]) / "parameters.json")
        self.assertEqual(
            {name: field["value"] for name, field in written.items()},
            {port_type: expected for _, port_type, _, _, expected in literals},
        )

        for key, invalid in (("1", "True"), ("2", "3.5"), ("3", "NaN"), ("5", "-1"), ("5", "4294967296")):
            with self.subTest(node=key, value=invalid):
                modified = {**nodes, key: {**nodes[key], "value": invalid}}
                self.write_graph(modified, edges)
                error = self.invoke("validate", self.network, success=False)
                self.assertEqual(error["code"], "invalid_parameters")
                self.assertIn("is invalid", error["message"])

        edges["1"]["source"] = 2
        self.write_graph(nodes, edges)
        error = self.invoke("validate", self.network, success=False)
        self.assertEqual(error["code"], "invalid_edge")
        self.assertIn("incompatible", error["message"])

    def test_a_saved_edge_into_a_primitive_value_port_supplies_its_input(self):
        registry = self.exchange("describe")["result"]
        header = registry["__backend"]
        signature = {field: registry["int"][field] for field in ("inputs", "outputs")}
        document = {
            "version": 1, "registry": "root", "registries": {"root": {"int": signature}},
            "workflow": {
                "nodes": {"0": {"kind": "registered", "type": "int", "id": "levels", "value": 4},
                          "1": {"kind": "registered", "type": "int", "id": "refinements", "value": 2}},
                "edges": {"0": {"source": {"node": "levels", "port": "result"},
                                "target": {"node": "refinements", "port": "value"}}},
            },
        }
        reply = self.exchange("validate", network=document, **{
            key: header[key] for key in ("configuration_digest", "registry_digest")})
        self.assertIn("result", reply, reply)
        checked = reply["result"]
        self.assertTrue(checked["valid"], checked)
        self.assertEqual(checked["nodes"]["1"]["input_value"], 4)

    def test_unsigned_value_can_be_exposed_on_a_subnetwork(self):
        registry = self.exchange("describe")["result"]
        header = registry["__backend"]
        kind = "unsigned int"
        signature = {field: registry[kind][field] for field in ("inputs", "outputs")}
        document = {
            "version": 1, "registry": "root", "registries": {"root": {kind: signature}},
            "workflow": {
                "nodes": {
                    "0": {"kind": "registered", "type": kind, "id": "levels", "value": 4294967295},
                    "1": {"kind": "group", "id": "mesh",
                          "inputs": {"refinements": {"node": "inside", "port": "value"}},
                          "outputs": {"refinements": {"node": "inside", "port": "result"}},
                          "workflow": {"nodes": {"0": {"kind": "registered", "type": kind, "id": "inside", "value": 0}},
                                       "edges": {}}},
                    "2": {"kind": "registered", "type": kind, "id": "received", "value": 0},
                },
                "edges": {
                    "0": {"source": {"node": "levels", "port": "result"},
                          "target": {"node": "mesh", "port": "refinements"}},
                    "1": {"source": {"node": "mesh", "port": "refinements"},
                          "target": {"node": "received", "port": "value"}},
                },
            },
        }
        reply = self.exchange("validate", network=document, **{
            key: header[key] for key in ("configuration_digest", "registry_digest")})
        self.assertIn("result", reply, reply)
        checked = reply["result"]
        self.assertTrue(checked["valid"], checked)
        self.assertEqual(checked["nodes"]["2"]["input_value"], 4294967295)

    def test_primitive_formulas_follow_typed_configuration_edges(self):
        def primitive(kind, value, expression):
            return {
                "type": "std::string" if kind == "string" else kind,
                "configuration": {"value": leaf(value, "[Anything]", ""),
                                  "output_value": leaf(expression, "[Anything]", "")},
            }

        def value_edge(source, target, param=None):
            return {
                "source": source, "target": target,
                "target_handle": "value",
                **({"source_handle": param}
                   if param else {"source_output": 0}),
            }

        nodes = {
            "0": stage("Parameters", configuration={"parameters": {
                "filename": leaf("ciao", "[Anything]", ""),
                "suffix": leaf("step1", "[Anything]", ""),
                "enabled": leaf("false", "[Bool]", ""),
            }}, instance_ports={"outputs": [
                config_port(param, ["parameters", param], kind)
                for param, kind in (("suffix", "string"), ("enabled", "bool"))
            ]}),
            "1": primitive("string", "fallback", "{input_node1.config.filename}_{value}.pvd"),
            "2": primitive("string", "fallback", "prefix/{value}"),
            "3": primitive("bool", "true", '{value} | {input_node1.config.filename} == "ciao"'),
            "4": primitive("int", "2", "{value}0"),
            "5": primitive("int", "3", "{value}"),
        }
        edges = {str(k): edge for k, edge in enumerate((
            value_edge(0, 1, "suffix"), value_edge(1, 2), value_edge(0, 3, "enabled"), value_edge(4, 5),
        ))}
        self.write_graph(nodes, edges)
        registry = self.exchange("describe")["result"]["__backend"]
        request = {
            "registry_digest": registry["registry_digest"],
            "configuration_digest": registry["configuration_digest"],
            "network": read(self.network),
        }
        preview = self.exchange("validate", **request)["result"]["nodes"]
        result = self.invoke("run", self.network)
        status = self.exchange("status", run_id=result["run_id"])["result"]["nodes"]
        for key, input_value, output_value in (
            ("1", "step1", "ciao_step1.pvd"), ("2", "ciao_step1.pvd", "prefix/ciao_step1.pvd"),
            ("3", False, True), ("4", 2, 20), ("5", 20, 20),
        ):
            with self.subTest(key=key):
                for response in preview, result["nodes"], status:
                    self.assertEqual(response[key]["input_value"], input_value)
                    self.assertEqual(response[key]["port_values"]["result"], output_value)
        nodes["5"]["configuration"]["output_value"]["value"] = "{value}.5"
        self.write_graph(nodes, edges)
        error = self.invoke("validate", self.network, success=False)
        self.assertEqual(error["code"], "invalid_parameters")
        self.assertEqual(error["qualified_id"], "5")

    def test_selection_binds_an_exposed_configuration_input(self):
        condition = leaf("baseline", "[Selection baseline|alternate ]", "")
        template = self.root / "template.json"
        write(template, {"Case": condition})
        config = self.read_profile()
        config["Default node settings"]["Parameters"]["Parameters"]["template"] = leaf(str(template), "[Anything]", "")
        self.write_profile(config)
        path = ["parameters", "Case"]
        nodes = {
            "0": stage("Selection", configuration={
                "options": leaf("baseline | alternate", "[Anything]", ""),
                "choice": leaf("alternate", "[Anything]", ""),
            }),
            "1": stage("Parameters", configuration={"parameters": {"Case": condition}},
                       instance_ports={"inputs": [
                           config_port("case", path, "selection", choices=["baseline", "alternate"]),
                       ]}),
        }
        edges = {"0": {
            "source": 0, "source_output": 0, "target": 1,
            "target_handle": "case",
        }}
        self.write_graph(nodes, edges)
        result = self.invoke("run", self.network)
        generated = Path(result["nodes"]["1"]["directory"]) / "parameters.json"
        self.assertEqual(read(generated)["Case"]["value"], "alternate")
        self.assertEqual(read(self.runs / result["run_id"] / "plan.json")["parents"], {"1": []})

        self.write_graph(nodes, {})
        result = self.invoke("run", self.network)
        generated = Path(result["nodes"]["1"]["directory"]) / "parameters.json"
        self.assertEqual(read(generated)["Case"]["value"], "baseline")

        nodes["0"]["configuration"]["options"]["value"] = "baseline | alternate | extra"
        self.write_graph(nodes, edges)
        self.assertEqual(self.invoke("validate", self.network, success=False)["code"], "invalid_edge")
        nodes["0"]["configuration"]["choice"]["value"] = "unknown"
        self.write_graph(nodes, edges)
        self.assertEqual(self.invoke("validate", self.network, success=False)["code"], "invalid_parameters")

    def test_group_ports_bind_to_stages_inside_nested_workflows(self):
        condition = leaf("baseline", "[Selection baseline|alternate ]", "")
        self.write_target("Success", """printf '{"Case":{"value":"%s"}}\\n' "$1" > copied.json\n""",
                          argv={"0": "{config.Case}"})

        def group(node_id, node, arguments, inputs, outputs):
            child_ids = ({a["name"]: a["port_id"] for a in node["arguments"]}
                         if "arguments" in node else {"Case": ["Case"], "result · copied.json": "result"})
            return {
                "type": "coral::Network",
                "node_type": "network",
                "arguments": [
                    {"port_id": json.dumps([node_id, child_ids.get(name, name)], separators=(",", ":")),
                     "name": name, "type": kind, "connection_type": direction}
                    for name, kind, direction in arguments
                ],
                "inputs": inputs,
                "outputs": outputs,
                "value": {
                    "backend": {"id": "orchestrator"},
                    "workflow": {"nodes": {node_id: node}, "edges": {}},
                },
            }

        profile = self.read_profile()
        profile["Executables"]["Success"]["config"] = {"Case": condition}
        profile["Executables"]["Success"]["outputs"] = {
            "result": {"type": leaf("file", "[Anything]", ""), "path": leaf("copied.json", "[Anything]", "")}
        }
        self.write_profile(profile)
        success = stage(
            "Success", configuration={"Case": condition},
            instance_ports={"inputs": [config_port("case", ["Case"], "string")]},
        )
        arguments = [
            ("After", "orchestrator::dependency", "input"),
            ("Completed", "orchestrator::dependency", "output"),
            ("result · copied.json", "orchestrator::file", "output"),
            ("Case", "std::string", "input"),
        ]
        inner = group("7", success, arguments, [0, 3], [1, 2])
        outer = group("4", inner, [arguments[index] for index in (0, 3, 1, 2)],
                      [0, 1], [2, 3])
        nodes = {
            "0": stage("Selection", configuration={
                "options": leaf("baseline | alternate", "[Anything]", ""),
                "choice": leaf("alternate", "[Anything]", ""),
            }),
            "1": outer,
            "2": file_node("copied.json", output_file=True),
        }
        edges = {
            "0": {**linkage(0, 1), "target_input": 1},
            "1": file_edge(1, 2, produced=True),
        }
        self.write_graph(nodes, edges)
        self.assertEqual(self.invoke("validate", self.network), {"valid": True})
        result = self.invoke("run", self.network)
        self.assertEqual(read(self.jobs / "copied.json")["Case"]["value"], "alternate")
        states = self.exchange("status", run_id=result["run_id"])["result"]["nodes"]
        for qid in ("1", "1_4", "1_4_7"):
            self.assertEqual(states[qid], {"qualified_id": qid, "state": "succeeded"})
        saved = read(self.runs / result["run_id"] / "network.json")
        self.assertEqual(saved["workflow"]["nodes"]["1"]["type"], "coral::Network")

        outer["arguments"][2]["name"] = "Wrong parameter"
        self.write_graph(nodes, edges)
        error = self.invoke("validate", self.network, success=False)
        self.assertEqual(error["code"], "invalid_network")
        self.assertEqual(error["qualified_id"], "1")

    def test_parent_workflow_inputs_materialize_child_parameter_files(self):
        settings = self.read_profile()
        plugin = self.root / "plugin.so"
        plugin.touch()
        settings["Executables"]["Coral"] = {
            name: leaf(value, "[Anything]", "")
            for name, value in {
                "binary": "/bin/true",
                "target": "local",
                "dependency_ports": "true",
                "node_id": "Coral",
                "kind": "V1 compatible backend", "transport": "CLI",
            }.items()
        }
        config = configuration(settings)
        template = config.targets["orchestrator::Coral"]
        self.jobs.mkdir()
        source = self.jobs / "request.json"
        write(source, {"Time": {"Initial": leaf("0.0", "[Anything]", "")}})
        native_registry = {
            "std::string": {
                "type": "std::string",
                "node_type": "elementary_constructor",
                "arguments": [{"port_id": "result", "name": "result", "type": "std::string", "connection_type": "output"}], "inputs": [], "outputs": [0], "value": "",
            }
        }
        registry = describe(config, {
            name: native_registry if target == template else {}
            for name, target in config.targets.items()
        })
        from canonical_workflow import resolve
        from public_registry import public_registry

        public = public_registry(registry)
        def signature(item):
            return {side: item[side] for side in ("inputs", "outputs")}

        stage_type = "orchestrator::Coral"
        path = ["Time", "Initial"]
        child = {"kind": "registered", "type": "std::string", "value": source.name,
                 "parameter_resource": True, "instance_ports": {"inputs": [
                     config_port("initial", path, "string"),
                 ]}}
        graph = {
            "version": 1, "registry": "root",
            "registries": {
                "root": {name: signature(public[name]) for name in ("std::string", stage_type)},
                "coral": {"std::string": signature(public[stage_type]["value"]["registry"]["std::string"])},
            },
            "workflow": {"nodes": {
                "0": {"kind": "registered", "type": "std::string", "value": "0.25"},
                "1": {"kind": "delegated", "type": stage_type, "registry": "coral",
                      "inputs": {"start": {"node": "4", "port": "initial"}},
                      "workflow": {"nodes": {"4": child}, "edges": {}}},
            }, "edges": {"0": {
                "source": {"node": "0", "port": "result"}, "target": {"node": "1", "port": "start"},
            }}},
        }
        document, _ = resolve(graph, registry)
        _, stages, dependencies, definitions, occupied, _ = plan(
            document, config, registry, None, canonical=True
        )
        files = materialize(stages["1"], definitions["1"], occupied)
        output = json.loads(files["parameter-1_4.json"])
        self.assertEqual(output["Time"]["Initial"]["value"], "0.25")
        self.assertEqual(read(source)["Time"]["Initial"]["value"], "0.0")
        self.assertEqual(dependencies, {"1": set()})
        run_graph = json.loads(files["network.json"])
        self.assertEqual(run_graph["workflow"]["nodes"]["4"]["value"], "parameter-1_4.json")
        self.assertNotIn("parameter_bindings", run_graph["workflow"]["nodes"]["4"])

        request = {"action": "prepare", "files": {
            "parameters.prm": "subsection Time\n  set Initial = 0.0\nend\n",
            "other.txt": "keep this companion file",
        }}
        write(source, request)
        files = materialize(stages["1"], definitions["1"], occupied)
        output = json.loads(files["parameter-1_4.json"])
        self.assertEqual(output["action"], "prepare")
        self.assertEqual(output["files"]["other.txt"], request["files"]["other.txt"])
        self.assertIn("set Initial = 0.25", output["files"]["parameters.prm"])
        self.assertEqual(read(source), request)

        document["workflow"]["nodes"]["0"] = {"type": "int", "value": "2"}
        with self.assertRaisesRegex(Error, "incompatible"):
            plan(document, config, registry, None, canonical=True)

    def test_named_poisson_examples_materialize_single_and_chained_resources(self):
        from instance_ports import lower_native_ports
        from parameter_files import stage_parameter_files
        from protocol import check

        examples = CLI.parents[3] / "examples"
        # The full ImmersX template is generated by the plugin. Only this leaf is edited.
        template = ("subsection ImmersX Coral Poisson\n  subsection Domain\n"
                    "    set Initial refinement = 0\n  end\nend\n")
        def load(name):
            if name == "poisson_2d.prm":
                return template
            return (examples / "parameters" / name).read_text()

        for suffix, value in (("parameter-file", 2), ("chained-parameter-files", 4)):
            with self.subTest(suffix=suffix):
                network = read(examples / "graphs" / f"immersx-poisson-2d-{suffix}.json")
                check("network", network, "invalid_network")
                self.assertEqual(network["workflow"]["edges"]["10"]["target_handle"], "initial_refinement")
                lower_native_ports(network, {})
                artifacts = {}
                stage_parameter_files(network, load, {}, artifacts, set(), {})
                self.assertIn(f"set Initial refinement = {value}", artifacts["parameter-2.prm"])
                self.assertNotIn("10", network["workflow"]["edges"])
                check("network-execution", network, "invalid_network")

    def test_delegated_coral_strings_resolve_connected_file_aliases(self):
        tree = self.read_profile()
        tree["Executables"]["Coral"] = {
            key: leaf(value, "[Anything]", "") for key, value in {
                "binary": "/bin/true", "transport": "CLI",
                "kind": "V1 compatible backend", "target": "local", "node_id": "Coral",
            }.items()
        }
        config = configuration(tree)
        key = "orchestrator::Coral"
        native = {"std::string": {
            "type": "std::string", "node_type": "elementary_constructor",
            "arguments": [{"port_id": "result", "name": "result", "type": "std::string", "connection_type": "output"}], "inputs": [], "outputs": [0], "value": "",
        }}
        registry = describe(config, {name: native if name == key else {} for name in config.targets})
        templates = registry[key]["file_references"]
        from file_preview import resolve_files
        peer = {"type": "orchestrator::LocalFile", "configuration": {"path": leaf("{workdir}/case.prm", "[Anything]", "")}}
        references = resolve_files(config, key, {
            "file_inputs": [{"id": "settings", "port_id": "keep"}], "inputs": {"keep": [peer]},
            "file_outputs": [{"id": "mesh", "port_id": "out"}], "outputs": {
                "out": [{"type": "orchestrator::LocalFile", "configuration": {"path": leaf("mesh.vtk", "[Anything]", "")}}]
            },
        })
        self.assertEqual(references["choices"], [
            {"token": "{input:settings}", "label": "Input · settings — case.prm"},
            {"token": "{output:mesh}", "label": "Output · mesh — mesh.vtk"},
        ])
        self.assertEqual(set(references["valid"]), {"{input:settings}", "{input:case.prm}", "{input_dir:case.prm}",
                                                   "{input_dir:settings}", "{output:mesh.vtk}", "{output:mesh}"})
        child = {"workflow": {"nodes": {
            "0": {"type": "std::string", "value": templates["inputs"].replace("{id}", "settings")},
            "1": {"type": "std::string", "value": templates["outputs"].replace("{id}", "mesh")},
        }, "edges": {}}}
        stage_node = {"type": key, "node_type": "network", "value": child,
                      "file_inputs": [{"id": "settings", "port_id": "keep"}],
                      "file_outputs": [{"id": "mesh", "port_id": "out"}]}
        ports = instance_file_ports(registry[key], "inputs", stage_node["file_inputs"])
        ports = instance_file_ports(ports, "outputs", stage_node["file_outputs"])
        stage_node.update({field: ports[field] for field in ("arguments", "inputs", "outputs")})
        for settings in ("case.prm", "renamed.prm"):
            self.write_graph(
                {"0": file_node(settings, input_file=True), "1": stage_node,
                 "2": file_node("mesh.vtk", output_file=True, location="rundir")},
                {"0": linkage(0, 1), "1": linkage(1, 2)},
            )
            _, stages, _, definitions, occupied, _ = plan(read(self.network), config, registry, None)
            files = materialize(stages["1"], definitions["1"], occupied)
            files, _ = resolve_references(stages["1"], files, [], "example-run")
            nodes = json.loads(files["network.json"])["workflow"]["nodes"]
            self.assertEqual(nodes["0"]["value"], str(self.jobs / settings))
            self.assertEqual(nodes["1"]["value"], str(self.jobs / "example-run" / "1" / "mesh.vtk"))

    def test_immersx_target_publishes_concrete_family_metadata(self):
        tree = self.read_profile()
        tree["Executables"]["ImmersXLocal"] = {
            key: leaf(value, "[Anything]", "")
            for key, value in {
                "binary": "/opt/coral/bin/coral", "kind": "V1 compatible backend",
                "transport": "CLI", "target": "local",
                "dependency_ports": "true",
                "node_id": "immersx::coral", "display_name": "ImmersX CORAL",
                "palette_subsection": "Local",
            }.items()
        }
        config = configuration(tree)
        child = {"__backend": {"id": "coral", "plugin": "immersx"}}
        key = "orchestrator::immersx::coral"
        discovery = {name: child if name == key else {} for name in config.targets}
        node = describe(config, discovery)[key]
        self.assertEqual(node["display_name"], "ImmersX CORAL")
        self.assertEqual(node["value"]["registry"], child)
        self.assertTrue(node["configuration_exposable"])
        self.assertEqual(node["palette_section"], "Orchestrator")
        self.assertEqual(node["palette_subsection"], "Local")

    def test_selection_binds_file_path_before_resolving_input(self):
        self.write_target("Copy", 'cp "$1" copied.txt', argv={"0": "{inputs.selected}"})
        profile = self.read_profile()
        profile["Executables"]["Copy"]["inputs"] = {"selected": {"type": leaf("file", "[Anything]", "")}}
        del profile["Executables"]["Copy"]["instance_file_ports"]
        self.write_profile(profile)
        self.jobs.mkdir()
        (self.jobs / "selected.txt").write_text("selected input")
        nodes = {
            "0": stage(
                "Selection",
                configuration={
                    "options": leaf("selected.txt|../outside", "[Anything]", ""),
                    "choice": leaf("selected.txt", "[Anything]", ""),
                },
            ),
            "1": file_node("default.txt", input_file=True, kind="LocalFile"),
            "2": stage("Copy"),
        }
        nodes["1"]["instance_ports"] = {"inputs": [config_port("path", ["path"], "string")]}
        edges = {
            "0": {
                "source": 0, "source_output": 0, "target": 1,
                "target_handle": "path",
            },
            "1": file_edge(1, 2, produced=False),
        }
        self.write_graph(nodes, edges)
        result = self.invoke("run", self.network)
        self.assertEqual(
            (Path(result["nodes"]["2"]["directory"]) / "copied.txt").read_text(),
            "selected input",
        )
        saved = read(self.runs / result["run_id"] / "network.json")
        self.assertEqual(
            saved["workflow"]["nodes"]["1"]["configuration"]["path"]["value"], "default.txt"
        )

        nodes["0"]["configuration"]["choice"]["value"] = "../outside"
        self.write_graph(nodes, edges)
        error = self.invoke("validate", self.network, success=False)
        self.assertEqual(error["code"], "invalid_file")
        self.assertIn("relative file path", error["message"])

    def test_produced_file_can_expose_its_path_to_its_producer(self):
        self.write_target("Success", """printf '{"Path":{"value":"%s"}}\\n' "$1" > copied.json\n""",
                          argv={"0": "{config.Path}"})
        profile = self.read_profile()
        profile["Executables"]["Success"]["config"] = {"Path": leaf("default.json", "[Anything]", "")}
        self.write_profile(profile)
        path = ["Path"]
        nodes = {
            "0": stage(
                "Success",
                configuration={"Path": leaf("default.json", "[Anything]", "")},
                instance_ports={"inputs": [config_port("path", path, "string")]},
            ),
            "1": file_node("copied.json", output_file=True, location="rundir", kind="LocalFile"),
        }
        nodes["1"]["instance_ports"] = {"outputs": [config_port("path", ["path"], "string")]}
        edges = {
            "0": file_edge(0, 1, produced=True),
            "1": {
                "source": 1, "target": 0,
                "source_handle": "path", "target_handle": "path",
            },
        }
        self.write_graph(nodes, edges)
        result = self.invoke("run", self.network)
        self.assertEqual(
            read(Path(result["nodes"]["0"]["directory"]) / "copied.json")["Path"]["value"],
            "copied.json",
        )
        self.assertEqual(read(self.runs / result["run_id"] / "plan.json")["parents"], {"0": []})

    def test_invalid_argument_configuration_is_rejected(self):
        for argv, message in [
            ({"1": "--flag"}, "indexed consecutively from 0"),
            ({"0": "{parameters_file}"}, "connect the parameter file to an input File port"),
        ]:
            with self.subTest(argv=argv):
                self.write_target("Invalid", "exit 0\n", argv=argv)
                error = self.invoke("register", success=False)
                self.assertEqual(error["code"], "invalid_configuration")
                self.assertIn(message, error["message"])

    def test_executable_parameter_files_are_rejected_in_the_profile(self):
        config = self.read_profile()
        for field in ("parameter_file", "parameter_template"):
            with self.subTest(field=field):
                settings = deepcopy(config)
                settings["Executables"]["Success"][field] = leaf("parameters.json", "[Anything]", "")
                self.write_profile(settings)
                error = self.invoke("register", success=False)
                self.assertEqual(error["code"], "invalid_configuration")
                self.assertIn(field, error["message"])

    def test_failed_predecessor_and_independent_branch(self):
        self.write_graph(
            {"0": stage("Failure"), "1": stage("Slow"), "2": stage("Success")},
            {"0": linkage(0, 1)},
        )
        error = self.invoke("run", self.network, success=False)
        self.assertEqual(error["code"], "run_failed")
        state = self.invoke("status", error["run_id"])
        self.assertEqual(
            [state["nodes"][k]["state"] for k in ("0", "1", "2")],
            ["failed", "cancelled", "succeeded"],
        )
        self.assertEqual(state["nodes"]["0"]["exit_code"], 3)
        blocked = self.exchange("status", run_id=error["run_id"])["result"]["nodes"]["1"]
        self.assertEqual(blocked["outcome"], "blocked")
        self.assertEqual((blocked["error"]["code"], blocked["error"]["qualified_id"]), ("dependency_failed", "0"))

    def test_nested_group_retains_the_finite_capacity_of_its_producer(self):
        from canonical_workflow import resolve
        document = read(CLI.parents[3] / "test_files/group-output-capacity.json")
        registry = {"__backend": {"id": "test"},
                    "Emit": {"type": "Emit", "inputs": [], "outputs": [0],
                             "arguments": [{"port_id": "out", "name": "out", "type": "double", "max_connections": 2}]},
                    "Sink": {"type": "Sink", "inputs": [0], "outputs": [],
                             "arguments": [{"port_id": "in", "name": "in", "type": "double"}]}}
        network, _ = resolve(document, registry)
        group = network["workflow"]["nodes"]["0"]
        self.assertEqual(group["arguments"][group["outputs"][0]]["max_connections"], 1)
        document["workflow"]["edges"]["1"] = {"source": {"node": "0", "port": "flow"},
                                            "target": {"node": "2", "port": "in"}}
        with self.assertRaisesRegex(Error, "connection limit"):
            resolve(document, registry)

    def test_conditional_and_dependent_stages_remain_visible(self):
        self.write_graph(
            {"0": stage("Failure", configuration={"run_policy": leaf("always", "[Anything]", "")},
                        run_when={"path": ["run_policy"], "equals": "if_missing"}),
             "1": stage("Failure"), "2": stage("Success")},
            {"0": linkage(0, 1)},
        )
        header = self.exchange("describe")["result"]["__backend"]
        checked = self.exchange("validate", network=read(self.network), **{
            key: header[key] for key in ("configuration_digest", "registry_digest")})
        self.assertEqual(checked["result"]["nodes"]["0"]["state"], "skipped")
        result = self.invoke("run", self.network)
        self.assertEqual(result["state"], "succeeded")
        nodes = result["nodes"]
        self.assertEqual((nodes["0"]["state"], nodes["0"]["outcome"]), ("skipped", "condition_false"))
        self.assertEqual((nodes["1"]["state"], nodes["1"]["outcome"]), ("skipped", "dependency_skipped"))
        self.assertEqual(nodes["2"]["state"], "succeeded")

    def test_cyclic_network_is_rejected_before_launch(self):
        self.write_graph(
            {"0": stage("Slow"), "1": stage("Slow")},
            {"0": linkage(0, 1), "1": linkage(1, 0)},
        )
        error = self.invoke("submit", self.network, success=False)
        self.assertEqual(error["code"], "cyclic_network")
        self.assertFalse(self.runs.exists())

    def test_required_external_input_and_optional_output(self):
        self.write_target(
            "Check", 'test "$(cat "$1")" = mesh', argv={"0": "{input:mesh.msh}"}
        )
        nodes = {
            "0": stage("Check"),
            "1": file_node("mesh.msh", input_file=True),
            "2": file_node(
                "extra.vtk", output_file=True, optional=True, location="rundir"
            ),
            "3": file_node("optional.data", input_file=True, optional=True),
        }
        self.write_graph(
            nodes,
            {
                "0": file_edge(1, 0, produced=False),
                "1": file_edge(0, 2, produced=True),
                "2": file_edge(3, 0, produced=False),
            },
        )
        error = self.invoke("validate", self.network, success=False)
        self.assertEqual(error["code"], "missing_input")
        header = self.exchange("describe")["result"]["__backend"]
        revisions = {key: header[key] for key in ("registry_digest", "configuration_digest")}
        for operation in ("validate", "submit"):
            error = self.exchange(operation, network=read(self.network), **revisions)["error"]
            self.assertEqual((error["code"], error["qualified_id"]), ("missing_input", "1"))
        self.jobs.mkdir()
        (self.jobs / "mesh.msh").write_text("mesh")
        self.assertEqual(self.invoke("validate", self.network), {"valid": True})
        result = self.invoke("run", self.network)
        self.assertEqual(result["state"], "succeeded")
        self.assertEqual(result["nodes"]["1"]["state"], "succeeded")
        self.assertNotIn("2", result["nodes"])
        self.assertNotIn("3", result["nodes"])

    def test_status_reports_checks_and_a_file_that_disappears_after_preflight(self):
        gate = self.root / "release"
        self.write_target(
            "Produce",
            'while [ ! -f "$1" ]; do sleep 0.05; done\nprintf mesh > "$2"',
            argv={"0": str(gate), "1": "{output:mesh.msh}"},
        )
        self.jobs.mkdir()
        external = self.jobs / "external.txt"
        external.write_text("original input")
        self.write_graph(
            {
                "0": stage("Produce"),
                "1": file_node("mesh.msh", input_file=True, output_file=True, location="rundir"),
                "2": stage("Success"),
                "3": file_node("external.txt", input_file=True),
                "4": stage("Selection"),
            },
            {
                "0": file_edge(0, 1, produced=True),
                "1": file_edge(1, 2, produced=False),
                "2": file_edge(3, 2, produced=False),
            },
        )
        header = self.exchange("describe")["result"]["__backend"]
        revisions = {key: header[key] for key in ("registry_digest", "configuration_digest")}
        try:
            result = self.exchange("submit", network=read(self.network), **revisions)["result"]
            run_id = result["run_id"]
            for _ in range(20):
                result = self.exchange("status", run_id=run_id)["result"]
                if result["nodes"]["1"]["state"] == "running":
                    break
                time.sleep(0.05)
            self.assertEqual(
                [result["nodes"][str(i)]["state"] for i in range(5)],
                ["running", "running", "queued", "succeeded", "succeeded"],
            )
            external.unlink()
        finally:
            gate.touch()
        for _ in range(20):
            result = self.exchange("status", run_id=run_id)["result"]
            if result["state"] == "failed":
                break
            time.sleep(0.05)
        self.assertEqual(result["state"], "failed")
        self.assertEqual(result["nodes"]["1"]["state"], "succeeded")
        self.assertEqual(result["nodes"]["3"]["state"], "failed")
        self.assertEqual(result["nodes"]["3"]["error"]["qualified_id"], "3")

    def test_input_replaced_after_planning_records_bytes_used_by_waiting_stage(self):
        started = self.root / "producer-started"
        release = self.root / "release-producer"
        self.write_target(
            "Produce",
            'touch "$1"; while [ ! -f "$2" ]; do sleep 0.05; done; printf mesh > "$3"',
            argv={"0": str(started), "1": str(release), "2": "{output:mesh.msh}"},
        )
        self.write_target(
            "Read",
            'test -s "$1" && cp "$2" "$3"',
            argv={"0": "{input:mesh.msh}", "1": "{input:external.txt}", "2": "{output:used.txt}"},
        )
        self.jobs.mkdir()
        source = self.jobs / "external.txt"
        source.write_bytes(b"available during planning")
        self.write_graph(
            {
                "0": stage("Produce"),
                "1": file_node("mesh.msh", input_file=True, output_file=True, location="rundir"),
                "2": stage("Read"),
                "3": file_node(source.name, input_file=True),
                "4": file_node("used.txt", output_file=True, location="rundir"),
            },
            {
                "0": file_edge(0, 1, produced=True),
                "1": file_edge(1, 2, produced=False),
                "2": file_edge(3, 2, produced=False),
                "3": file_edge(2, 4, produced=True),
            },
        )
        run_id = self.invoke("submit", self.network)["run_id"]
        self.addCleanup(self.invoke, "cancel", run_id)
        self.addCleanup(release.touch)
        deadline = time.monotonic() + 10
        while not started.is_file():
            self.assertLess(time.monotonic(), deadline)
            time.sleep(0.05)
        planned = self.invoke("status", run_id)["nodes"]
        self.assertEqual(planned["2"]["state"], "queued")
        self.assertEqual(planned["3"]["state"], "succeeded")

        replacement = b"used by the waiting stage"
        replacement_file = self.jobs / "replacement.txt"
        replacement_file.write_bytes(replacement)
        replacement_file.replace(source)
        release.touch()

        deadline = time.monotonic() + 10
        while True:
            result = self.invoke("status", run_id)
            if result["state"] not in {"queued", "running"}:
                break
            self.assertLess(time.monotonic(), deadline, result)
            time.sleep(0.05)
        self.assertEqual(result["state"], "succeeded", result)
        used = result["nodes"]["2"]
        expected = hashlib.sha256(replacement).hexdigest()
        self.assertEqual(used["input_hashes"][source.name], expected)
        self.assertEqual(used["output_hashes"]["used.txt"], expected)
        self.assertEqual(Path(used["declared_outputs"]["used.txt"]).read_bytes(), replacement)

    def test_concurrent_runs_require_explicit_overwrite_to_replace_claimed_output(self):
        for overwrite in (False, True):
            with self.subTest(overwrite=overwrite):
                self.jobs.mkdir(exist_ok=True)
                name = f"shared-{overwrite}.txt"
                started = self.root / f"slow-started-{overwrite}"
                release = self.root / f"release-publisher-{overwrite}"
                self.write_target(
                    "SlowPublisher",
                    'printf slow > "$1"; touch "$2"; while [ ! -f "$3" ]; do sleep 0.05; done',
                    argv={"0": f"{{output:{name}}}", "1": str(started), "2": str(release)},
                )
                self.write_target(
                    "FastPublisher", 'printf fast > "$1"', argv={"0": f"{{output:{name}}}"},
                )
                destination = file_node(name, output_file=True, location="workdir")
                if overwrite:
                    destination["configuration"]["overwrite"] = leaf("true", "[Bool]", "")
                self.write_graph({"0": stage("SlowPublisher"), "1": destination}, {"0": file_edge(0, 1, produced=True)})
                slow = self.invoke("submit", self.network)["run_id"]
                self.addCleanup(self.invoke, "cancel", slow)
                self.addCleanup(release.touch)
                try:
                    deadline = time.monotonic() + 10
                    while not started.is_file():
                        self.assertLess(time.monotonic(), deadline)
                        time.sleep(0.05)
                    self.assertFalse((self.jobs / name).exists())
                    self.write_graph(
                        {"0": stage("FastPublisher"), "1": file_node(name, output_file=True)},
                        {"0": file_edge(0, 1, produced=True)},
                    )
                    fast = self.invoke("run", self.network)
                    self.assertEqual(fast["state"], "succeeded")
                    self.assertEqual((self.jobs / name).read_bytes(), b"fast")
                finally:
                    release.touch()

                deadline = time.monotonic() + 10
                while True:
                    result = self.invoke("status", slow)
                    if result["state"] not in {"queued", "running"}:
                        break
                    self.assertLess(time.monotonic(), deadline, result)
                    time.sleep(0.05)

                node = result["nodes"]["0"]
                self.assertEqual(node["exit_code"], 0)
                self.assertEqual((Path(node["directory"]) / name).read_bytes(), b"slow")
                if overwrite:
                    self.assertEqual(result["state"], "succeeded", result)
                    self.assertEqual((self.jobs / name).read_bytes(), b"slow")
                    self.assertEqual(node["output_hashes"][name], hashlib.sha256(b"slow").hexdigest())
                else:
                    self.assertEqual(result["state"], "failed", result)
                    self.assertEqual((self.jobs / name).read_bytes(), b"fast")
                    self.assertEqual(node["error"]["code"], "output_publish_failed")
                    self.assertIn(f"{name} already exists", node["error"]["message"])
                    self.assertNotIn("declared_outputs", node)
                    public = self.exchange("status", run_id=slow)["result"]["nodes"]
                    self.assertEqual(public["1"]["outcome"], "not_produced")

                # Both outcomes retain the first successful run's own bytes.
                outputs = self.exchange("outputs", run_id=fast["run_id"])["result"]["outputs"]
                entry, = outputs["0"]
                artifact = self.exchange(
                    "artifact", run_id=fast["run_id"], qualified_id="0", name=entry["name"],
                    artifact_revision=entry["artifact_revision"], offset=0,
                )["result"]
                self.assertEqual(base64.b64decode(artifact["data"]), b"fast")

    def test_export_recorded_slurm_payload_with_ssh_and_materialized_inputs(self):
        # The two local shims exercise both quoting boundaries without a cluster.
        run = self.runs / ("run-" + "7" * 32)
        run.mkdir(parents=True)
        write(run / "state.json", {"state": "succeeded"})
        target = configuration(self.read_profile()).targets["orchestrator::Success"]
        stage = Stage("0", "0", target, {"type": "orchestrator::Success"}, {}, (True, 4, 1, "", "00:01:00"))
        write(run / "plan.json", {"stages": {"0": {"qid": "0", "outputs": {}}}, "parents": {"0": []}})
        directory = self.root / "Ada's files" / run.name / "0"
        directory.mkdir(parents=True)
        machine = Machine(target)
        remote = self.root / "fake ssh"
        remote.write_text('#!/bin/sh\nexec "$@"\n')
        remote.chmod(0o700)
        scheduler = self.root / "sbatch"
        scheduler.write_text('#!/bin/sh\nprintf "%s\\n" "$@" > flags\nexec sh job.sh\n')
        scheduler.chmod(0o700)
        payload = "$(exit 1) '$HOME' \nEOF\n" + str(directory)
        argv = ["sh", "-c", 'cat "$1" > observed', "sh", str(directory / "deck.txt")]
        start_recording(run)

        def capture(command, script):
            record_stage(run, stage, SimpleNamespace(ssh=[str(remote)]), str(directory),
                         "slurm", {"job.sh": script, "deck.txt": payload}, argv=argv, sbatch=command)

        with patch.object(machine, "call", return_value=SimpleNamespace(stdout=b"42\n")), \
                patch.object(machine, "put"):
            submit_slurm(stage, machine, str(directory), argv, ["31"], {},
                         job_name="original", on_submit=capture)
        script = export_run_bash(run)["script"]
        subprocess.run(["bash"], input=script, text=True, capture_output=True, check=True,
                       env={**os.environ, "PATH": f"{self.root}:{os.environ['PATH']}"})
        result, = directory.parent.parent.glob("replay-*/0")
        self.assertEqual((result / "observed").read_text(), payload.replace(str(directory), str(result)))
        flags = (result / "flags").read_text()
        self.assertIn("--wait", flags)
        self.assertIn("--ntasks=4", flags)
        self.assertNotIn("--hold", flags)
        self.assertNotIn("--dependency=", flags)
        self.assertNotIn("original", flags)
        self.assertFalse((directory / "observed").exists())
        (run / "inputs/0/deck.txt").write_text("changed")
        with self.assertRaises(Error):
            export_run_bash(run)

    def test_slurm_job_attributes_a_missing_input_found_after_queuing(self):
        class LocalSlurm(Machine):
            def call(self, argv, *args, **kwargs):
                if argv[0] == "sbatch":
                    return subprocess.CompletedProcess(argv, 0, stdout=b"42\n")
                return super().call(argv, *args, **kwargs)

        target = configuration(self.read_profile()).targets["orchestrator::Success"]
        stage = Stage(
            "0", "0", target, {"type": "orchestrator::Success"},
            {}, (False, 1, 1, "", ""),
            inputs={
                "optional.txt": FileBinding("1", "optional.txt", "workdir", True),
                "required.txt": FileBinding("2", "required.txt", "workdir", False),
            },
        )
        machine = LocalSlurm(target)
        inputs = {name: str(self.root / name) for name in stage.inputs}
        self.assertEqual(
            submit_slurm(stage, machine, str(self.root), ["exit", "0"], [], inputs),
            "42",
        )
        result = subprocess.run(
            ["sh", "job.sh"], cwd=self.root, capture_output=True, check=False
        )
        self.assertEqual(result.returncode, 1)
        failure = slurm_input_failure(stage, machine, str(self.root), inputs)
        self.assertEqual((failure["code"], failure["qualified_id"]), ("missing_input", "2"))

    def test_rundir_handoff_and_validation_on_every_run(self):
        self.write_target(
            "Produce", 'printf mesh > "$1"', argv={"0": "{output:files/mesh.msh}"}
        )
        consumer_dir = self.root / "separate consumer"
        self.write_target(
            "Consume",
            'test "$(cat "$1")" = mesh && test "$2" = "$(dirname -- "$1")"',
            argv={"0": "{input:files/mesh.msh}", "1": "{input_dir:files/mesh.msh}"},
        )
        config = self.read_profile()
        config["Hosts"]["consumer"] = self.host(consumer_dir)
        config["Executables"]["Consume"]["target"]["value"] = "consumer"
        self.write_profile(config)
        nodes = {
            "0": stage(
                "Produce",
                configuration={"run_policy": leaf("if_missing", "[Anything]", "")},
            ),
            "1": file_node(
                "files/mesh.msh", input_file=True, output_file=True, location="rundir"
            ),
            "2": stage("Consume"),
        }
        self.write_graph(
            nodes,
            {"0": file_edge(0, 1, produced=True), "1": file_edge(1, 2, produced=False)},
        )
        self.assertEqual(self.invoke("validate", self.network), {"valid": True})
        first = self.invoke("run", self.network)
        second = self.invoke("run", self.network)
        path = first["nodes"]["0"]["declared_outputs"]["files/mesh.msh"]
        self.assertEqual(first["nodes"]["2"]["argv"][-2:], [path, str(Path(path).parent)])
        self.assertEqual(Path(path).read_text(), "mesh")
        self.assertNotEqual(
            path, second["nodes"]["0"]["declared_outputs"]["files/mesh.msh"]
        )

    def test_missing_output_fails_an_exit_zero_stage_and_blocks_consumer(self):
        self.write_target("NoOutput", "exit 0")
        nodes = {
            "0": stage("NoOutput"),
            "1": file_node(
                "mesh.msh", input_file=True, output_file=True, location="rundir"
            ),
            "2": stage("Slow"),
            "3": stage("Success"),
        }
        self.write_graph(
            nodes,
            {"0": file_edge(0, 1, produced=True), "1": file_edge(1, 2, produced=False)},
        )
        failure = self.invoke("run", self.network, success=False)
        self.assertIn("required output was not created", failure["message"])
        self.assertIn("mesh.msh", failure["message"])
        nodes = self.invoke("status", failure["run_id"])["nodes"]
        self.assertEqual(nodes["0"]["exit_code"], 0)
        self.assertEqual(nodes["0"]["error"]["code"], "missing_output")
        self.assertEqual(nodes["1"]["state"], "failed")
        file_status = self.exchange("status", run_id=failure["run_id"])["result"]["nodes"]["1"]
        self.assertEqual(file_status["error"]["qualified_id"], "1")
        self.assertEqual(file_status["error"]["code"], "missing_output")
        self.assertEqual(nodes["2"]["state"], "cancelled")
        self.assertEqual(nodes["3"]["state"], "succeeded")

    def test_workdir_collection_reuses_complete_generations(self):
        self.write_target("Mesh", 'mkdir -p pieces; cp "$1" pieces/grid; echo pieces/grid > mesh.index',
                          argv={"0": "{input:case.txt}"})
        self.write_target("Solver", 'cd "$(dirname "$1")"; cat "$(cat mesh.index)" > "$2"',
                          argv={"0": "{input:mesh.index}", "1": "{output:result.txt}"})
        policy = {"run_policy": leaf("if_missing", "[Anything]", "")}
        mesh = file_node("mesh.index", input_file=True, output_file=True)
        mesh["configuration"]["workdir_collection"] = leaf("cache/mesh", "[Anything]", "")
        result = file_node("result.txt", output_file=True)
        result["configuration"]["workdir_collection"] = leaf("cache/solver", "[Anything]", "")
        nodes = {"0": file_node("case.txt", input_file=True), "1": stage("Mesh", configuration=policy),
                 "2": mesh, "3": stage("Solver", configuration=policy), "4": result}
        edges = {"0": file_edge(0, 1, produced=False), "1": file_edge(1, 2, produced=True),
                 "2": file_edge(2, 3, produced=False), "3": file_edge(3, 4, produced=True)}
        self.write_graph(nodes, edges)
        self.jobs.mkdir()
        source = self.jobs / "case.txt"
        def simulate(case):
            source.write_text(case)
            state = self.invoke("run", self.network)["nodes"]
            self.assertEqual(Path(state["3"]["declared_outputs"]["result.txt"]).read_text(), case)
            return state
        first = simulate("baseline")
        second = simulate("baseline")
        self.assertTrue(all(second[key]["reused"] for key in ("1", "3")))
        directory = Path(first["1"]["directory"])
        self.assertTrue(directory.is_relative_to(self.jobs / "cache/mesh"))
        self.assertEqual(second["1"]["directory"], str(directory))
        different = simulate("hypertension")
        self.assertNotEqual(different["1"]["directory"], str(directory))
        self.assertTrue(simulate("baseline")["1"]["reused"])
        (directory / "pieces/grid").unlink()
        repaired = simulate("baseline")
        self.assertFalse(repaired["1"].get("reused"))
        self.assertNotEqual(repaired["1"]["directory"], str(directory))
        self.assertEqual((Path(different["1"]["directory"]) / "pieces/grid").read_text(), "hypertension")

    def test_permanent_output_is_published_once_and_reused(self):
        self.write_target(
            "Produce", 'printf permanent > "$1"', argv={"0": "{output:mesh.msh}"}
        )
        nodes = {
            "0": stage(
                "Produce",
                configuration={"run_policy": leaf("if_missing", "[Anything]", "")},
            ),
            "1": file_node("mesh.msh", output_file=True),
        }
        edges = {"0": file_edge(0, 1, produced=True)}
        self.write_graph(nodes, edges)
        first = self.invoke("run", self.network)
        second = self.invoke("run", self.network)
        final = self.jobs / "mesh.msh"
        self.assertEqual(
            first["nodes"]["0"]["declared_outputs"], {"mesh.msh": str(final)}
        )
        self.assertEqual(
            self.invoke("outputs", second["run_id"])["outputs"], {"0": [str(final)]}
        )
        self.assertTrue(second["nodes"]["0"]["reused"])
        cached = export_run_bash(self.runs / second["run_id"])["script"]
        self.assertIn("Cache hit", cached)
        self.assertNotIn("Produce", cached)
        self.assertEqual(second["nodes"]["1"]["state"], "succeeded")

        self.write_target(
            "Produce", 'printf replacement > "$1"', argv={"0": "{output:mesh.msh}"}
        )
        self.write_graph({**nodes, "0": stage("Produce")}, edges)
        failure = self.invoke("run", self.network, success=False)
        state = self.invoke("status", failure["run_id"])
        self.assertEqual(state["nodes"]["0"]["error"]["code"], "output_publish_failed")
        message = state["nodes"]["0"]["error"]["message"]
        self.assertIn(f"mesh.msh already exists at {final}", message)
        self.assertIn("run_policy to if_missing", message)
        self.assertEqual(final.read_text(), "permanent")

    def test_reuse_requires_matching_inputs_parameters_and_output(self):
        self.write_target(
            "Produce",
            'cat "$1" > "$2"',
            argv={"0": "{input:source.txt}", "1": "{output:result.txt}"},
        )
        profile = self.read_profile()
        profile["Executables"]["Produce"]["config"] = {"setting": leaf("1", "[Integer]", "")}
        self.write_profile(profile)
        self.jobs.mkdir()
        source = self.jobs / "source.txt"
        source.write_text("original")
        result = self.jobs / "result.txt"
        nodes = {
            "0": stage(
                "Produce",
                configuration={
                    "run_policy": leaf("if_missing", "[Anything]", ""),
                    "setting": leaf("1", "[Integer]", ""),
                },
            ),
            "1": file_node("source.txt", input_file=True),
            "2": file_node("result.txt", output_file=True),
        }
        edges = {"0": file_edge(1, 0, produced=False), "1": file_edge(0, 2, produced=True)}
        self.write_graph(nodes, edges)
        header = self.exchange("describe")["result"]["__backend"]

        def verified_nodes():
            return self.exchange(
                "validate",
                network=read(self.network),
                registry_digest=header["registry_digest"],
                configuration_digest=header["configuration_digest"],
            )["result"]["nodes"]

        def rejected_reuse():
            error = self.invoke("run", self.network, success=False)
            status = self.invoke("status", error["run_id"])
            self.assertEqual(status["nodes"]["0"]["error"]["code"], "output_publish_failed")

        result.write_text("unrecorded")
        self.assertEqual(set(verified_nodes()), {"1"})
        rejected_reuse()
        result.unlink()
        first = self.invoke("run", self.network)["nodes"]["0"]
        self.assertIn("source.txt", first["input_hashes"])
        self.assertIn("result.txt", first["output_hashes"])
        self.assertEqual(verified_nodes()["0"], {
            "qualified_id": "0", "state": "succeeded", "reused": True,
        })
        self.assertTrue(self.invoke("run", self.network)["nodes"]["0"]["reused"])

        source.write_text("changed")
        self.assertEqual(set(verified_nodes()), {"1"})
        rejected_reuse()
        self.assertEqual(result.read_text(), "original")
        source.write_text("original")
        nodes["0"]["configuration"]["setting"]["value"] = "2"
        self.write_graph(nodes, edges)
        self.assertEqual(set(verified_nodes()), {"1"})
        rejected_reuse()
        nodes["0"]["configuration"]["setting"]["value"] = "1"
        self.write_graph(nodes, edges)
        result.write_text("tampered")
        self.assertEqual(set(verified_nodes()), {"1"})
        rejected_reuse()
        self.assertEqual(result.read_text(), "tampered")

    def test_validation_only_marks_verified_inputs_and_reusable_stages(self):
        self.write_target("Produce", 'cat "$1" > "$2"', argv={
            "0": "{input:source.txt}", "1": "{output:intermediate.txt}",
        })
        self.write_target("Consume", 'cat "$1" > "$2"', argv={
            "0": "{input:intermediate.txt}", "1": "{output:result.txt}",
        })
        self.jobs.mkdir()
        (self.jobs / "source.txt").write_text("original")
        policy = {"run_policy": leaf("if_missing", "[Anything]", "")}
        nodes = {
            "0": stage("Produce", configuration=policy),
            "1": file_node("source.txt", input_file=True),
            "2": file_node("intermediate.txt", input_file=True, output_file=True),
            "3": stage("Consume", configuration=policy),
            "4": file_node("result.txt", output_file=True),
            "5": file_node("optional-input.txt", input_file=True, optional=True),
            "6": file_node("optional-output.txt", output_file=True, optional=True),
            "7": {"type": "int", "value": "7"},
        }
        edges = {
            "0": file_edge(1, 0, produced=False),
            "1": file_edge(0, 2, produced=True),
            "2": file_edge(2, 3, produced=False),
            "3": file_edge(3, 4, produced=True),
            "4": file_edge(5, 3, produced=False),
            "5": file_edge(0, 6, produced=True),
        }
        self.write_graph(nodes, edges)
        header = self.exchange("describe")["result"]["__backend"]

        def verified_nodes():
            previous = set(self.runs.glob("run-*"))
            response = self.exchange(
                "validate",
                network=read(self.network),
                registry_digest=header["registry_digest"],
                configuration_digest=header["configuration_digest"],
            )
            self.assertEqual(set(self.runs.glob("run-*")), previous)
            return response["result"]["nodes"]

        self.assertEqual(set(verified_nodes()), {"1", "7"})
        self.invoke("run", self.network)
        confirmed = verified_nodes()
        self.assertEqual(set(confirmed), {"0", "1", "2", "3", "4", "7"})
        self.assertTrue(confirmed["0"]["reused"])
        self.assertTrue(confirmed["3"]["reused"])

        optional = self.jobs / "optional-input.txt"
        optional.write_text("new input")
        self.assertEqual(set(verified_nodes()), {"0", "1", "2", "5", "7"})
        optional.unlink()

        nodes["0"] = stage("Produce")
        self.write_graph(nodes, edges)
        self.assertEqual(set(verified_nodes()), {"1", "7"})

    def test_validates_file_dependencies_and_argv_bindings(self):
        self.write_graph(
            {
                "0": stage("Success"),
                "1": file_node(
                    "mesh.msh", input_file=True, output_file=True, location="rundir"
                ),
            },
            {"0": file_edge(0, 1, produced=True), "1": file_edge(1, 0, produced=False)},
        )
        error = self.invoke("validate", self.network, success=False)
        self.assertEqual(error["code"], "cyclic_network")
        self.write_target("NoBinding", "exit 0", argv={"0": "{input:mesh.msh}"})
        self.write_graph({"0": stage("NoBinding")}, {})
        error = self.invoke("validate", self.network, success=False)
        self.assertEqual(error["code"], "unbound_file")

    def test_local_transfer_can_use_a_file_only_configuration(self):
        config = self.read_profile()
        self.write_profile({"General": config["General"], "Hosts": {}, "Executables": {}})
        file_folder = self.runs / "files"
        file_folder.mkdir(parents=True)
        contents = bytes([0, 255]) + b"binary data\n"
        (file_folder / "seed file.dat").write_bytes(contents)
        self.invoke("register")
        registry = read(self.root / "node_types.json")
        for node_type in ("LocalFile", "RemoteFile", "Transfer"):
            self.assertIn(f"orchestrator::{node_type}", registry)
        self.write_graph(
            {
                "0": file_node("seed file.dat", input_file=True, kind="LocalFile"),
                "1": stage("Transfer"),
                "2": file_node(
                    "out/copy.dat",
                    output_file=True,
                    location="rundir",
                    kind="LocalFile",
                ),
            },
            {"0": linkage(0, 1), "1": linkage(1, 2)},
        )
        result = self.invoke("run", self.network)
        copied = Path(result["nodes"]["1"]["declared_outputs"]["out/copy.dat"])
        self.assertEqual(copied.read_bytes(), contents)
        self.assertEqual(result["nodes"]["1"]["commands"][0][0], "cp")
        script = export_run_bash(self.runs / result["run_id"])["script"]
        subprocess.run(["bash"], input=script, capture_output=True, check=True, text=True)
        replayed, = file_folder.glob("replay-*/1/out/copy.dat")
        self.assertEqual(replayed.read_bytes(), contents)

    def test_stream_copy_reports_failure_on_either_side(self):
        directory = self.root / "stage"
        directory.mkdir()
        copied = directory / "copied"
        reader = [
            sys.executable,
            "-c",
            "import sys; sys.stdout.write('partial'); sys.exit(7)",
        ]
        writer = [
            sys.executable,
            "-c",
            "import sys; from pathlib import Path; Path(sys.argv[1]).write_bytes(sys.stdin.buffer.read())",
            str(copied),
        ]
        self.assertEqual(stream_copy([reader, writer], directory), 7)

        reader = [sys.executable, "-c", "import time; time.sleep(60)"]
        writer = [sys.executable, "-c", "import sys; sys.exit(8)"]
        self.assertEqual(stream_copy([reader, writer], directory), 8)

    def test_transfer_rejects_missing_destination_and_legacy_file_at_its_boundary(self):
        nodes = {
            "0": file_node("source", input_file=True, kind="LocalFile"),
            "1": stage("Transfer"),
        }
        self.write_graph(nodes, {"0": linkage(0, 1)})
        error = self.invoke("validate", self.network, success=False)
        self.assertEqual(error["code"], "invalid_file")
        self.assertIn("requires one source", error["message"])
        nodes["0"] = file_node("source", input_file=True)
        nodes["2"] = file_node("out", output_file=True, kind="LocalFile")
        self.write_graph(nodes, {"0": linkage(0, 1), "1": linkage(1, 2)})
        error = self.invoke("validate", self.network, success=False)
        self.assertIn("use LocalFile or RemoteFile", error["message"])

    def test_cancel_a_detached_run(self):
        self.write_graph({"0": stage("Slow")}, {})
        result = self.invoke("submit", self.network)
        run_id = result["run_id"]
        self.addCleanup(self.invoke, "cancel", run_id)
        deadline = time.monotonic() + 10
        while self.invoke("status", run_id)["nodes"]["0"]["state"] != "running":
            self.assertLess(time.monotonic(), deadline)
            time.sleep(0.05)
        cancelled = self.exchange("cancel", run_id=run_id)["result"]
        self.assertTrue(cancelled["cancellation_requested"])
        while True:
            result = self.invoke("status", run_id)
            if result["state"] == "cancelled":
                break
            self.assertLess(time.monotonic(), deadline)
            time.sleep(0.05)
        self.assertEqual(result["nodes"]["0"]["state"], "cancelled")

    def test_cancel_after_failed_stage_preserves_blocked_dependency(self):
        started = self.root / "independent-started"
        self.write_target(
            "Independent", 'touch "$1"; exec sleep 60', argv={"0": str(started)},
        )
        self.write_graph(
            {"0": stage("Failure"), "1": stage("Success"), "2": stage("Independent")},
            {"0": linkage(0, 1)},
        )
        run_id = self.invoke("submit", self.network)["run_id"]
        self.addCleanup(self.invoke, "cancel", run_id)

        deadline = time.monotonic() + 10
        while True:
            result = self.exchange("status", run_id=run_id)["result"]
            nodes = result["nodes"]
            self.assertNotIn(result["state"], {"cancelled", "failed", "succeeded"}, result)
            if nodes["1"].get("outcome") == "blocked" and started.is_file():
                break
            self.assertLess(time.monotonic(), deadline, result)
            time.sleep(0.05)
        self.assertEqual(nodes["0"]["state"], "failed")
        self.assertEqual(nodes["2"]["state"], "running")
        blocked_error = nodes["1"]["error"]
        self.assertEqual(
            (blocked_error["code"], blocked_error["qualified_id"]),
            ("dependency_failed", "0"),
        )

        cancelled = self.exchange("cancel", run_id=run_id)["result"]
        if cancelled["state"] != "cancelled":
            self.assertTrue(cancelled["cancellation_requested"])
        deadline = time.monotonic() + 10
        while True:
            result = self.exchange("status", run_id=run_id)["result"]
            if result["state"] in {"cancelled", "failed", "succeeded"}:
                break
            self.assertLess(time.monotonic(), deadline, result)
            time.sleep(0.05)
        self.assertEqual(result["state"], "cancelled")
        nodes = result["nodes"]
        self.assertEqual(nodes["0"]["state"], "failed")
        self.assertEqual(self.invoke("status", run_id)["nodes"]["0"]["exit_code"], 3)
        self.assertEqual(nodes["1"]["outcome"], "blocked")
        self.assertEqual(nodes["1"]["error"], blocked_error)
        self.assertEqual(nodes["2"]["state"], "cancelled")
        self.assertNotEqual(nodes["2"].get("outcome"), "blocked")

    def test_pause_drains_a_running_stage_and_resume_keeps_the_run(self):
        gate = self.root / "finish"
        started = self.root / "started"
        self.write_target(
            "Barrier",
            'printf once >> "$1"; while [ ! -f "$2" ]; do sleep 0.05; done',
            argv={"0": str(started), "1": str(gate)},
        )
        self.write_graph({"0": stage("Barrier"), "1": stage("Success")}, {"0": linkage(0, 1)})
        run_id = self.invoke("submit", self.network)["run_id"]
        self.addCleanup(self.invoke, "cancel", run_id)

        deadline = time.monotonic() + 10
        while not started.is_file():
            self.assertLess(time.monotonic(), deadline)
            time.sleep(0.05)
        pause = self.exchange("pause", run_id=run_id)["result"]["scheduling"]
        self.assertEqual(pause, {"revision": 1, "state": "draining"})
        self.assertEqual(self.invoke("pause", run_id)["scheduling"]["revision"], 1)
        gate.touch()
        while True:
            snapshot = self.invoke("status", run_id)
            if snapshot["scheduling"]["state"] == "paused":
                break
            self.assertLess(time.monotonic(), deadline)
        self.assertEqual(snapshot["nodes"]["0"]["state"], "succeeded")
        self.assertEqual(snapshot["nodes"]["1"]["state"], "queued")
        self.assertFalse((self.jobs / run_id / "1").exists())

        resumed = self.exchange("resume", run_id=run_id)["result"]
        self.assertEqual(resumed["run_id"], run_id)
        while True:
            snapshot = self.invoke("status", run_id)
            if snapshot["state"] == "succeeded":
                break
            self.assertLess(time.monotonic(), deadline)
        self.assertEqual(started.read_text(), "once")
        self.assertEqual(snapshot["nodes"]["1"]["state"], "succeeded")

    def test_slurm_hold_preserves_job_id_and_leaves_existing_hold_alone(self):
        commands = []

        class Slurm:
            def call(self, argv, **kwargs):
                commands.append(argv)
                return subprocess.CompletedProcess(argv, 0)

        machine = Slurm()
        own = SlurmHold()
        sync_slurm_hold(machine, "42", "PENDING", "Dependency", "100", True, own)
        self.assertTrue(own.owned)
        self.assertFalse(own.confirmed)
        sync_slurm_hold(machine, "42", "PENDING", "JobHeldUser", "0", True, own)
        self.assertTrue(own.confirmed)
        sync_slurm_hold(machine, "42", "PENDING", "JobHeldUser", "0", False, own)
        self.assertFalse(own.owned)
        preexisting = SlurmHold()
        sync_slurm_hold(machine, "43", "PENDING", "JobHeldAdmin", "0", True, preexisting)
        self.assertTrue(preexisting.confirmed)
        sync_slurm_hold(machine, "43", "PENDING", "JobHeldAdmin", "0", False, preexisting)
        sync_slurm_hold(machine, "44", "RUNNING", "None", "100", True, SlurmHold())
        self.assertEqual(commands, [["scontrol", "hold", "42"], ["scontrol", "release", "42"]])


if __name__ == "__main__":
    unittest.main()
