"""Opt-in machine permissions and kernel-enforced worker access."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from orchestrator_cli import COMMAND
from directory_permissions import (
    POLICY_ENV, check_profile_resources, guarded, permitted_locations, policy_rules, preflight,
)
from service_policy import check_linked_profiles, check_profile
from executable_ports import compile_tree
from execution import Machine
from protocol import Error, LINKED_PROFILE_FEATURE, Target


def grant(path, *allow):
    return {"path": str(path), "allow": list(allow)}


def target(root, binary=""):
    return Target("worker", str(binary), str(root), "", "none", {})


class PolicyTest(unittest.TestCase):
    def test_require_absolute_nonempty_grants_and_known_rights(self):
        for item in (grant("/", "read"), grant("bin", "execute"), grant("/tmp/../home", "write"),
                     grant("/bin"), grant("/foo", "all"), grant("/foo\n", "read"),
                     {"path": "/bin", "allow": "read"}, {"app": "project"}):
            with self.subTest(item=item), self.assertRaises(ValueError):
                policy_rules({"permissions": [item]})
        rules = [grant("/srv/tools", "read", "execute"), grant("/srv/out", "write")]
        self.assertEqual(policy_rules({"permissions": rules}), rules)
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(guarded(target("/tmp"), ["tool"]), ["tool"])

    def test_machine_resources_are_fixed_but_program_names_are_free(self):
        machine = SimpleNamespace(hosts={"worker": "local"}, runs_directory="/records",
                                  max_parallel_stages=3, targets={})
        profile = SimpleNamespace(**vars(machine))
        profile.targets = {"New": target("/data", "/app/new")}
        check_profile_resources(profile, machine)
        for key, value in [("hosts", {"worker": "other"}), ("runs_directory", "/outside"),
                           ("max_parallel_stages", 10)]:
            with patch.object(profile, key, value), self.assertRaises(Error):
                check_profile_resources(profile, machine)

    def test_linked_profiles_cannot_redirect_ssh_or_enable_legacy_http_scripts(self):
        machine = check_profile({"backend": {"id": "orchestrator"}, "configuration": compile_tree({
            "General": {"runs_directory": "/records"}, "Executables": {},
            "Hosts": {"local": {"connection": "Local", "root": "/work"}},
        })})
        profile = {"backend": {"id": "orchestrator"}, "configuration": compile_tree({
            "Executables": {"Interpreter": {
                "kind": "General interpreter", "script_source": "Instance", "target": "local", "node_id": "Interpreter", "binary": "/tools/python",
                "script_directory": "/tools/scripts",
            }},
        })}
        network = {"extensions": {LINKED_PROFILE_FEATURE: [{"document": profile}]}}
        check_linked_profiles(network, machine, edit_demo=False, restricted=True)
        profile["configuration"].update({key: machine.tree[key] for key in ("Hosts", "General")})
        with self.assertRaisesRegex(Error, "workflow-selected scripts"):
            check_linked_profiles(network, machine, edit_demo=False)
        profile["configuration"]["Hosts"] = compile_tree({
            "local": {"connection": "SSH", "address": "other", "root": "/work"},
        })
        with self.assertRaisesRegex(Error, "hosts"):
            check_linked_profiles(network, machine, edit_demo=False, restricted=True)

    def test_workspace_is_intersection_of_grants_and_machine_locations(self):
        machine = SimpleNamespace(workflow_locations={
            name: SimpleNamespace(directory="/data/" + name, label=name, writable=name != "examples")
            for name in ("work", "work2", "examples", "shared")
        })
        locations = permitted_locations(machine, [grant("/data/work", "read", "write"),
                                                  grant("/data/examples", "read", "write"),
                                                  grant("/data/shared", "read")])
        self.assertEqual({item["id"]: item["writable"] for item in locations},
                         {"work": True, "shared": False, "examples": False})


@unittest.skipUnless(sys.platform == "linux", "requires Linux Landlock")
class WorkerTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.work = self.root / "work"
        self.work.mkdir()
        self.tools = self.root / "bin"
        self.tools.mkdir()
        self.secret = self.root / "outside"
        self.secret.write_text("unchanged")
        self.target = target(self.work, self.tools / "hello")
        shutil.copy(shutil.which("true"), self.target.binary)
        self.machine = Machine(self.target)
        runtime = {Path(p).resolve() for p in ("/usr", "/lib", "/lib64", sys.base_prefix,
                                               Path(sys.executable).resolve().parent) if Path(p).exists()}
        self.rules = [grant(path, "read", "execute") for path in runtime]
        self.rules.append(grant("/dev/null", "read", "write"))
        self.rules.extend([grant(self.tools, "read", "execute"), grant(self.work, "read", "write")])
        env = patch.dict(os.environ, {POLICY_ENV: json.dumps(self.rules)})
        env.start()
        self.addCleanup(env.stop)
        probe = self.machine.call([], required=False)
        if probe.returncode:
            reason = probe.stderr.decode()
            if any(s in reason for s in ("Function not implemented", "Operation not permitted",
                                         "Landlock ABI", "Operation not supported")):
                self.skipTest(reason)
            self.fail(reason)

    def test_stage_and_child_process_are_confined(self):
        preflight(self.machine, self.target)
        self.machine.call([self.target.binary])
        self.machine.put(self.work, "file", "allowed")
        self.assertEqual(self.machine.get(self.work, "file"), b"allowed")
        code = """
