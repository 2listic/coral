import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
import tempfile
import unittest

from orchestrator_cli import COMMAND
from protocol import configuration, configuration_digest, leaf, write

READ = "read_parameters"
WRITE = "write_parameters"


class ParameterFileEditTest(unittest.TestCase):
    def test_edit_embedded_parameters_and_preserve_the_coral_request(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            requests = root / "requests"
            requests.mkdir()
            wrapper = {
                "version": 1,
                "command": ["immutable-command", "{parameters_file}"],
                "files": {"parameters.prm": "set Time step = 0.001\n", "other": "preserved"},
            }
            path = requests / "case.json"
            write(path, wrapper)
            config = {
                "General": {"runs_directory": leaf(str(root / "records"), "", "")},
                "Hosts": {"local": {"connection": leaf("Local", "", ""), "root": leaf(str(root), "", ""),
                "directories": {key: leaf(str(root), "", "") for key in ("workdir", "rundir")}}},
                "Executables": {"ADAN56": {
                    key: leaf(value, "", "")
                    for key, value in {
                        "kind": "V1 compatible backend", "transport": "CLI", "target": "local", "node_id": "ADAN56", "binary": "/bin/true",

                    }.items()
                }},
            }
            profile = root / "backend.config.json"
            write(profile, {"backend": {"id": "orchestrator"}, "configuration": config})
            fields = {
                "version": 1,
                "configuration_digest": configuration_digest(configuration(config)),
                "target_type": "orchestrator::ADAN56",
                "resource_id": "requests/case.json",
            }

            def exchange(operation, **overrides):
                request = {**fields, "operation": operation, **overrides}
                result = subprocess.run(
                    [*COMMAND, "--configuration", str(profile), "exchange"],
                    input=json.dumps(request), encoding="utf-8", capture_output=True, check=True,
                )
                return json.loads(result.stdout)

            file = exchange(READ)["result"]
            tree = file["parameters"]
            self.assertEqual(tree["Time step"]["value"], "0.001")
            tree["Time step"]["value"] = "0.002"
            edited = "set Time step = 0.002\n"
            update = {"expected_revision": file["revision"], "parameters": tree}
            saved = exchange(WRITE, **update)["result"]
            self.assertNotEqual(saved["revision"], file["revision"])
            self.assertEqual(exchange(WRITE, **update)["error"]["code"], "parameter_conflict")
            wrapper["files"]["parameters.prm"] = edited
            self.assertEqual(json.loads(path.read_text()), wrapper)
            self.assertEqual(exchange(READ, resource_id="{workdir}/requests/case.json")["result"]["parameters"]["Time step"]["value"], "0.002")
            self.assertEqual(exchange(READ, resource_id="../case.json")["error"]["code"], "invalid_parameter_path")
            (requests / "symlink.json").symlink_to(path)
            self.assertEqual(exchange(READ, resource_id="requests/symlink.json")["error"]["code"], "parameter_file_access")

    def test_editor_only_defaults_and_concurrent_writes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            profile = root / "backend.json"
            resource = root / "controls.json"
            tree = {"Method": {"value": "CG", "default_value": "CG", "documentation": "",
                               "editor": {"kind": "selection", "choices": ["CG", "LU", "GMRES"]}}}
            write(resource, tree)
            config = {
                "General": {"runs_directory": leaf(str(root / "records"), "", "")},
                "Hosts": {"local": {"connection": leaf("Local", "", ""), "root": leaf(str(root), "", ""),
                "directories": {key: leaf(str(root), "", "") for key in ("workdir", "rundir")}}},
                "Executables": {"Solver": {
                    key: leaf(value, "", "") for key, value in {
                        "kind": "V1 compatible backend", "transport": "CLI", "target": "local", "node_id": "Solver", "binary": "/bin/true",

                    }.items()
                }},
            }
            write(profile, {"backend": {"id": "orchestrator"}, "configuration": config})
            fields = {
                "version": 1, "configuration_digest": configuration_digest(configuration(config)),
                "resource_id": resource.name, "target_type": "orchestrator::Solver",
            }

            def exchange(operation, **overrides):
                result = subprocess.run(
                    [*COMMAND, "--configuration", profile, "exchange"],
                    input=json.dumps({**fields, **overrides, "operation": operation}),
                    capture_output=True, check=True, text=True, timeout=15,
                )
                return json.loads(result.stdout)

            before = exchange(READ)["result"]
            self.assertEqual(before["parameters"], tree)

            def save(value):
                return exchange(WRITE, expected_revision=before["revision"],
                                parameters={"Method": {**tree["Method"], "value": value,
                                                       "default_value": "edit-must-not-change-default"}})

            self.assertEqual(save("unsupported")["error"]["code"], "invalid_parameters")
            with ThreadPoolExecutor(max_workers=2) as pool:
                results = list(pool.map(save, ("LU", "GMRES")))
            self.assertEqual(sum("result" in response for response in results), 1)
            self.assertEqual([response["error"]["code"] for response in results if "error" in response],
                             ["parameter_conflict"])
            after = exchange(READ)["result"]
            self.assertIn(after["parameters"]["Method"]["value"], {"LU", "GMRES"})
            self.assertEqual(after["parameters"]["Method"]["default_value"], "CG")
            self.assertEqual(after["parameters"]["Method"]["editor"], tree["Method"]["editor"])
