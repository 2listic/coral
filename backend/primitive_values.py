"""Evaluate primitive formulas over a value and its explicitly connected input."""

import json
import math
import re

from protocol import Error

REFERENCE = r"\{([^{}]+)\}"
TOKEN = r'\{[^{}]+\}|"(?:\\.|[^"\\])*"|true|false|-?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?'
BOOLEAN_TERM = re.compile(rf"\s*(?P<left>{TOKEN})(?:\s*==\s*(?P<right>{TOKEN}))?\s*(?P<or>\||$)")


def primitive_scalar(text, kind, qid):
    """Convert canonical parameter text to an exact, JSON-safe primitive."""
    if kind == "string":
        return text
    if kind == "bool" and text in {"true", "false"}:
        return text == "true"
    if kind in {"int", "unsigned int"} and re.fullmatch(r"[+-]?[0-9]{1,10}", text):
        value = int(text)
        minimum, maximum = (0, 2**32) if kind == "unsigned int" else (-(2**31), 2**31)
        if minimum <= value < maximum:
            return value
    if kind == "double" and re.fullmatch(
        r"[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?", text
    ):
        value = float(text)
        if math.isfinite(value):
            return value
    raise Error("invalid_parameters", f"{qid}: {text!r} is invalid for a {kind} value", qualified_id=qid)


def scalar_text(value):
    return value if isinstance(value, str) else json.dumps(value, allow_nan=False)


def configuration_scalar(parameter, qid):
    from public_registry import editor_tree

    pattern = parameter.get("pattern_description", "")
    match = re.match(r"\[(Bool|Integer|Double)(?:\]|\s)", pattern)
    kinds = {"Bool": "bool", "Integer": "int", "Double": "double"}
    kind = kinds[match[1]] if match else "string"
    if editor_tree({"field": parameter})["field"].get("editor", {}).get("port_type") == "unsigned int":
        kind = "unsigned int"
    return primitive_scalar(parameter["value"], kind, qid)


def evaluate_expression(expression, value, kind, upstream_configuration, qid):
    def fail(message):
        return Error("invalid_parameters", f"{qid}: {message}", qualified_id=qid)

    def reference(name):
        if name == "value":
            return value
        prefix = "input_node1.config."
        if not name.startswith(prefix):
            raise fail(f"Unknown expression reference {{{name}}}")
        if upstream_configuration is None:
            raise fail(f"{{{name}}} requires a connected value input")
        path = name.removeprefix(prefix).split(".")
        field = upstream_configuration
        if path[0] not in field:
            field = field.get("parameters", {})
        for part in path:
            field = field.get(part) if isinstance(field, dict) else None
        if not isinstance(field, dict) or not isinstance(field.get("value"), str):
            raise fail(f"No effective configuration value for {{{name}}}")
        return configuration_scalar(field, qid)

    if kind != "bool":
        if any(brace in re.sub(REFERENCE, "", expression) for brace in "{}"):
            raise fail("Malformed expression reference")
        text = re.sub(REFERENCE, lambda match: scalar_text(reference(match[1])), expression)
        return primitive_scalar(text, kind, qid)

    def operand(token):
        placeholder = re.fullmatch(REFERENCE, token)
        if placeholder:
            return reference(placeholder[1])
        try:
            return json.loads(token)
        except ValueError as error:
            raise fail(f"Invalid Boolean operand {token!r}") from error

    offset = 0
    accepted = False
    while True:
        term = BOOLEAN_TERM.match(expression, offset)
        if not term:
            raise fail("Use Boolean values, == comparisons and | disjunctions")
        left = operand(term["left"])
        if term["right"] is not None:
            right = operand(term["right"])
            left = type(left) is type(right) and left == right
        if not isinstance(left, bool):
            raise fail("A Boolean term must be true, false or a comparison")
        accepted = accepted or left
        if not term["or"]:
            return accepted
        offset = term.end()