import os, subprocess, sys
os.symlink(sys.argv[1], 'link')
for operation in ['read', 'write', 'truncate']:
    try:
        if operation == 'truncate':
            os.truncate('link', 0)
        else:
            open('link', 'r' if operation == 'read' else 'w').close()
    except PermissionError:
        continue
    raise AssertionError(operation)
assert subprocess.call(['cat', 'link']) != 0
"""
        self.machine.call([sys.executable, "-c", code, str(self.secret)], self.work)
        self.assertEqual(self.secret.read_text(), "unchanged")
        with self.assertRaises(Error):
            self.machine.get(self.work, "link")
        with self.assertRaises(Error):
            self.machine.put(self.tools, "new", "denied")
        shutil.copy(self.target.binary, self.work / "copy")
        with self.assertRaises(Error):
            self.machine.call([str(self.work / "copy")])

    def test_run_with_no_machine_catalog(self):
        machine = self.root / "profile.json"
        identity = {"id": "orchestrator"}
        machine.write_text(json.dumps({"backend": identity, "configuration": compile_tree({
            "General": {"runs_directory": str(self.root / "records")},
            "Hosts": {"local": {"connection": "Local", "root": str(self.work), "directories": {"workdir": str(self.work)}}},
            "Executables": {},
        })}))
        profile = {"backend": identity, "configuration": compile_tree({"Executables": {"New": {
            "kind": "General executable", "node_id": "New", "target": "local", "binary": self.target.binary,
        }}})}

        def exchange(operation, **fields):
            message = {"version": 1, "operation": operation, **fields}
            result = subprocess.run(
                [*COMMAND,
                 "--configuration", str(machine), "exchange"],
                input=json.dumps({"request": message, "backend_profile": profile}),
                text=True, capture_output=True, check=True, timeout=30,
            )
            return json.loads(result.stdout)

        registry = exchange("describe")["result"]
        name = "orchestrator::New"
        signature = {field: value for field, value in registry[name].items()
                     if field in {"inputs", "outputs", "dynamic_ports", "file_inputs", "file_outputs"}}
        network = {"version": 1, "registry": "root", "registries": {"root": {name: signature}},
                   "backend_configuration": profile,
                   "workflow": {"nodes": {"0": {"kind": "registered", "type": name}}, "edges": {}}}
        header = registry["__backend"]
        reply = exchange("submit", network=network, configuration_digest=header["configuration_digest"],
                         registry_digest=header["registry_digest"])
        self.assertIn("result", reply)
        state = reply["result"]
        deadline = time.monotonic() + 20
        while state["state"] in {"queued", "running"} and time.monotonic() < deadline:
            time.sleep(.1)
            state = exchange("status", run_id=state["run_id"])["result"]
        self.assertEqual(state["state"], "succeeded", state)
        self.assertNotIn("export_run_bash", header["operations"])
        self.assertEqual(exchange("export_run_bash", run_id=state["run_id"])["error"]["code"],
                         "unsupported_operation")
        # Replay must respect a grant revoked since the successful run.
        with patch.dict(os.environ, {POLICY_ENV: json.dumps([
            rule for rule in self.rules if rule["path"] != str(self.tools)
        ])}):
            self.assertEqual(exchange("replay", run_id=state["run_id"])["error"]["code"],
                             "replay_unavailable")
        self.assertIn("result", exchange("logs", run_id=state["run_id"]))
        profile["configuration"]["Executables"]["New"]["binary"]["value"] = str(self.work / "copy")
        self.assertEqual(exchange("describe")["error"]["code"], "invalid_configuration")
        self.assertEqual(json.loads(machine.read_text())["configuration"]["Executables"], {})

    def test_alias_overlap_and_path_escape(self):
        (self.work / "alias").symlink_to(self.tools)
        for path, right in ((self.work / "alias" / "new", "write"), (self.secret, "read"),
                            (self.work / ".." / "work", "write"), (self.work, "execute")):
            with self.subTest(path=path), self.assertRaises(Error):
                preflight(self.machine, self.target, [(str(path), right)])
        os.environ[POLICY_ENV] = json.dumps(self.rules + [grant(self.work / "alias", "write")])
        with self.assertRaisesRegex(Error, "Overlapping"):
            preflight(self.machine, self.target)
