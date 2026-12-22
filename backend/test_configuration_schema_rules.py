"""The configuration schema's value rules agree with the backend's own checks of the same fields."""

import json
from pathlib import Path
import re
import unittest

from executable_ports import PORT_NAME, relative_path
from json_values import pointer_parts
from protocol import Error

SCHEMA = json.loads(Path(__file__).with_name("configuration.schema.json").read_text(encoding="utf-8"))
PORT = SCHEMA["$defs"]["port"]["properties"]

SAMPLES = [
    "", "a", "a.json", "dir/a.json", "/abs", "a//b", "./a", "a/.", "../a", "a/../b", "..a", ".hidden",
    "a{b}", "a\\b", "a\nb", "a\x00b", "1abc", "_x", "x-y", "/result", "/a~0b", "/a~1b", "/a~2", "result",
    "/", "~",
]


def pointer_accepted(text):
    try:
        pointer_parts(text, "check")
    except Error:
        return False
    return True


class ConfigurationSchemaRulesTest(unittest.TestCase):
    def test_value_patterns_accept_what_the_backend_accepts(self):
        rules = {
            "outputs.*.path": (PORT["path"]["properties"]["value"]["pattern"], relative_path),
            "outputs.*.from.file": (
                PORT["from"]["properties"]["file"]["properties"]["value"]["pattern"],
                lambda text: PORT_NAME.fullmatch(text) is not None,
            ),
            "JSON Pointer": (SCHEMA["$defs"]["jsonPointer"]["properties"]["value"]["pattern"], pointer_accepted),
        }
        for field, (pattern, backend_accepts) in rules.items():
            for text in SAMPLES:
                with self.subTest(field=field, value=text):
                    # JSON Schema's pattern is unanchored, as re.search.
                    self.assertEqual(re.search(pattern, text) is not None, backend_accepts(text))


if __name__ == "__main__":
    unittest.main()
