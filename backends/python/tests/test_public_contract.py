"""Exercise the same public exchange scenarios with both reference services."""

from concurrent.futures import ThreadPoolExecutor
import json
import shutil
import subprocess
import tempfile
import time
import unittest
from pathlib import Path

from orchestrator_cli import COMMAND
from protocol import leaf, write

ROOT = Path(__file__).resolve().parents[3]


def parameters(data):
    return {
        key: parameters(value) if isinstance(value, dict) else leaf(value, "[Anything]", "")
        for key, value in data.items()
    }


def edge(source, target, output=0, input_=0):
    return dict(source=source, target=target, source_output=output, target_input=input_)


class PublicContractTest(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "The public mock requires Node.js")
    def test_graph_connection_and_run_contract(self):
        for backend in ("mock", "orchestrator"):
            with self.subTest(backend=backend), tempfile.TemporaryDirectory() as tmp:
                directory = Path(tmp)
                profile = directory / "backend.json"
                if backend == "mock":
                    command = ["node", str(ROOT / "backends/mock/src/backend.cjs")]
                    write(profile, {"backend": {"id": backend}, "configuration": parameters({"Greeting": "hello", "Archive": "true"})})
                else:
                    command = [*COMMAND]
                    binary = directory / "stage"
                    binary.write_text('#!/bin/sh\nwhile test -e "' + str(directory / "hold") + '"; do sleep 0.1; done\ndd if=/dev/zero of=sample.txt bs=1048576 count=2 2>/dev/null\n')
                    binary.chmod(0o700)
                    measure = directory / "measure"
                    measure.write_text('#!/bin/sh\necho \'{"duration": 0.5}\'\n')
                    measure.chmod(0o700)
                    tree = parameters({
                        "General": {"runs_directory": str(directory / "records")},
                        "Hosts": {"local": {"connection": "Local", "root": str(directory), "directories": {"workdir": str(directory)}}},
                        "workflow_locations": {"shared": {"target": "local", "directory": str(directory), "writable": "true"}},
                        "Executables": {"Stage": {
                            "kind": "General executable", "target": "local", "node_id": "Stage", "binary": str(binary),
                            "allow_exclusive": "true", "dependency_ports": "true",
                            "outputs": {"sample": {"type": "file", "path": "sample.txt"}},
                        }, "Executable": {
                            "kind": "General executable", "target": "local", "node_id": "Executable", "binary": str(measure),
                            "outputs": {"Duration": {"type": "double", "from": {"stdout_json": "/duration"}}},
                        }},
                    })
                    write(profile, {"backend": {"id": backend}, "configuration": tree})
                self.check_backend(command, profile, backend)

    def check_backend(self, command, profile, backend):
        def send(operation, **fields):
            process = subprocess.run(
                [*command, "--configuration", str(profile), "exchange"],
                input=json.dumps({"version": 1, "operation": operation, **fields}),
                capture_output=True, check=True, text=True, timeout=15,
            )
            return json.loads(process.stdout)

        def result(operation, **fields):
            reply = send(operation, **fields)
            self.assertIn("result", reply, reply)
            return reply["result"]

        def node(name, /, **fields):
            return {"type": f"{backend}::{name}", **fields}

        registry = result("describe")
        stage = registry[node("Stage")["type"]]
        self.assertIn("configuration", stage)
        self.assertIn("exclusive", stage["configuration"])
        self.assertNotIn("exclusive", registry[node("Transfer")["type"]].get("configuration", {}))
        if backend == "orchestrator":
            self.assertEqual(registry["bool"]["configuration"]["value"]["value"], "false")
            self.assertEqual(registry["bool"]["configuration"]["output_value"]["value"], "{value}")
        self.assertIsNone(stage["inputs"]["After"]["max_connections"])
        revisions = {
            field: registry["__backend"][field]
            for field in ("configuration_digest", "registry_digest")
        }

        def request(nodes, edges):
            return {
                "network": {"workflow": {"nodes": nodes, "edges": edges}},
                **revisions,
            }

        # Resolve the full offered domain, including after saving with named ports.
        source = registry[node("Selection")["type"]]
        output_id, output = next(iter(source["outputs"].items()))
        self.assertTrue(source["selection_source"])
        self.assertEqual(output["type"], "selection")
        selection = node("Selection", kind="registered", choices=["always"], value="always")
        consumer = node("Stage", kind="registered", configuration={"run_policy": "always"},
                        instance_ports={"inputs": [
                            {"port_id": "run_policy", "name": "Run policy", "configuration_path": ["run_policy"],
                             "type": "selection", "choices": ["always", "if_missing"]},
                        ]})
        document = {
            "version": 1, "registry": "root",
            "registries": {"root": {
                selection["type"]: {"inputs": {}, "outputs": {output_id: output}},
                consumer["type"]: {"inputs": {}, "outputs": {}},
            }},
            "workflow": {"nodes": {"0": selection, "1": consumer}, "edges": {"0": {
                "source": {"node": "0", "port": output_id},
                "target": {"node": "1", "port": "run_policy"},
            }}},
        }
        self.assertTrue(result("validate", network=document, **revisions)["valid"])
        selection["choices"] = ["if_missing", "always"]
        self.assertTrue(result("validate", network=document, **revisions)["valid"])
        document["workflow"]["nodes"]["1"] = {
            "kind": "group", "workflow": {"nodes": {"0": consumer}, "edges": {}},
            "inputs": {"policy": {"node": "0", "port": "run_policy"}},
            "outputs": {},
        }
        document["workflow"]["edges"]["0"]["target"]["port"] = "policy"
        self.assertTrue(result("validate", network=document, **revisions)["valid"])
        selection["choices"].append("never")
        for operation in ("validate", "submit"):
            self.assertEqual(send(operation, network=document, **revisions)["error"]["code"], "invalid_edge")
        selection["choices"] = ["if_missing"]
        self.assertEqual(send("validate", network=document, **revisions)["error"]["code"], "invalid_parameters")

        # A configuration input accepts a literal, a configuration output or a runtime value, and nothing else.
        def into_value(source, port, target_type, value):
            types = {source["type"], target_type}
            return {
                "version": 1, "registry": "root",
                "registries": {"root": {
                    name: {"inputs": registry[name]["inputs"], "outputs": registry[name]["outputs"]} for name in types
                }},
                "workflow": {"nodes": {"0": source, "1": {"kind": "registered", "type": target_type, "value": value}},
                             "edges": {"0": {"source": {"node": "0", "port": port},
                                             "target": {"node": "1", "port": "value"}}}},
            }

        exposed = node("Stage", kind="registered", configuration={"exclusive": "true"},
                       instance_ports={"outputs": [
                           {"port_id": "exclusive", "name": "Exclusive", "configuration_path": ["exclusive"], "type": "bool"},
                       ]})
        runtime = into_value(node("Executable", kind="registered"), "Duration", "double", 1.5)
        accepted = {
            "literal": into_value({"kind": "registered", "type": "double", "value": 3},
                                  next(iter(registry["double"]["outputs"])), "double", 1.5),
            "configuration output": into_value(node("Selection", kind="registered", choices=["always"], value="always"),
                                               output_id, "std::string", "unset"),
            "virtual parameter output": into_value(exposed, "exclusive", "bool", False),
            "runtime value": runtime,
        }
        for name, network in accepted.items():
            with self.subTest(source=name):
                self.assertTrue(result("validate", network=network, **revisions)["valid"])
        other = into_value(node("Stage", kind="registered"), "Completed", "double", 1.5)
        for operation in ("validate", "submit"):
            self.assertEqual(send(operation, network=other, **revisions)["error"]["code"], "invalid_edge")

        # The runtime value reaches the primitive before it is consumed.
        measured = result("submit", network=runtime, **revisions)["run_id"]
        for _ in range(50):
            state = result("status", run_id=measured)
            if state["state"] in {"succeeded", "failed"}:
                break
            time.sleep(0.1)
        self.assertEqual(state["state"], "succeeded", state)
        produced = state["nodes"]["0"]["port_values"]["Duration"]
        self.assertIsNotNone(produced)
        self.assertEqual(state["nodes"]["1"]["input_value"], produced)

        # Identical on disk, in both execution services, and on retry.
        canonical = json.loads((ROOT / "schemas/examples/portable-workflow.json").read_text())
        portable = {"network": canonical, **revisions}
        self.assertTrue(result("validate", **portable)["valid"])
        needs_feature = canonical | {"required_features": ["example.unavailable"]}
        for operation in ("validate", "submit"):
            rejected = send(operation, **(portable | {"network": needs_feature}))
            self.assertEqual(rejected["error"]["code"], "unsupported_feature")

        keyed = {**portable, "request_key": "shared-submit"}
        with ThreadPoolExecutor(max_workers=2) as pool:
            simultaneous = [pool.submit(result, "submit", **keyed) for _ in range(2)]
        first, retry = [future.result()["run_id"] for future in simultaneous]
        self.assertEqual(first, retry)
        self.assertEqual(result("submit", **keyed)["run_id"], first)
        status = result("status", run_id=first, network=canonical)
        self.assertEqual(status["nodes"]["0"]["node_path"], ["sample_value"])
        changed = json.loads(json.dumps(canonical))
        changed["workflow"]["nodes"]["0"]["value"] = 3
        self.assertEqual(send("submit", **{**keyed, "network": changed})["error"]["code"], "request_conflict")

        # The first client exits without consuming the successful submission reply.
        lost = {**portable, "request_key": "lost-reply"}
        subprocess.run([*command, "--configuration", str(profile), "exchange"],
                       input=json.dumps({"version": 1, "operation": "submit", **lost}),
                       text=True, stdout=subprocess.DEVNULL, check=True, timeout=15)
        records = profile.parent / "records" if backend == "orchestrator" else Path(str(profile) + ".runs")
        def stored_runs():
            return {p.name.removesuffix(".json") for p in records.glob("run-*")}
        before = stored_runs()
        recovered = result("submit", **lost)["run_id"]
        self.assertIn(recovered, before)
        self.assertEqual(stored_runs(), before)

        archive = {"configuration_digest": revisions["configuration_digest"], "location_id": "shared",
                   "workflow_name": "race.json"}
        original = result("write_workflow", **archive, network=canonical, expected_revision=None)
        with ThreadPoolExecutor(max_workers=2) as pool:
            writes = [pool.submit(send, "write_workflow", **archive, expected_revision=original["revision"],
                                  network={**canonical, "extensions": {"test.writer": tag}}) for tag in ("a", "b")]
        replies = [job.result() for job in writes]
        self.assertEqual([r["error"]["code"] for r in replies if "error" in r], ["workflow_conflict"])
        winner = next(i for i, reply in enumerate(replies) if "result" in reply)
        current = result("read_workflow", **archive)
        self.assertEqual(current["revision"], replies[winner]["result"]["revision"])
        self.assertEqual(current["network"]["extensions"]["test.writer"], ("a", "b")[winner])

        hold = profile.parent / "hold"
        hold.touch()
        try:
            active = result("submit", **request({"0": node("Stage")}, {}))["run_id"]
            with ThreadPoolExecutor(max_workers=2) as pool:
                controls = [pool.submit(result, operation, run_id=active) for operation in ("pause", "cancel")]
            for future in controls:
                future.result()
            resumed = result("resume", run_id=active)
            self.assertTrue(resumed.get("cancellation_requested") or resumed["state"] == "cancelled", resumed)
            for _ in range(40):
                if result("status", run_id=active)["state"] == "cancelled":
                    break
                time.sleep(0.1)
            self.assertEqual(result("resume", run_id=active)["state"], "cancelled")
        finally:
            hold.unlink()

        # Both services expose the same chunk-continuation contract.
        nodes = {"0": node("Stage"), "1": node("LocalFile", configuration=parameters({
            "path": "sample.txt", "input_file": "false", "output_file": "true", "location": "rundir"}))}
        producing = result("submit", **request(nodes, {"0": edge(0, 1, 1)}))["run_id"]
        for _ in range(50):
            state = result("status", run_id=producing)
            if state["state"] in {"succeeded", "failed"}:
                break
            time.sleep(0.1)
        self.assertEqual(state["state"], "succeeded", state)
        self.assertEqual(result("status", run_id=producing)["revision"], state["revision"])
        whole = result("logs", run_id=producing)
        parts = {}
        cursor = {}
        for _ in range(50):
            page = result("logs", run_id=producing, limit=4, **cursor)
            for key, text in page["logs"].items():
                parts[key] = parts.get(key, "") + text
            self.assertLessEqual(sum(len(s.encode()) for s in page["logs"].values()), 4)
            if page["next_cursor"] is None:
                break
            cursor = {"cursor": page["next_cursor"]}
        else:
            self.fail("Log pagination did not end")
        self.assertEqual(parts, whole["logs"])
        artifact = {"run_id": producing, "qualified_id": "0", "name": "sample.txt"}
        files = result("outputs", run_id=producing)["outputs"]["0"]
        revision = next(item["artifact_revision"] for item in files if item["name"] == "sample.txt")
        self.assertEqual(send("artifact", **artifact, offset=0, artifact_revision="stale")["error"]["code"], "artifact_changed")
        chunk = result("artifact", **artifact, offset=0, artifact_revision=revision)
        self.assertEqual(chunk["artifact_revision"], revision)
        self.assertIsNotNone(chunk["next_offset"])
        continuation = {**artifact, "offset": chunk["next_offset"]}
        self.assertEqual(send("artifact", **continuation)["error"]["code"], "invalid_request")
        self.assertEqual(send("artifact", **continuation, artifact_revision="different")["error"]["code"], "artifact_changed")
        following = result("artifact", **continuation, artifact_revision=chunk["artifact_revision"])
        self.assertEqual(following["artifact_revision"], chunk["artifact_revision"])

        stages = {str(i): node("Stage") for i in range(3)}
        graph = request(stages, {"0": edge(0, 2), "1": edge(1, 2)})
        # Serialize using the editor codec, reorder a port in the registry
        # and reopen. The saved edge still denotes the same port.
        script = """
          import fs from 'node:fs'
          import assert from 'node:assert/strict'
          import {openWorkflow, saveWorkflow} from './protocol/workflow.mjs'
          const {network, registry, type} = JSON.parse(fs.readFileSync(0,'utf8'))
          // A desktop session can refresh discovery using the same validator.
          const {configurationDiagnostic} = await import('./schemas/validator.cjs')
          assert.equal(configurationDiagnostic(registry.__backend), undefined)
          assert.equal(configurationDiagnostic(structuredClone(registry.__backend)), undefined)
          network.workflow.nodes['2'].stable_id = 'final_stage'
          const saved = saveWorkflow(network,registry)
          const updated = structuredClone(registry)
          if (Object.keys(updated[type].inputs).length === 1)
            updated[type].inputs.extra = {name: 'Extra', type: 'int'}
          updated[type].inputs = Object.fromEntries(Object.entries(updated[type].inputs).reverse())
          for (const edge of Object.values(openWorkflow(saved,updated).network.workflow.edges))
            assert.equal(edge.target_input, 1)
          const reopened = openWorkflow(saved,registry,true).network
          assert.deepEqual(saveWorkflow(reopened,registry),saved)
          process.stdout.write(JSON.stringify(saved))
        """
        serialized = subprocess.run(
            ["node", "--input-type=module", "-e", script], cwd=ROOT, text=True,
            input=json.dumps({"network":graph["network"],"registry":registry,"type":node("Stage")["type"]}),
            capture_output=True, check=True,
        )
        saved = json.loads(serialized.stdout)
        self.assertEqual(saved["workflow"]["edges"]["1"]["target"]["node"], "final_stage")
        named = {**revisions, "registry_digest": "sha256:" + "0"*64, "network":saved}
        self.assertTrue(result("validate", **named)["valid"])
        launched = result("submit", **named)
        self.assertEqual(launched["nodes"]["2"]["node_path"], ["final_stage"])
        grouped = json.loads(serialized.stdout)
        inner = grouped["workflow"]["nodes"].pop("1")
        grouped["workflow"]["nodes"]["1"] = {
            "kind":"group", "id":"solver_group", "name":"Solver group",
            "workflow":{"nodes":{"0":{**inner,"id":"solver_leaf"}},"edges":{}},
            "inputs":{}, "outputs":{"done":{"node":"solver_leaf","port":"Completed"}},
        }
        grouped["workflow"]["edges"]["1"]["source"] = {"node":"solver_group","port":"done"}
        grouped_run = result("submit", **{**named, "network":grouped})
        self.assertEqual(grouped_run["nodes"]["1_0"]["node_path"], ["solver_group","solver_leaf"])
        incompatible = json.loads(serialized.stdout)
        incompatible["registries"][saved["registry"]][node("Stage")["type"]]["inputs"]["After"]["type"] = "other"
        self.assertIn("error",send("validate", **{**named, "network":incompatible}))
        self.assertTrue(result("validate", **graph)["valid"])
        run_id = result("submit", **graph)["run_id"]
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            status = result("status", run_id=run_id)
            if status["state"] in {"succeeded", "failed", "cancelled"}:
                break
            time.sleep(0.1)
        self.assertEqual(status["state"], "succeeded", status)
        self.assertEqual(status["nodes"]["2"]["state"], "succeeded")
        self.assertEqual(result("status", run_id=run_id, network=graph["network"])["state"], "succeeded")
        relabelled = request(stages | {"2": node("Stage", name="New label")}, graph["network"]["workflow"]["edges"])
        self.assertEqual(result("status", run_id=run_id, network=relabelled["network"])["state"], "succeeded")
        different = request(stages, {"0": edge(0, 2)})
        mismatch = send("status", run_id=run_id, network=different["network"])
        self.assertEqual(mismatch.get("error", {}).get("code"), "run_workflow_mismatch", mismatch)
        expanded = stages | {"2": node("Stage", configuration=stage["configuration"])}
        edges = graph["network"]["workflow"]["edges"]
        canvas = request(expanded, edges)
        self.assertEqual(result("status", run_id=run_id, network=canvas["network"])["state"], "succeeded")
        expanded["2"]["configuration"]["exclusive"]["value"] = "true"
        different = send("status", run_id=run_id, network=canvas["network"])
        self.assertEqual(different.get("error", {}).get("code"), "run_workflow_mismatch", different)

        files = {"2": node("LocalFile"), "3": node("LocalFile")}
        invalid_graphs = (
            (request(stages | files, {"0": edge(0, 2, 1), "1": edge(1, 2, 1)}), "2"),
            (request({"0": node("Transfer"), **files}, {"0": edge(0, 2), "1": edge(0, 3)}), "0"),
        )
        for invalid, qualified_id in invalid_graphs:
            reply = send("validate", **invalid)
            self.assertEqual(reply.get("error", {}).get("code"), "invalid_edge", reply)
            self.assertEqual(reply["error"]["qualified_id"], qualified_id)
        incompatible = request(stages, {"0": edge(0, 1, 1)})
        reply = send("validate", **incompatible)
        self.assertEqual(reply.get("error", {}).get("code"), "invalid_edge", reply)
