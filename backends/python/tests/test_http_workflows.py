"""Contract checks against a real paired HTTP bridge with an empty installation."""
from contextlib import closing
import http.client
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from urllib.parse import parse_qs, urlsplit

from executable_ports import compile_tree
from orchestrator_cli import COMMAND
from protocol import check
from workflow_archive import WORKFLOW_BYTES


class BrowserWorkflows(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        machine = root / "machine.json"
        machine.write_text(json.dumps({
            "backend": {"id": "orchestrator"},
            "configuration": compile_tree({
                "General": {"runs_directory": str(root / "records")},
                "Hosts": {"local": {"connection": "Local", "root": str(root), "directories": {"workdir": str(root)}}},
                "workflow_locations": {"projects": {"target": "local", "directory": str(root), "writable": True}},
                "Executables": {},
            }),
        }))
        self.profile = {
            "backend": {"id": "orchestrator"},
            "configuration": compile_tree({"Executables": {
                "Echo": {"kind": "General executable", "target": "local", "node_id": "Echo", "binary": "/bin/echo", "argv": ["coral"]},
            }}),
        }
        self.machine = machine
        self.start_bridge()
        registry = self.send("describe")["result"]
        self.header = registry["__backend"]
        name = "orchestrator::Echo"
        signature = {key: value for key, value in registry[name].items()
                     if key in ("inputs", "outputs", "dynamic_ports", "file_inputs", "file_outputs")}
        self.network = {
            "version": 1, "registry": "root", "registries": {"root": {name: signature}},
            "workflow": {"nodes": {"0": {"kind": "registered", "type": name}}, "edges": {}},
            "backend_configuration": self.profile,
        }

    def start_bridge(self, mode="workflow", origin="https://2listic.github.io"):
        root = Path(__file__).resolve().parents[3]
        server = subprocess.Popen([
            sys.executable, str(root / "tools/coral-serve/coral-serve"), "--port", "0",
            "--configuration", str(self.machine), "--demo-url", origin + "/coral/demo/",
            "--", *COMMAND, "--service-mode", mode,
        ], stdout=subprocess.PIPE, text=True)
        self.addCleanup(server.stdout.close)
        self.addCleanup(server.wait, timeout=10)
        self.addCleanup(server.terminate)
        for line in server.stdout:
            if line.startswith("Open demo: "):
                pair = parse_qs(urlsplit(line.split()[-1]).fragment)
                self.port = int(pair["coral-demo-port"][0])
                self.headers = {"Origin": origin, "Authorization": "Bearer " + pair["coral-demo-token"][0],
                                "Content-Type": "application/json"}
                break
        else:
            self.fail("Server exited before pairing")

    def send(self, operation, **fields):
        request = {"version": 1, "operation": operation, **fields}
        body = json.dumps({"request": request, "backend_profile": self.profile}, ensure_ascii=False).encode()
        with closing(http.client.HTTPConnection("127.0.0.1", self.port, timeout=30)) as client:
            client.request("POST", "/exchange", body, self.headers)
            response = client.getresponse()
            self.assertEqual(response.status, 200)
            reply = json.load(response)
            check("execution-service#/$defs/response", reply, "invalid_response")
            return reply

    def finished(self, run_id, expected='succeeded'):
        for _ in range(60):
            result = self.send("status", run_id=run_id)["result"]
            if result["state"] not in ("queued", "running"):
                self.assertEqual(result["state"], expected, result)
                return
            time.sleep(0.1)
        self.fail("Run did not finish")

    def test_editable_service_requires_a_local_page(self):
        self.profile = json.loads(self.machine.read_text())
        self.start_bridge("editable")
        self.assertEqual(self.send("describe")["error"]["code"], "permission_denied")
        self.start_bridge("editable", "http://127.0.0.1:4173")
        self.assertIn("configure", self.send("describe")["result"]["__backend"]["operations"])

    def test_service_modes_limit_the_same_exchange_command(self):
        def direct(*options, operation="describe", **fields):
            return json.loads(subprocess.check_output(
                [*COMMAND, "--configuration", str(self.machine), *options, "exchange"],
                input=json.dumps({"version": 1, "operation": operation, **fields}), text=True,
            ))

        fixed = direct("--service-mode", "fixed")["result"]["__backend"]
        self.assertNotIn("workflow_configuration", fixed)
        self.assertNotIn("configure", fixed["operations"])
        grants = self.machine.with_name("permissions.json")
        grants.write_text(json.dumps({"permissions": [
            {"path": str(self.machine.parent), "allow": ["read"]},
        ]}))
        limited = direct("--permissions", str(grants))["result"]["__backend"]
        self.assertIn("read_workflow", limited["operations"])
        self.assertNotIn("write_workflow", limited["operations"])
        self.assertFalse(limited["workflow_locations"][0]["writable"])

        example = Path(__file__).resolve().parents[1] / "examples/browser-demo.profile.json"
        tree = compile_tree(json.loads(example.read_text()))
        self.machine.write_text(json.dumps({"backend": {"id": "orchestrator"}, "configuration": tree}))
        demo = direct("--service-mode", "demo")["result"]["__backend"]
        tree["Executables"]["CountLines"]["binary"]["value"] = "/bin/echo"
        denied = direct("--service-mode", "demo", operation="configure",
                        configuration_digest=demo["configuration_digest"], configuration=tree)
        self.assertEqual(denied["error"]["code"], "invalid_configuration")

    def test_unlimited_concurrency_respects_machine_policy(self):
        self.profile["configuration"]["General"] = json.loads(self.machine.read_text())["configuration"]["General"]
        self.profile["configuration"]["General"].update(compile_tree({"max_parallel_stages": 0}))
        self.assertEqual(self.send("describe")["error"]["code"], "invalid_configuration")
        machine = json.loads(self.machine.read_text())
        machine["configuration"]["General"].update(compile_tree({"max_parallel_stages": 0}))
        self.machine.write_text(json.dumps(machine))
        header = self.send("describe")["result"]["__backend"]
        run = self.send("submit", configuration_digest="", registry_digest=header["registry_digest"],
                        network=self.network)["result"]["run_id"]
        self.finished(run)
        self.profile["configuration"]["General"].update(compile_tree({"max_parallel_stages": 128}))
        self.assertIn("result", self.send("describe"))
        machine["configuration"]["General"].update(compile_tree({"max_parallel_stages": 128}))
        self.machine.write_text(json.dumps(machine))
        self.assertEqual(self.send("replay", run_id=run)["error"]["code"], "invalid_configuration")

    def test_policy_belongs_to_the_command(self):
        command = [*COMMAND, "--configuration", str(self.machine)]

        def direct(request, *, restricted=True):
            policy = ["--service-mode", "workflow"] if restricted else []
            return json.loads(subprocess.check_output(
                [*command, *policy, "exchange"], input=json.dumps(request), text=True
            ))

        request = {"version": 1, "operation": "describe"}
        wrapped = {"request": request, "backend_profile": self.profile}
        self.assertEqual(direct(wrapped), self.send("describe"))
        original = self.machine.read_bytes()
        header = direct(request)["result"]["__backend"]
        self.assertNotIn("configuration", header)
        local = direct(request, restricted=False)["result"]["__backend"]
        denied = {"version": 1, "operation": "configure",
                  "configuration_digest": local["configuration_digest"],
                  "configuration": local["configuration"]}
        self.assertEqual(direct(denied)["error"]["code"], "unsupported_operation")
        self.assertEqual(self.machine.read_bytes(), original)

    def test_program_and_run_controls(self):
        self.assertNotIn("configuration", self.header)
        for op in ("configure", "discover_nodes", "inspect_discovered_nodes", "import_workflow_source"):
            self.assertNotIn(op, self.header["operations"])
            self.assertIn("error", self.send(op))
        features = self.header.get("features", [])
        self.assertNotIn("configure_validation", features)
        self.assertFalse(any(feature.startswith("source_language:") for feature in features))
        self.assertTrue(self.header["workflow_configuration"])
        for op in ("pause", "resume", "cancel"):
            self.assertIn(op, self.header["operations"])
            self.assertEqual(self.send(op, run_id="run-" + "0" * 32)["error"]["code"], "unknown_run")
        run = self.send("submit", configuration_digest="", registry_digest=self.header["registry_digest"],
                        network=self.network)["result"]["run_id"]
        self.finished(run)
        self.assertEqual(self.send("logs", run_id=run)["result"]["logs"]["0"], "coral\n")
        replay = self.send("replay", run_id=run)["result"]["run_id"]
        self.assertNotEqual(run, replay)
        self.finished(replay)

    def test_pause_resume_and_cancel(self):
        self.profile["configuration"] = compile_tree({"Executables": {
            "Echo": {"kind": "General executable", "target": "local", "node_id": "Echo", "binary": "/bin/sleep", "argv": ["15"]},
        }})
        header = self.send("describe")["result"]["__backend"]
        run = self.send("submit", configuration_digest="", registry_digest=header["registry_digest"],
                        network=self.network)["result"]["run_id"]
        try:
            paused = self.send("pause", run_id=run)["result"]["scheduling"]
            self.assertIn(paused["state"], ("paused", "draining"))
            resumed = self.send("resume", run_id=run)["result"]["scheduling"]
            self.assertGreater(resumed["revision"], paused["revision"])
        finally:
            self.send("cancel", run_id=run)
            self.finished(run, "cancelled")

    def test_archive_roundtrip(self):
        args = dict(location_id="projects", workflow_name="example.json", configuration_digest="")
        self.network["extensions"] = {"sample": "π" * (WORKFLOW_BYTES // 2 - 4096)}
        saved = self.send("write_workflow", **args, expected_revision=None, network=self.network)
        read = self.send("read_workflow", **args)["result"]
        self.assertEqual(read["revision"], saved["result"]["revision"])
        self.assertEqual(read["network"], self.network)
        self.network["extensions"]["sample"] = "a" * WORKFLOW_BYTES
        failed = self.send("write_workflow", **args, expected_revision=read["revision"], network=self.network)
        self.assertIn("error", failed)
        self.assertEqual(self.send("read_workflow", **args)["result"]["revision"], read["revision"])
