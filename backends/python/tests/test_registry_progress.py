"""Exercise opt-in progress events over the CLI's stderr stream."""

import json
import os
import select
import subprocess
import tempfile
import time
import unittest
from pathlib import Path

from orchestrator_cli import COMMAND
from protocol import configuration, describe, leaf, read, write


CLI = Path(__file__).resolve().parents[1] / "src/orchestrator"
PREFIX = "dealiix-registry-progress "
EVENT_ENV = "CORAL_REGISTRY_PROGRESS"


class RegistryProgressTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory(prefix="registry-progress-")
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.config = self.root / "config.json"
        self.request = self.root / "request.json"
        write(self.request, {"version": 1, "operation": "describe"})
        self.cli = [*COMMAND, "--configuration", str(self.config)]
        self.env = {key: value for key, value in os.environ.items() if key != EVENT_ENV}

    def exchange(self, progress=False):
        with self.request.open() as request:
            return subprocess.run(
                [*self.cli, "exchange"],
                stdin=request,
                env={**self.env, EVENT_ENV: "1"} if progress else self.env,
                text=True,
                capture_output=True,
                timeout=10,
                check=True,
            )

    def configure(self, targets):
        tree = {
            "General": {"runs_directory": leaf(str(self.root / "runs"), "[Anything]", "")},
            "Hosts": {"local": {"connection": leaf("Local", "", ""), "root": leaf(str(self.root), "", ""),
                "directories": {
                key: leaf(str(self.root), "[Anything]", "") for key in ("workdir", "rundir")
            }}},
            "Executables": {
                name: {
                    "kind": leaf("General executable", "[Anything]", ""),
                    "target": leaf("local", "[Anything]", ""),
                    "node_id": leaf(name, "[Anything]", ""),
                    **definition,
                }
                for name, definition in targets.items()
            },
        }
        write(self.config, {"backend": {"id": "orchestrator"}, "configuration": tree})

    def event(self, stream):
        self.assertTrue(select.select([stream], [], [], 10)[0], "No progress event")
        line = stream.readline()
        self.assertTrue(line.startswith(PREFIX), line)
        return json.loads(line.removeprefix(PREFIX))

    def wait_for(self, predicate):
        deadline = time.monotonic() + 10
        while not predicate():
            if time.monotonic() >= deadline:
                self.fail("Discovery did not reach the expected parallelism")
            time.sleep(0.02)

    def test_progress_stream_has_bounded_discovery_and_canonical_final_registry(self):
        entered = self.root / "entered"
        release = self.root / "release"
        entered.mkdir()
        release.mkdir()
        header = {"id": "coral", "operations": ["describe", "validate", "submit", "status"],
                  "configuration_digest": "", "registry_digest": "sha256:" + "1" * 64}
        write(self.root / "reply", {"version": 1, "operation": "describe", "result": {"__backend": header}})
        binary = self.root / "register"
        binary.write_text(
            "#!/bin/sh\n"
            'touch "$GATES/entered/$SLOT"\n'
            'while [ ! -f "$GATES/release/$SLOT" ]; do sleep 0.02; done\n'
            'cat "$GATES/reply"\n'
        )
        binary.chmod(0o700)
        names = ["Slow", "Early", "Third", "Fourth", "Fifth"]
        targets = {
            name: {
                "binary": leaf(str(binary), "[Anything]", ""),
                "kind": leaf("V1 compatible backend", "", ""), "transport": leaf("CLI", "", ""),
                "environment": {
                    "GATES": leaf(str(self.root), "[Anything]", ""),
                    "SLOT": leaf(name, "[Anything]", ""),
                },
            }
            for name in names
        }
        self.configure(targets)
        with self.request.open() as request:
            process = subprocess.Popen(
                [*self.cli, "exchange"], stdin=request,
                stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                text=True, env={**self.env, EVENT_ENV: "1"},
            )
        try:
            initial = self.event(process.stderr)
            self.assertEqual((initial["completed"], initial["total"]), (0, 5))
            self.assertEqual(initial["backend"], {"id": "orchestrator"})
            self.assertNotIn("__backend", initial["nodes"])
            self.assertIn("orchestrator::Selection", initial["nodes"])
            self.wait_for(lambda: all((entered / name).exists() for name in names[:4]))
            self.assertFalse((entered / "Fifth").exists())
            (release / "Early").touch()
            early = self.event(process.stderr)
            self.assertEqual((early["completed"], early["total"]), (1, 5))
            self.assertEqual(list(early["nodes"]), ["orchestrator::Early"])
            self.wait_for(lambda: (entered / "Fifth").exists())
        finally:
            for name in names:
                (release / name).touch()
            stdout, stderr = process.communicate(timeout=10)
        self.assertEqual(process.returncode, 0, stderr)
        remaining = [
            json.loads(line.removeprefix(PREFIX))
            for line in stderr.splitlines()
        ]
        self.assertEqual([event["completed"] for event in remaining], [2, 3, 4, 5])
        final = json.loads(stdout)["result"]
        self.assertEqual(list(final)[-5:], [f"orchestrator::{name}" for name in names])
        config = configuration(read(self.config)["configuration"])
        serial = describe(config, {
            key: {"__backend": header} for key in config.targets
        })
        from public_registry import public_registry
        self.assertEqual(final, public_registry(serial))
        self.assertEqual(
            {**initial["nodes"], **early["nodes"], **{
                key: node for event in remaining for key, node in event["nodes"].items()
            }},
            {key: node for key, node in final.items() if key != "__backend"},
        )
        plain = self.exchange()
        self.assertEqual(plain.stderr, "")
        self.assertEqual(plain.stdout, stdout)
        register_path = self.root / "standalone.json"
        standalone = subprocess.run(
            [*self.cli, "register", "--registry-path", str(register_path)],
            env={**self.env, EVENT_ENV: "1"},
            text=True, capture_output=True, timeout=10, check=True,
        )
        self.assertEqual(standalone.stderr, "")
        self.assertEqual(json.loads(register_path.read_text()), final)
        write(self.request, {
            "version": 1,
            "operation": "validate",
            "configuration_digest": final["__backend"]["configuration_digest"],
            "registry_digest": final["__backend"]["registry_digest"],
            "network": {"workflow": {"nodes": {}, "edges": {}}},
        })
        validation = self.exchange(progress=True)
        self.assertEqual(validation.stderr, "")
        self.assertEqual(
            json.loads(validation.stdout)["result"], {"valid": True, "nodes": {}}
        )

    def test_discovery_uses_one_deadline_for_all_targets(self):
        import runpy
        from threading import Lock
        from unittest.mock import patch
        from protocol import Error

        self.configure({f"Slow{i}": {"binary": leaf("/usr/bin/true", "[Anything]", "")}
                        for i in range(10)})
        api = runpy.run_path(str(CLI), run_name="discovery_deadline_test")
        deadlines = []
        lock = Lock()

        def wait_until_deadline(target, *, deadline):
            with lock:
                deadlines.append(deadline)
            time.sleep(max(0, deadline - time.monotonic()))
            raise Error("discovery_timeout", f"{target.name}: deadline exceeded")

        with patch.dict(api["registry_for"].__globals__, discover=wait_until_deadline,
                        DISCOVERY_TIMEOUT=.02):
            registry = api["registry_for"](configuration(read(self.config)["configuration"]))
        self.assertEqual(len(deadlines), 10)
        self.assertEqual(len(set(deadlines)), 1)
        self.assertEqual(len(registry["__backend"]["unavailable_targets"]), 10)
        self.assertIn("int", registry)

    def test_a_bad_native_interface_does_not_hide_other_targets(self):
        bad = self.root / "bad"
        bad.write_text("#!/bin/sh\n" + """echo '{"version":1,"operation":"describe","result":{"invalid":{"inputs":[],"outputs":[]}}}'\n""")
        bad.chmod(0o700)
        self.configure({
            "Bad": {"binary": leaf(str(bad), "[Anything]", ""), "kind": leaf("V1 compatible backend", "", ""), "transport": leaf("CLI", "", "")},
            "Good": {"binary": leaf("/usr/bin/true", "[Anything]", "")},
        })
        result = json.loads(self.exchange().stdout)["result"]
        self.assertNotIn("orchestrator::Bad", result)
        self.assertIn("orchestrator::Bad", result["__backend"]["unavailable_targets"])
        self.assertIn("orchestrator::Good", result)


    def test_failed_discovery_does_not_publish_an_unverified_target(self):
        self.configure(
            {"Missing": {
                "binary": leaf(str(self.root / "absent"), "[Anything]", ""),
            }},
        )
        response = self.exchange(progress=True)
        result = json.loads(response.stdout)
        registry = result["result"]
        self.assertIn("int", registry)
        self.assertNotIn("orchestrator::Missing", registry)
        self.assertIn("orchestrator::Missing", registry["__backend"]["unavailable_targets"])
        lines = response.stderr.splitlines()
        self.assertTrue(any("Discovery skipped orchestrator::Missing" in line for line in lines))
        events = [json.loads(line.removeprefix(PREFIX)) for line in lines if line.startswith(PREFIX)]
        self.assertEqual(len(events), 2)
        self.assertEqual((events[0]["completed"], events[0]["total"]), (0, 1))
        self.assertEqual((events[1]["completed"], events[1]["total"]), (1, 1))
        self.assertNotIn("orchestrator::Missing", events[0]["nodes"])
