"""Configuration schema diagnostics and agreement with runtime parsers."""

import json
from pathlib import Path
import re
import unittest

from executable_ports import compile_tree, relative_path
from json_values import pointer_parts
from protocol import Error, configuration, configuration_digest, validate_configuration

SCHEMA = json.loads((Path(__file__).resolve().parents[1] / "configuration.schema.json").read_text(encoding="utf-8"))
PORT = SCHEMA["$defs"]["port"]["properties"]

SAMPLES = [
    "", "a", "a.json", "dir/a.json", "/abs", "a//b", "./a", "a/.", "../a", "a/../b", "..a", ".hidden",
    "a{b}", "a\\b", "a\nb", "a\x00b", "1abc", "_x", "x-y", "/result", "/a~0b", "/a~1b", "/a~2", "result",
    "/", "~", "file\n",
]


def pointer_accepted(text):
    try:
        pointer_parts(text, "check")
    except Error:
        return False
    return True


class ConfigurationSchemaRulesTest(unittest.TestCase):
    def setUp(self):
        self.program = {"kind": "General executable", "node_id": "Program", "binary": "/bin/true", "target": "local"}
        self.settings = {
            "General": {"runs_directory": "/records"},
            "Hosts": {"local": {"connection": "Local", "root": "/work", "directories": {"workdir": "/work", "rundir": "/runs"}}},
            "Executables": {"Program": self.program},
        }

    def test_nested_schema_violations_use_field_paths_and_rule_descriptions(self):
        self.program.update(
            inputs={"flag": {"type": "bool", "path": "input"}},
            outputs={
                "data": {"type": "file", "path": "../data"},
                "count": {"type": "int", "from": {"file": "bad-name", "json_pointer": "~2"}},
            },
            plugin_id="unassigned",
        )
        with self.assertRaises(Error) as caught:
            configuration(compile_tree(self.settings))
        self.assertEqual(caught.exception.code, "invalid_configuration")
        path = PORT["path"]["properties"]["value"]
        file = PORT["from"]["properties"]["file"]["properties"]["value"]
        pointer = SCHEMA["$defs"]["jsonPointer"]["properties"]["value"]
        self.assertCountEqual(str(caught.exception).splitlines(), [
            "Executables / Program / inputs / flag / path: This field is not allowed here.",
            "Executables / Program / outputs / data / path: " + path["description"],
            "Executables / Program / outputs / count / from / json_pointer: " + pointer["description"],
            "Executables / Program / outputs / count / from / file: " + file["description"],
            "Executables / Program / plugin_id: This entry is not allowed here.",
        ])

    def test_keys_of_reads_the_current_tree_and_ignores_editor_metadata(self):
        tree = compile_tree(self.settings)
        tree["Hosts"]["__extra"] = True
        tree["Executables"]["__extra"] = True
        configuration(tree)
        tree["Executables"]["Program"]["target"]["value"] = "__extra"
        with self.assertRaisesRegex(Error, "Program / target: Choose a configured execution environment"):
            configuration(tree)
        tree["Executables"]["Program"]["target"]["value"] = "remote"
        with self.assertRaisesRegex(Error, "Program / target: Choose a configured execution environment"):
            configuration(tree)
        tree["Hosts"]["remote"] = tree["Hosts"].pop("local")
        configuration(tree)

    def test_schema_rejects_trailing_newlines_in_paths_and_identifiers(self):
        self.program.update(binary="/bin/true\n", node_id="Program\n")
        with self.assertRaises(Error) as caught:
            configuration(compile_tree(self.settings))
        self.assertIn("Program / binary:", str(caught.exception))
        self.assertIn("Program / node_id: Letters", str(caught.exception))

    def test_file_references_still_require_a_declared_output(self):
        self.program["outputs"] = {"x": {"type": "int", "from": {"file": "missing", "json_pointer": ""}}}
        with self.assertRaisesRegex(Error, "must name a declared file output"):
            configuration(compile_tree(self.settings))

    def test_validation_locates_semantic_errors_and_bridge_restrictions(self):
        from service_policy import check_service_candidate

        current = configuration(compile_tree(self.settings))
        for changes, path in [
            ({"instance_argv": True}, ["instance_argv"]),
            ({"script_directory": "/scripts"}, ["script_directory"]),
            ({"outputs": {"x": {"type": "selection", "choices": '["a", "a"]', "from": {"stdout_json": ""}}}},
             ["outputs", "x", "choices"]),
            ({"outputs": {"x": {"type": "int", "from": {"file": "missing", "json_pointer": ""}}}},
             ["outputs", "x", "from", "file"]),
            ({"outputs": {key: {"type": "file", "path": "duplicate"} for key in ("x", "y")}},
             ["outputs", "y", "path"]),
        ]:
            with self.subTest(path=path):
                draft = {**self.settings, "Executables": {"Program": {**self.program, **changes}}}
                request = {"configuration": compile_tree(draft), "configuration_digest": configuration_digest(current)}
                result = validate_configuration(request, current, check_service_candidate)
                self.assertFalse(result["valid"])
                self.assertEqual(result["problems"][0]["path"], ["Executables", "Program", *path])

    def test_http_policy_applies_to_every_linked_profile(self):
        from copy import deepcopy
        from service_policy import check_linked_profiles
        from protocol import IDENTITY, LINKED_PROFILE_FEATURE

        example = Path(__file__).resolve().parents[1] / "examples" / "browser-demo.profile.json"
        tree = compile_tree(json.loads(example.read_text()))
        machine = configuration(tree)
        first = {"node_path": ["first"], "document": {"backend": IDENTITY, "configuration": tree}}
        child = deepcopy(first)
        child["node_path"] = ["second"]
        network = {"extensions": {LINKED_PROFILE_FEATURE: [first, child]}}
        with self.assertRaisesRegex(Error, "does not accept linked"):
            check_linked_profiles(network, None, edit_demo=False)
        program = child["document"]["configuration"]["Executables"]["CountLines"]
        program["argv"]["0"]["value"] = "-w"
        check_linked_profiles(network, machine, edit_demo=True)
        program["node_id"]["value"] = "Other"
        with self.assertRaisesRegex(Error, "count setting"):
            check_linked_profiles(network, machine, edit_demo=True)
        check_linked_profiles(network, machine, edit_demo=False)
        program["instance_argv"] = {**program["node_id"], "value": "true"}
        with self.assertRaisesRegex(Error, "instance argv"):
            check_linked_profiles(network, machine, edit_demo=False)

    def test_value_patterns_agree_with_runtime_parsers(self):
        rules = {
            "outputs.*.path": (PORT["path"]["properties"]["value"]["pattern"], relative_path),
            "JSON Pointer": (SCHEMA["$defs"]["jsonPointer"]["properties"]["value"]["pattern"], pointer_accepted),
        }
        for field, (pattern, backend_accepts) in rules.items():
            for text in SAMPLES:
                with self.subTest(field=field, value=text):
                    # JSON Schema's pattern is unanchored, as re.search.
                    self.assertEqual(re.search(pattern, text) is not None, backend_accepts(text))


if __name__ == "__main__":
    unittest.main()
