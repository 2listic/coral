"""Regression cases for canonical preflight, scheduling, recovery and results."""

import base64
import json
import runpy
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from orchestrator_cli import COMMAND
from executable_ports import compile_tree
from protocol import Error, configuration, leaf, read, write

CLI = Path(__file__).resolve().parents[1] / "src/orchestrator"
BACKEND = runpy.run_path(str(CLI), run_name="hardening_tests")


def setting(value):
    return leaf(str(value), "[Anything]", "")


def node(type_name, **fields):
    return {"kind": "registered", "type": type_name, **fields}


def stage(name, **fields):
    return node(f"orchestrator::{name}", **fields)


def edge(source, output, target, input_):
    return {
        "source": {"node": str(source), "port": output},
        "target": {"node": str(target), "port": input_},
    }


def graph(nodes, edges=()):
    return {"nodes": dict(zip(map(str, range(len(nodes))), nodes)),
            "edges": dict(zip(map(str, range(len(edges))), edges))}


class HardeningTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="orchestrator-hardening-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.profile = self.root / "profile.json"
        self.records = self.root / "records"
        self.work = self.root / "work"
        self.jobs = self.root / "jobs"
        self.work.mkdir()
        self.config = {
            "General": {"runs_directory": setting(self.records)},
            "Hosts": {"local": {"connection": setting("Local"), "root": setting(self.root),
                                "directories": {"workdir": setting(self.work), "rundir": setting(self.jobs)}}},
            "Executables": {},
        }

    def executable(self, name, script="exit 0", **fields):
        binary = self.root / name
        binary.write_text(f"#!/bin/sh\n{script}\n")
        binary.chmod(0o700)
        self.config["Executables"][name] = {
            "kind": setting("General executable"), "target": setting("local"), "node_id": setting(name), "binary": setting(binary),
            "dependency_ports": setting("true"),
            **compile_tree({"Executables": {name: fields}})["Executables"][name],
        }
        write(self.profile, {"backend": {"id": "orchestrator"}, "configuration": self.config})
        return binary

    def send(self, operation, **fields):
        result = subprocess.run(
            [*COMMAND, "--configuration", self.profile, "exchange"],
            input=json.dumps({"version": 1, "operation": operation, **fields}),
            capture_output=True, check=True, text=True, timeout=20,
        )
        return json.loads(result.stdout)

    def publication(self, registry):
        return {key: registry["__backend"][key] for key in ("configuration_digest", "registry_digest")}

    def signatures(self, registry):
        return {key: {field: value for field, value in item.items()
                      if field in {"inputs", "outputs", "dynamic_ports", "file_inputs", "file_outputs"}}
                for key, item in registry.items() if not key.startswith("__")}

    def document(self, registry, nodes, edges=(), **scopes):
        return {"version": 1, "registry": "root", "registries": {"root": self.signatures(registry), **scopes},
                "workflow": graph(nodes, edges)}

    def wait_for(self, fn):
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            value = fn()
            if value:
                return value
            time.sleep(.05)
        self.fail("Timed out waiting for the test condition")

    def finished(self, run_id):
        def terminal():
            status = self.send("status", run_id=run_id)["result"]
            return status if status["state"] in {"succeeded", "failed", "cancelled"} else None
        return self.wait_for(terminal)

    def test_v1_child_receives_bound_value_without_changing_saved_fallback(self):
        self.executable("Child", kind="V1 compatible backend", transport="CLI",
                        binary=str(CLI.parents[2] / "mock/bin/coral-backend"),
                        environment={"XDG_STATE_HOME": str(self.root / "state"),
                                     "XDG_CONFIG_HOME": str(self.root / "settings")})
        registry = self.send("describe")["result"]
        child = registry["orchestrator::Child"]["value"]["registry"]
        scope = child["__backend"]["id"]
        delegated = {"kind": "delegated", "type": "orchestrator::Child", "registry": scope,
                     "inputs": {"start": {"node": "0", "port": "value"}},
                     "workflow": graph([node("int", value=2)])}
        network = self.document(registry, [node("int", value=17), delegated],
                                [edge(0, "result", 1, "start")], **{scope: self.signatures(child)})
        response = self.send("submit", network=network, **self.publication(registry))
        self.assertIn("result", response, response.get("error"))
        run = response["result"]["run_id"]
        status = self.finished(run)
        self.assertEqual(status["state"], "succeeded", status)
        actual = read(self.jobs / run / "1" / "network.json")
        self.assertEqual(str(actual["workflow"]["nodes"]["0"]["value"]), "17")
        original = read(self.records / run / "workflow.json")
        self.assertEqual(original["workflow"]["nodes"]["1"]["workflow"]["nodes"]["0"]["value"], 2)

    def rejected(self, network, registry, code, path=None):
        for operation in ("validate", "submit"):
            with self.subTest(operation=operation, code=code):
                reply = self.send(operation, network=network, **self.publication(registry))
                self.assertEqual(reply.get("error", {}).get("code"), code, reply)
                if path is not None:
                    self.assertEqual(reply["error"]["node_path"], path, reply)
        self.assertFalse(list(self.records.glob("run-*")))

    def test_examples_use_live_file_port_declarations(self):
        from backends.python.examples.mesh_scene.prepare import executable, parameters
        from protocol import describe, profile_configuration

        examples = CLI.parents[1] / "examples"
        config = profile_configuration(read(examples / "backend.config.json"))
        child = {"int": {"type": "int", "node_type": "elementary_constructor",
                         "arguments": [{"port_id": "result", "name": "result", "type": "int", "connection_type": "output"}], "inputs": [], "outputs": [0], "value": "0"}}
        registry = describe(config, {key: child if target.delegated else {}
                                     for key, target in config.targets.items()})
        prepared = BACKEND["preparation"](read(examples / "network.json"), config, registry)
        self.assertIn("parameters.prm", prepared.artifacts["1"])
        self.assertEqual(prepared.stages["3"].file_arguments, {"document": "parameters.prm"})

        field = executable(sys.executable, "Field", "populate_field.py", "mesh", "field", "field.vtk")
        self.config["Executables"]["Field"] = parameters(field)
        self.assertIn("orchestrator::Field", configuration(self.config).targets)

    def test_validate_full_graph_before_evaluating_conditions(self):
        self.executable("Stage")
        registry = self.send("describe")["result"]
        condition = {"path": ["run_policy"], "equals": "always"}
        target = stage("Stage", id="stage.with:punctuation", run_when=condition)
        doc = self.document(registry, [target])
        self.assertTrue(self.send("validate", network=doc, **self.publication(registry))["result"]["valid"])

        target["run_when"] = {**condition, "equals": "if_missing"}
        doc = self.document(registry, [node("int", value=2), target],
                            [edge(0, "result", target["id"], "After")])
        self.rejected(doc, registry, "invalid_edge", [target["id"]])

    def test_nested_unavailability_checks_structure_and_preserves_partial_reconnect(self):
        self.executable("Stage")
        offline = self.executable("Offline")
        original = self.send("describe")["result"]
        child = {"kind": "group", "id": "group.with:punctuation",
                 "workflow": graph([stage("Offline", id="offline")]),
                 "inputs": {}, "outputs": {"done": {"node": "offline", "port": "Completed"}}}
        nodes = [stage("Stage", id="independent"), child, stage("Stage", id="dependent")]
        offline.unlink()
        current = self.send("describe")["result"]
        invalid = self.document(original, nodes, [edge(child["id"], "missing", "dependent", "After")])
        self.rejected(invalid, current, "invalid_edge", [child["id"]])
        cyclic = self.document(original, [nodes[0], stage("Offline", id="offline")],
                               [edge("offline", "Completed", "offline", "After")])
        self.rejected(cyclic, current, "cyclic_network", ["offline"])

        doc = self.document(original, nodes, [edge(child["id"], "done", "dependent", "After")])
        args = {"network": doc, **self.publication(current)}
        offer = self.send("validate", **args)["error"]
        self.assertEqual(offer["code"], "partial_execution_available")
        self.assertEqual(set(map(tuple, offer["partial"]["unavailable"])),
                         {(child["id"], "offline"), ("dependent",)})
        run = self.send("submit", **args, accept_partial=offer["partial"]["token"])["result"]["run_id"]
        self.assertEqual(self.finished(run)["nodes"]["0"]["state"], "succeeded")
        nodes[0]["position"] = {"x": 40, "y": 2}
        reconnected = self.send("status", run_id=run, network=doc)["result"]
        self.assertEqual(reconnected["nodes"]["1_0"]["outcome"], "excluded")
        self.assertEqual(reconnected["nodes"]["1_0"]["node_path"], [child["id"], "offline"])
        nodes[0]["configuration"] = {"run_policy": "if_missing"}
        self.assertEqual(self.send("status", run_id=run, network=doc)["error"]["code"], "run_workflow_mismatch")

    def test_delegated_minimum_is_counted_through_transparent_group(self):
        registry_file = self.root / "native.json"
        write(registry_file, {
            "Sink": {"type": "Sink", "node_type": "void_function", "inputs": [0], "outputs": [],
                     "arguments": [{"port_id": "required", "name": "required", "type": "int", "connection_type": "input",
                                    "min_connections": 1}]},
            "int": {"type": "int", "node_type": "elementary_constructor",
                    "arguments": [{"port_id": "result", "name": "result", "type": "int", "connection_type": "output"}], "inputs": [], "outputs": [0], "value": "0"},
        })
        from public_registry import public_registry
        public = public_registry(read(registry_file))
        public["__backend"] = {"id": "fixture", "operations": ["describe", "validate", "submit", "status"],
                                "configuration_digest": "", "registry_digest": "sha256:" + "1" * 64}
        write(registry_file, {"version": 1, "operation": "describe", "result": public})
        binary = self.executable("Child",
            f"""case "$(cat)" in
               *'"operation": "validate"'*|*'"operation":"validate"'*)
                 echo '{{"version":1,"operation":"validate","result":{{"valid":true,"nodes":{{}}}}}}' ;;
               *) cat "{registry_file}" ;;
            esac""", kind="V1 compatible backend", transport="CLI")
        registry = self.send("describe")["result"]
        scope = self.signatures(registry["orchestrator::Child"]["value"]["registry"])
        group = {"kind": "group", "id": "group", "workflow": graph([node("Sink", id="leaf")]),
                 "inputs": {"required": {"node": "leaf", "port": "required"}}, "outputs": {}}
        child = {"kind": "delegated", "id": "native", "type": "orchestrator::Child", "registry": "inner",
                 "workflow": graph([group, node("int", value=7)])}
        doc = self.document(registry, [child], inner=scope)
        self.rejected(doc, registry, "invalid_edge", ["native", "group", "leaf"])
        child["run_when"] = {"path": ["run_policy"], "equals": "if_missing"}
        child["metadata"] = {"plugin": {"MPI": {"enabled": False}}}
        self.rejected(doc, registry, "invalid_edge", ["native", "group", "leaf"])
        child.pop("metadata")
        child.pop("run_when")
        child["workflow"]["edges"] = {"0": edge(1, "result", "group", "required")}
        self.assertTrue(self.send("validate", network=doc, **self.publication(registry))["result"]["valid"])
        child["file_inputs"] = [{"port_id": "wrong-family", "path": "local.txt"}]
        self.rejected(doc, registry, "incompatible_port", ["native"])
        child.pop("file_inputs")
        child["registry"] = "missing"
        self.rejected(doc, registry, "invalid_network", ["native"])
        child["registry"] = "inner"
        child["workflow"]["edges"]["0"]["target"]["port"] = "incorrect"
        self.executable("Stage")
        binary.unlink()
        latest = self.send("describe")["result"]
        with_independent = self.document(registry, [child, stage("Stage")], inner=scope)
        with_independent["registries"]["root"]["orchestrator::Stage"] = self.signatures(latest)["orchestrator::Stage"]
        self.rejected(with_independent, latest, "invalid_edge", ["native", "group"])

    def test_nested_value_field_keeps_its_editor_constraints(self):
        count = {"value": "2", "default_value": "2", "documentation": "",
                 "editor": {"kind": "integer", "minimum": 1}}
        self.executable("Stage", config={"solver": {"value": count}})
        registry = self.send("describe")["result"]
        target = stage("Stage", configuration={"solver": {"value": "0"}})
        self.rejected(self.document(registry, [target]), registry, "invalid_parameters", ["0"])

    def test_bad_editor_default_only_disables_its_target(self):
        self.executable("Good")
        self.executable("Bad", config={"count": {"value": "0", "default_value": "1",
                         "documentation": "", "editor": {"kind": "integer", "minimum": 1}}})
        registry = self.send("describe")["result"]
        self.assertIn("orchestrator::Good", registry)
        self.assertNotIn("orchestrator::Bad", registry)
        self.assertIn("count", registry["__backend"]["unavailable_targets"]["orchestrator::Bad"])

    def test_editor_descriptors_validate_nested_values_and_exposures(self):
        bounded = {"value": "2", "default_value": "2", "documentation": "",
                   "editor": {"kind": "integer", "minimum": 1, "maximum": 4}}
        selection = {"value": "CG", "default_value": "CG", "documentation": "",
                     "editor": {"kind": "selection", "choices": ["CG", "LU"]}}
        self.executable("Stage", config={"solver": {"count": bounded, "method": selection}},
                        argv=["{config.solver.count}", "{config.solver.method}"])
        registry = self.send("describe")["result"]
        target = stage("Stage", id="typed", configuration={"solver": {"count": 3, "method": "LU"}})
        doc = self.document(registry, [target])
        self.assertTrue(self.send("validate", network=doc, **self.publication(registry))["result"]["valid"])
        target["configuration"]["solver"]["count"] = 20
        self.rejected(doc, registry, "invalid_parameters", ["typed"])
        target["configuration"]["solver"].update(count=3, method="unknown")
        self.rejected(doc, registry, "invalid_parameters", ["typed"])
        target["configuration"]["solver"]["method"] = "CG"
        target["instance_ports"] = {"inputs": [
            {"port_id": "count", "name": "Count", "type": "string", "configuration_path": ["solver", "count"]},
        ]}
        self.rejected(doc, registry, "invalid_parameters", ["typed"])

    def test_named_ports_survive_a_renamed_leaf_and_export_the_effective_value(self):
        edges = [edge("input", "result", "solver", "degree"),
                 edge("solver", "degree", "output", "value")]
        for section, name in (("Mesh", "Degree"), ("Space", "Order")):
            config = {section: {name: 2}}
            self.executable("Stage", 'test "$1" = 40', config=config, argv=["{config." + section + "." + name + "}"])
            registry = self.send("describe")["result"]
            port = {"port_id": "degree", "name": name, "configuration_path": [section, name], "type": "int"}
            nodes = [
                node("int", id="input", value=4, configuration={"output_value": "{value}0"}),
                stage("Stage", id="solver", configuration=config, instance_ports={"inputs": [port], "outputs": [port]}),
                node("int", id="output", value=0),
            ]
            doc = self.document(registry, nodes, edges)
            saved = self.root / "example.network.json"
            write(saved, doc)
            args = {"network": read(saved), **self.publication(registry)}
            reply = self.send("submit", **args)
            self.assertIn("result", reply, reply)
            run = reply["result"]["run_id"]
            finished = self.finished(run)
            self.assertEqual(finished["state"], "succeeded", finished)
            self.assertEqual(finished["nodes"]["2"]["input_value"], 40)
            snapshot = read(self.records / run / "workflow.json")
            self.assertEqual(snapshot, doc)
            self.assertEqual(snapshot["workflow"]["edges"]["0"]["target"]["port"], "degree")

    def test_reject_ambiguous_named_ports_and_legacy_fields(self):
        self.executable("Stage", config={"count": 2})
        registry = self.send("describe")["result"]
        port = {"port_id": "count", "name": "Count", "type": "int", "configuration_path": ["count"]}
        for second in (port, {**port, "port_id": "count_2"}, {**port, "port_id": "After"}):
            doc = self.document(registry, [stage("Stage", instance_ports={"inputs": [port, second]})])
            self.rejected(doc, registry, "incompatible_port", ["0"])
        for field in ("configuration_exposures", "parameter_bindings"):
            legacy = {field: {"exposures": []}, "configuration": {}}
            for doc in (self.document(registry, [stage("Stage", **legacy)]),
                        {"workflow": {"nodes": {"0": {"type": "orchestrator::Stage", **legacy}}, "edges": {}}}):
                self.rejected(doc, registry, "invalid_request")

    def test_reject_legacy_defaults_and_validate_nested_settings(self):
        self.config["Parameters"] = {"Legacy": {}}
        self.executable("Stage")
        self.assertIn("error", self.send("describe"))
        self.config.pop("Parameters")
        self.config["Default node settings"] = compile_tree({
            "Parameters": {"Legacy": {}}, "Read JSON field": {"selection_choices": ["CG","LU"]},
        })
        self.executable("Stage")
        original = self.profile.read_bytes()
        registry = self.send("describe")["result"]
        header = registry["__backend"]
        tree = header["configuration"]
        self.assertNotIn("Parameters", tree)
        self.assertNotIn("json_selection_choices", tree)
        self.assertIn("orchestrator::Legacy", registry)
        nodes = tree["Default node settings"]
        self.assertEqual(json.loads(nodes["Read JSON field"]["selection_choices"]["value"]), ["CG", "LU"])
        request = {"configuration": tree, "configuration_digest": header["configuration_digest"]}
        for section, key, value in [
            ("Read JSON field", "selection_choices", '["a","a"]'),
            ("Read JSON field", "pointer", "invalid"),
            ("int", "initial_value", "1.5"),
            ("LocalFile", "target", "missing"),
        ]:
            with self.subTest(section=section, key=key):
                nodes.setdefault(section, {})[key] = setting(value)
                issues = self.send("configure", validate_only=True, **request)["result"]["problems"]
                self.assertEqual(issues[0]["path"], ["Default node settings", section, key])
                del nodes[section][key]
        self.assertEqual(self.profile.read_bytes(), original)
        nodes.update(compile_tree({
            "int": {"initial_value": 7, "output_value": "{value}0"},
            "LocalFile": {"target": "Legacy", "optional": True},
            "Transfer": {"run_policy": "if_missing"},
            "Selection": {"choices": ["LU", "CG"]},
            "Parameters": {"Legacy": {"target": "local", "run_policy": "if_missing"}},
        }))
        updated = self.send("configure", **request)["result"]
        self.assertEqual(read(self.profile)["configuration"], tree)
        self.assertEqual(updated["int"]["value"], "7")
        self.assertEqual(updated["int"]["configuration"]["output_value"]["value"], "{value}0")
        self.assertEqual(updated["orchestrator::LocalFile"]["configuration"]["target"]["value"], "Legacy")
        self.assertEqual(updated["orchestrator::RemoteFile"]["configuration"]["optional"]["value"], "false")
        self.assertEqual(updated["orchestrator::Selection"]["value"], "LU")
        for key in ("Legacy", "Transfer"):
            self.assertEqual(updated["orchestrator::" + key]["configuration"]["run_policy"]["value"], "if_missing")

    def test_palette_presets_and_bounded_values(self):
        self.config["Default node settings"] = compile_tree({
            "int": {"initial_value": 3, "minimum": 1, "maximum": 9, "units": "s",
                    "presets": {"Fast": {"initial_value": 2}}},
            "Selection": {"presets": {"Solver": {"choices": ["LU", "CG"]}}},
            "Read JSON field": {"presets": {"Solver": {"pointer": "/method", "selection_choices": ["LU", "CG"]}}},
            "LocalFile": {"enabled": False},
        })
        self.executable("Test", 'test "$1" = 2', inputs={"duration": {"type": "int"}}, argv=["{inputs.duration}"])
        registry = self.send("describe")["result"]
        self.assertTrue(registry["orchestrator::LocalFile"]["hidden"])
        self.assertEqual(registry["preset::orchestrator::Selection::Solver"]["value"], "LU")
        solver = registry["preset::orchestrator::ReadJsonSelection::Solver"]
        self.assertEqual(solver["configuration"]["pointer"]["value"], "/method")
        self.assertEqual(solver["outputs"]["Result"]["choices"], ["LU", "CG"])
        alias = "preset::int::Fast"
        self.assertEqual(registry[alias]["inputs"]["value"]["type"], "int")
        self.assertEqual(registry[alias]["configuration"]["value"]["editor"]["minimum"], 1)
        self.assertEqual(registry[alias]["overload_group"], registry["int"]["overload_group"])
        doc = self.document(registry, [node(alias), stage("Test")], [edge(0, "result", 1, "duration")])
        doc["workflow"]["nodes"]["0"]["value"] = "12"
        self.rejected(doc, registry, "invalid_parameters", ["0"])
        del doc["workflow"]["nodes"]["0"]["value"]
        run = self.send("submit", network=doc, **self.publication(registry))["result"]["run_id"]
        self.assertEqual(self.finished(run)["state"], "succeeded")

    def test_interpreter_preserves_source_text_and_fixed_flags(self):
        self.config["Executables"]["Shell"] = compile_tree({"Executables": {"Shell": {
            "kind": "General interpreter", "target": "local", "binary": "sh",
            "script_source": "Inline", "argv": [{"source": "Fixed", "argument": "-e"}],
        }}})["Executables"]["Shell"]
        write(self.profile, {"backend": {"id": "orchestrator"}, "configuration": self.config})
        registry = self.send("describe")["result"]
        code = "printf '%s' '{input:literal}' > sample"
        doc = self.document(registry, [stage("Shell", configuration={"script": code})])
        run = self.send("submit", network=doc, **self.publication(registry))["result"]["run_id"]
        self.assertEqual(self.finished(run)["state"], "succeeded")
        self.assertEqual((self.jobs / run / "0/sample").read_text(), "{input:literal}")

    def test_selection_domain_and_multiple_inputs_sharing_a_file(self):
        self.config["Default node settings"] = compile_tree({
            "Read JSON field": {"selection_choices": ["CG", "LU"], "pointer": "/method"},
        })
        self.executable("Stage", 'test "$(cat "$1")" = "$(cat "$2")" && printf %s "$3" > result',
                        inputs={"left": {"type": "file"}, "right": {"type": "file"}, "method": {"type": "selection", "choices": ["CG", "LU"]}},
                        argv=["{inputs.left}", "{inputs.right}", "{inputs.method}"])
        (self.work / "sample.txt").write_text("sample")
        registry = self.send("describe")["result"]
        selected = stage("Selection", choices=["CG"], value="CG")
        selection_port = next(iter(registry["orchestrator::Selection"]["outputs"]))
        inputs = [stage("LocalFile", configuration={"path": "sample.txt"}), selected, stage("Stage")]
        edges = [edge(0, "Read by", 2, "left"), edge(0, "Read by", 2, "right"),
                 edge(1, selection_port, 2, "method")]
        doc = self.document(registry, inputs, edges)
        selected["choices"].append("GMRES")
        self.rejected(doc, registry, "invalid_edge", ["2"])
        del selected["choices"]
        self.rejected(doc, registry, "invalid_parameters", ["1"])
        selected["choices"] = ["CG"]
        run = self.send("submit", network=doc, **self.publication(registry))["result"]["run_id"]
        self.assertEqual(self.finished(run)["state"], "succeeded")
        self.assertEqual((self.jobs / run / "2/result").read_text(), "CG")

        (self.work / "sample.txt").write_text('{"method":"LU"}')
        reader = registry["orchestrator::ReadJsonSelection"]
        self.assertEqual(reader["outputs"]["Result"]["choices"], ["CG", "LU"])
        self.assertIn("options", reader["configuration"])
        inputs[1] = stage("ReadJsonSelection")
        doc = self.document(registry, inputs, [*edges[:2], edge(0, "Read by", 1, "Input file"),
                                               edge(1, "Result", 2, "method")])
        inputs[1]["configuration"] = {"options": ["CG", "LU", "LU"]}
        rejected = self.send("validate", network=doc, **self.publication(registry))["error"]
        self.assertEqual((rejected["code"], rejected["node_path"]), ("invalid_parameters", ["1"]))
        inputs[1]["configuration"] = {"options": ["LU"]}
        run = self.send("submit", network=doc, **self.publication(registry))["result"]["run_id"]
        self.assertEqual(self.finished(run)["state"], "succeeded")
        self.assertEqual((self.jobs / run / "2/result").read_text(), "LU")

    def test_worker_death_is_terminal_and_does_not_readmit_work(self):
        self.executable("Stage", 'trap \'touch terminated; exit 0\' TERM; touch started; while :; do sleep .1; done')
        registry = self.send("describe")["result"]
        doc = self.document(registry, [stage("Stage", id="solver")])
        request = {"version": 1, "operation": "submit", "network": doc, "request_key": "worker-crash",
                   **self.publication(registry)}
        workers = []
        popen = subprocess.Popen

        def track(*args, **kwargs):
            result = popen(*args, **kwargs)
            if "_worker" in args[0]:
                workers.append(result)
            return result

        with patch.object(subprocess, "Popen", side_effect=track):
            run = BACKEND["dispatch"](request, self.profile)["run_id"]
        self.assertEqual(len(workers), 1)
        directory = self.jobs / run / "0"
        try:
            self.wait_for((directory / "started").is_file)
        finally:
            workers[0].kill()
            workers[0].wait(timeout=10)
        state = self.finished(run)
        self.assertEqual(state["state"], "failed")
        self.assertEqual(state["nodes"]["0"]["error"]["code"], "worker_lost")
        self.assertEqual(state["nodes"]["0"]["error"]["node_path"], ["solver"])
        self.wait_for((directory / "terminated").is_file)
        retried = self.send("submit", **{k: v for k, v in request.items() if k not in {"version", "operation"}})["result"]
        self.assertEqual(retried, state)
        self.assertEqual(self.send("cancel", run_id=run)["result"], state)

    def test_recovery_cancels_slurm_admission_after_lost_reply(self):
        self.executable("Stage")
        target = next(iter(configuration(read(self.profile)["configuration"]).targets.values()))
        run = BACKEND["allocate_run"](self.records)
        (run / "0").mkdir()
        (run / "worker.managed").touch()
        (run / "worker.started").touch()
        write(run / "state.json", {"run_id": run.name, "state": "running"})
        from dataclasses import asdict, replace
        write(run / "plan.json", {"stages": {"0": {"qid": "0", "target": asdict(replace(target, scheduler="slurm"))}},
                                  "evaluated": [], "groups": []})
        job_name = "dealiix-" + "a" * 32
        write(run / "0/state.json", {"qualified_id": "0", "state": "running", "slurm_job_name": job_name})
        with patch("execution.Machine.call") as invoke:
            result = BACKEND["status"](run)
            invoke.assert_called_once_with(["scancel", "--job-name", job_name])
        self.assertEqual(result["state"], "failed")
        self.assertEqual(result["nodes"]["0"]["error"]["code"], "worker_lost")

    def test_slurm_cancellation_failure_is_visible_after_reconnect(self):
        from dataclasses import replace
        from execution import Machine

        self.executable("Stage")
        config = configuration(self.config)
        registry = BACKEND["registry_for"](config)
        prepared = BACKEND["preparation"]({"workflow": graph([{"type": "orchestrator::Stage"}])},
                                          config, registry)
        task = prepared.stages["0"]
        task.target = replace(task.target, scheduler="slurm")
        run = BACKEND["new_run"](config, prepared)
        original = Machine.call
        attempts = []

        def scheduler(machine, argv, *args, **kwargs):
            if argv[0] == "scontrol":
                (run / "cancel").touch()
                return
            if argv[0] == "scancel":
                attempts.append(argv)
                if kwargs.get("required", True):
                    raise Error("target_error", "scheduler unreachable")
                return subprocess.CompletedProcess(argv, 1)
            return original(machine, argv, *args, **kwargs)

        with (patch("execution.submit_slurm", return_value="42"),
                patch.object(Machine, "call", scheduler), patch("signal.signal")):
            BACKEND["execute_run"](run)
        status = self.send("status", run_id=run.name)["result"]
        self.assertEqual(status["state"], "failed", status)
        self.assertEqual(status["error"]["code"], "slurm_cleanup_failed")
        self.assertIn("scheduler unreachable", status["nodes"]["0"]["error"]["message"])
        self.assertEqual(attempts[0], ["scancel", "42"])
        self.assertEqual(len(attempts), 2)
        self.assertEqual(self.send("cancel", run_id=run.name)["result"], status)

    def test_slurm_cleanup_matches_job_name_across_client_versions(self):
        from unittest.mock import Mock, call
        from execution import cancel_slurm_admission

        job_name = "dealiix-" + "a" * 32
        machine = Mock()
        machine.call.side_effect = [Error("target_error", "scancel: unrecognized option --job-name"), None]
        cancel_slurm_admission(machine, job_name)
        self.assertEqual(machine.call.call_args_list, [
            call(["scancel", "--job-name", job_name]), call(["scancel", "--name", job_name]),
        ])
        machine.reset_mock()
        machine.call.side_effect = Error("target_unavailable", "scheduler is unreachable")
        with self.assertRaisesRegex(Error, "scheduler is unreachable"):
            cancel_slurm_admission(machine, job_name)
        machine.call.assert_called_once()


    def test_zero_admits_all_ready_stages(self):
        hold = self.root / "hold"
        hold.touch()
        self.config["General"]["max_parallel_stages"] = setting(0)
        self.executable("Stage", f'while test -e "{hold}"; do sleep .1; done')
        registry = self.send("describe")["result"]
        doc = self.document(registry, [stage("Stage") for _ in range(10)],
                            [edge(0, "Completed", 9, "After")])
        try:
            run = self.send("submit", network=doc, **self.publication(registry))["result"]["run_id"]

            def ready():
                nodes = self.send("status", run_id=run)["result"]["nodes"]
                return nodes if sum(n["state"] == "running" for n in nodes.values()) == 9 else None

            self.assertNotEqual(self.wait_for(ready)["9"]["state"], "running")
        finally:
            hold.unlink()
        self.assertEqual(self.finished(run)["state"], "succeeded")

    def test_parallel_limit_and_retry_before_worker_claim(self):
        hold = self.root / "hold"
        hold.touch()
        self.config["General"]["max_parallel_stages"] = setting(1)
        self.executable("Stage", f'while test -e "{hold}"; do sleep .1; done')
        registry = self.send("describe")["result"]
        doc = self.document(registry, [stage("Stage") for _ in range(3)])
        key = {"network": doc, "request_key": "before-claim", **self.publication(registry)}
        workers = []

        def intercept(*args, **kwargs):
            # Simulate the launcher succeeding but exiting before recording its claim.
            if "_worker" not in args[0]:
                return original(*args, **kwargs)
            self.assertFalse(workers)
            launched = original([sys.executable, "-c", "pass"], pass_fds=kwargs["pass_fds"])
            workers.append(launched)
            return launched

        original = subprocess.Popen
        try:
            with patch.object(subprocess, "Popen", side_effect=intercept):
                first = BACKEND["dispatch"]({"operation": "submit", "version": 1, **key}, self.profile)
            workers[0].wait(timeout=10)
            run = first["run_id"]
            self.assertEqual(self.send("submit", **key)["result"]["run_id"], run)

            def at_limit():
                state = self.send("status", run_id=run)["result"]["nodes"]
                return state if any(n.get("waiting_for") == "parallel stage limit" for n in state.values()) else None

            state = self.wait_for(at_limit)
            self.assertEqual(sum(n["state"] == "running" for n in state.values()), 1)
        finally:
            hold.unlink()
        self.assertEqual(self.finished(run)["state"], "succeeded")

    def test_historical_outputs_keep_original_bytes_and_detect_snapshot_mutation(self):
        self.executable("Stage", 'printf original > history.txt',
                        outputs={"history": {"type": "file", "path": "history.txt"}})
        registry = self.send("describe")["result"]
        doc = self.document(registry, [stage("Stage", id="producer"),
            stage("LocalFile", configuration={"path": "history.txt", "input_file": False, "output_file": True,
                                              "location": "workdir"})],
            [edge("producer", "history", 1, "Produced by")])
        run = self.send("submit", network=doc, **self.publication(registry))["result"]["run_id"]
        self.assertEqual(self.finished(run)["state"], "succeeded")
        first = self.send("outputs", run_id=run)["result"]["outputs"]["0"][0]
        (self.work / "history.txt").write_text("replacement")
        listing = self.send("outputs", run_id=run)["result"]["outputs"]["0"]
        self.assertEqual(listing, [first])
        args = dict(run_id=run, node_path=["producer"], name=first["name"], offset=0)
        content = self.send("artifact", **args, artifact_revision=first["artifact_revision"])["result"]
        self.assertEqual(base64.b64decode(content["data"]), b"original")
        (self.jobs / run / "0/history.txt").write_text("mutated snapshot")
        self.assertEqual(self.send("artifact", **args)["error"]["code"], "artifact_changed")

    def test_bash_export_requires_a_complete_successful_recording(self):
        self.executable("Producer", """echo '{"number":1}'""",
                        outputs={"number": {"type": "int", "from": {"stdout_json": "/number"}}})
        registry = self.send("describe")["result"]
        doc = self.document(registry, [stage("Producer")])
        run_id = self.send("submit", network=doc, **self.publication(registry))["result"]["run_id"]
        self.assertEqual(self.finished(run_id)["state"], "succeeded")
        run = self.records / run_id
        journal = run / "commands.jsonl"
        entry = json.loads(journal.read_text())
        self.assertIn('exec "$@" > .stdout.json', entry["argv"])
        result = self.send("export_run_bash", run_id=run_id)["result"]
        self.assertEqual(result["run_id"], run_id)
        self.assertEqual(len(list(self.jobs.glob("replay-*"))), 0)
        subprocess.run(["bash"], input=result["script"], text=True, capture_output=True, check=True)
        output, = self.jobs.glob("replay-*/0/.stdout.json")
        self.assertEqual(read(output), {"number": 1})
        write(run / "state.json", {"state": "running"})
        self.assertEqual(self.send("export_run_bash", run_id=run_id)["error"]["code"], "export_unavailable")
        write(run / "state.json", {"state": "succeeded"})
        journal.write_text("")
        self.assertEqual(self.send("export_run_bash", run_id=run_id)["error"]["code"], "export_unavailable")
        journal.unlink()
        self.assertEqual(self.send("export_run_bash", run_id=run_id)["error"]["code"], "export_unavailable")

    def test_replay_reads_fresh_scalar_results_and_checks_programs_before_admission(self):
        flag = self.root / "already-ran"
        producer = self.executable(
            "Producer",
            f"""if test -f "{flag}"; then echo '{{"number":2}}'; else echo '{{"number":1}}'; fi; touch "{flag}" """,
            outputs={"number": {"type": "int", "from": {"stdout_json": "/number"}}},
        )
        self.executable("Consumer", 'printf %s "$1" > observed', inputs={"number": {"type": "int"}},
                        argv=["{inputs.number}"])
        registry = self.send("describe")["result"]
        doc = self.document(registry, [stage("Producer"), stage("Consumer")],
                            [edge(0, "number", 1, "number")])
        original = self.send("submit", network=doc, **self.publication(registry))["result"]["run_id"]
        self.assertEqual(self.finished(original)["state"], "succeeded")
        self.assertEqual((self.jobs / original / "1/observed").read_text(), "1")
        replay = self.send("replay", run_id=original)["result"]["run_id"]
        self.assertEqual(self.finished(replay)["state"], "succeeded")
        self.assertEqual((self.jobs / replay / "1/observed").read_text(), "2")
        manifest = self.records / original / "plan.json"
        plan = read(manifest)
        manifest.write_text("{ malformed")
        self.assertEqual(self.send("replay", run_id=original)["error"]["code"], "replay_unavailable")
        changed = read(self.records / replay / "plan.json")
        changed["stages"]["1"]["target"]["argv"] = ["other-input"]
        write(manifest, changed)
        error = self.send("replay", run_id=original)["error"]
        self.assertEqual((error["code"], error["node_path"]), ("replay_unavailable", ["1"]))
        write(manifest, plan)
        producer.write_text("#!/bin/sh\nexit 1\n")
        before = set(self.records.glob("run-*"))
        error = self.send("replay", run_id=original)["error"]
        self.assertEqual(error["code"], "replay_unavailable")
        self.assertEqual(error["node_path"], ["0"])
        self.assertEqual(set(self.records.glob("run-*")), before)


    def test_log_pages_respect_utf8_byte_budget_and_cursor(self):
        self.executable("Stage", 'printf "\\377\\377\\377"; printf "é🙂end"')
        registry = self.send("describe")["result"]
        run = self.send("submit", network=self.document(registry, [stage("Stage")]),
                        **self.publication(registry))["result"]["run_id"]
        self.assertEqual(self.finished(run)["state"], "succeeded")
        lines, previous = [], None
        for _ in range(12):
            args = {"cursor": previous} if previous is not None else {}
            page = self.send("logs", run_id=run, limit=4, **args)["result"]
            self.assertLessEqual(sum(len(text.encode()) for text in page["logs"].values()), 4)
            lines.extend(page["logs"].values())
            cursor = page["next_cursor"]
            if cursor is None:
                break
            self.assertNotEqual(cursor, previous)
            previous = cursor
        else:
            self.fail("Logs never reached the end")
        self.assertEqual("".join(lines), "���é🙂end")

    def test_cache_distinguishes_named_input_bindings(self):
        self.executable("Join", 'cat "$1" "$2" > "$3"',
                        inputs={"left": {"type": "file"}, "right": {"type": "file"}},
                        outputs={"joined": {"type": "file", "path": "result.txt"}},
                        argv=["{inputs.left}", "{inputs.right}", "{outputs.joined}"])
        registry = self.send("describe")["result"]
        for name in ("a", "b"):
            (self.work / name).write_text(name)
        nodes = [stage("LocalFile", configuration={"path": name}) for name in ("a", "b")]
        nodes += [stage("Join", configuration={"run_policy": "if_missing"}),
                  stage("LocalFile", configuration={"path": "result.txt", "input_file": False,
                                                    "output_file": True, "overwrite": True})]
        for order, expected in (("01", "ab"), ("10", "ba"), ("10", "ba")):
            doc = self.document(registry, nodes, [
                edge(order[0], "Read by", 2, "left"), edge(order[1], "Read by", 2, "right"),
                edge(2, "joined", 3, "Produced by")])
            args = {"network": doc, **self.publication(registry)}
            preview = self.send("validate", **args)["result"]["nodes"]
            run = self.send("submit", **args)["result"]["run_id"]
            state = self.finished(run)
            self.assertEqual(state["state"], "succeeded", state)
            self.assertEqual((self.work / "result.txt").read_text(), expected)
            self.assertEqual("2" in preview, state["nodes"]["2"].get("reused", False))
        self.assertTrue(state["nodes"]["2"]["reused"])

    def test_condition_prunes_only_unused_inputs(self):
        self.executable("Read", 'cat "$1"', inputs={"data": {"type": "file"}}, argv=["{inputs.data}"])
        self.executable("Independent")
        registry = self.send("describe")["result"]
        skip = {"path": ["run_policy"], "equals": "if_missing"}
        source = stage("LocalFile", configuration={"path": "unused.txt"})
        nodes = [source, stage("Read", run_when=skip), stage("Independent")]
        edges = [edge(0, "Read by", 1, "data")]
        doc = self.document(registry, nodes, edges)
        args = {"network": doc, **self.publication(registry)}
        checked = self.send("validate", **args)
        self.assertIn("result", checked, checked)
        run = self.send("submit", **args)["result"]["run_id"]
        state = self.finished(run)
        self.assertEqual(state["nodes"]["1"]["outcome"], "condition_false")
        self.assertEqual(state["nodes"]["2"]["state"], "succeeded")
        nodes.append(stage("Read"))
        doc = self.document(registry, nodes, [*edges, edge(0, "Read by", 3, "data")])
        self.assertEqual(self.send("validate", network=doc, **self.publication(registry))["error"]["code"],
                         "missing_input")

    def test_group_can_share_an_unlimited_input(self):
        self.executable("Stage")
        registry = self.send("describe")["result"]
        child = {"kind": "group", "workflow": graph([stage("Stage"), stage("Stage")],
                                                     [edge(0, "Completed", 1, "After")]),
                 "inputs": {"start": {"node": "1", "port": "After"}}, "outputs": {}}
        doc = self.document(registry, [stage("Stage"), child], [edge(0, "Completed", 1, "start")])
        reply = self.send("validate", network=doc, **self.publication(registry))
        self.assertIn("result", reply, reply)

    def test_preflight_and_process_errors_identify_the_stage_inside_a_group(self):
        def grouped():
            return {"kind": "group", "id": "outer.group", "inputs": {}, "outputs": {},
                    "workflow": graph([stage("Stage", id="solver:4")])}

        self.executable("Stage", argv=["{input:missing}"])
        registry = self.send("describe")["result"]
        path = ["outer.group", "solver:4"]
        self.rejected(self.document(registry, [grouped()]), registry, "unbound_file", path)
        self.executable("Stage", "exit 4")
        registry = self.send("describe")["result"]
        run = self.send("submit", network=self.document(registry, [grouped()]),
                        **self.publication(registry))["result"]["run_id"]
        state = self.finished(run)
        for key in ("0", "0_0"):
            error = state["nodes"][key]["error"]
            self.assertEqual((error["code"], error["node_path"]), ("process_failed", path))

    def test_configuration_error_names_logical_node(self):
        self.executable("Stage")
        registry = self.send("describe")["result"]
        target = stage("Stage", id="stage:with.dots", configuration={"unknown": 3})
        self.rejected(self.document(registry, [target]), registry, "invalid_configuration", [target["id"]])


if __name__ == "__main__":
    unittest.main()
