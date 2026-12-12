import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from protocol import configuration, configuration_digest, leaf, write

CLI = Path(__file__).with_name("orchestrator")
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
                "runs_directory": leaf(str(root / "records"), "", ""),
                "Hosts": {"local": {key: leaf(str(root), "", "") for key in ("workdir", "rundir")}},
                "Executables": {"ADAN56": {
                    key: leaf(value, "", "")
                    for key, value in {
                        "target": "local", "node_id": "ADAN56", "binary": "/bin/true",
                        "plugin": "/opt/coral/adan56.so",
                    }.items()
                }},
            }
            profile = root / "backend.config.json"
            write(profile, config)
            fields = {
                "version": 1,
                "configuration_digest": configuration_digest(configuration(config)),
                "target_type": "orchestrator::ADAN56",
                "resource_id": "requests/case.json",
            }

            def exchange(operation, **overrides):
                request = {**fields, "operation": operation, **overrides}
                result = subprocess.run(
                    [sys.executable, str(CLI), "--configuration", str(profile), "exchange"],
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
