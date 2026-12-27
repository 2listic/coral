"""Read a typed scalar from an input JSON document."""

import json
import math
import re

from primitive_values import primitive_scalar, scalar_text
from protocol import Error


def pointer_parts(pointer, qid):
    if pointer == "":
        return []
    if not pointer.startswith("/") or re.search(r"~(?![01])", pointer):
        raise Error("invalid_parameters", f"{qid}: expected a JSON Pointer, such as /result",
                    qualified_id=qid)
    return [part.replace("~1", "/").replace("~0", "~") for part in pointer[1:].split("/")]


def selection_options(text, qid):
    try:
        options = json.loads(text)
    except ValueError:
        options = None
    if (
        not isinstance(options, list) or not options
        or any(not isinstance(item, str) or not item for item in options)
        or len(set(options)) != len(options)
    ):
        raise Error("invalid_parameters", f"{qid}: use a JSON array of distinct selection options",
                    qualified_id=qid)
    return options


def read_json_value(contents, pointer, output, options, qid):
    try:
        value = json.loads(contents)
    except (ValueError, RecursionError) as error:
        raise Error("invalid_json", f"{qid}: cannot parse the input JSON: {error}",
                    qualified_id=qid) from error
    for part in pointer_parts(pointer, qid):
        if isinstance(value, dict) and part in value:
            value = value[part]
        elif isinstance(value, list) and re.fullmatch(r"0|[1-9][0-9]{0,18}", part) and int(part) < len(value):
            value = value[int(part)]
        else:
            raise Error("missing_json_field", f"{qid}: JSON Pointer {pointer!r} does not exist",
                        qualified_id=qid)

    kinds = {"std::string": (str,), "selection": (str,), "bool": (bool,),
             "int": (int,), "double": (int, float)}
    if (
        type(value) not in kinds[output]
        or (output == "selection" and value not in options)
        or (type(value) is float and not math.isfinite(value))
    ):
        kind = "string" if output == "std::string" else output
        raise Error("invalid_json_value", f"{qid}: JSON field {pointer!r} is not a valid {kind}",
                    qualified_id=qid)
    if output in {"std::string", "selection", "bool"}:
        return value
    return primitive_scalar(scalar_text(value), output, qid)
