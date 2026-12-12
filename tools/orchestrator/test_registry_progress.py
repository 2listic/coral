"""Exercise opt-in progress events over the CLI's stderr stream."""

import json
import os
import select
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

from protocol import configuration, describe, leaf, read, write


CLI = Path(__file__).with_name("orchestrator")
PREFIX = "dealiix-registry-progress "
EVENT_ENV = "DEALIIX_REGISTRY_PROGRESS"


class RegistryProgressTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory(prefix="registry-progress-")
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.config = self.root / "config.json"
        self.request = self.root / "request.json"
        write(self.request, {"version": 1, "operation": "describe"})
        self.cli = [sys.executable, str(CLI), "--configuration", str(self.config)]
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
        write(self.config, {
            "runs_directory": leaf(str(self.root / "runs"), "[Anything]", ""),
            "Hosts": {"local": {
                key: leaf(str(self.root), "[Anything]", "") for key in ("workdir", "rundir")
            }},
            "Executables": {
                name: {
                    "target": leaf("local", "[Anything]", ""),
                    "node_id": leaf(name, "[Anything]", ""),
                    **definition,
                }
                for name, definition in targets.items()
            },
        })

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
        plugin = self.root / "fixture.so"
        plugin.touch()
        binary = self.root / "register"
        binary.write_text(
            "#!/bin/sh\n"
            'touch "$GATES/entered/$SLOT"\n'
            'while [ ! -f "$GATES/release/$SLOT" ]; do sleep 0.02; done\n'
            """printf '%s\\n' '{"__backend":{"id":"coral"}}' > node_types.json\n"""
        )
        binary.chmod(0o700)
        names = ["Slow", "Early", "Third", "Fourth", "Fifth"]
        targets = {
            name: {
                "binary": leaf(str(binary), "[Anything]", ""),
                "plugin": leaf(str(plugin), "[Anything]", ""),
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
        config = configuration(read(self.config))
        serial = describe(config, {
            key: {"__backend": {"id": "coral"}} for key in config.targets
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

    def test_failed_discovery_does_not_publish_an_unverified_target(self):
        self.configure(
            {"Missing": {
                "binary": leaf(str(self.root / "absent"), "[Anything]", ""),
            }},
        )
        response = self.exchange(progress=True)
        result = json.loads(response.stdout)
        self.assertEqual(result["error"]["code"], "target_unavailable")
        lines = response.stderr.splitlines()
        self.assertTrue(any("Discovery skipped orchestrator::Missing" in line for line in lines))
        events = [json.loads(line.removeprefix(PREFIX)) for line in lines if line.startswith(PREFIX)]
        self.assertEqual(len(events), 1)
        self.assertEqual((events[0]["completed"], events[0]["total"]), (0, 1))
        self.assertNotIn("orchestrator::Missing", events[0]["nodes"])
