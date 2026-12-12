"""Translate a backend-owned parameter document to and from the editor tree."""

import json
from pathlib import PurePosixPath

from parameter_files import parse_prm, validate_parameter_values
from protocol import Error, check, encode, leaf, parameter_text


def yaml_codec():
    try:
        import yaml
    except ImportError as error:
        raise Error("missing_dependency", "YAML parameter files require PyYAML") from error
    return yaml


def editor_tree(document):
    result = {}
    for key, value in document.items():
        if not isinstance(key, str) or key == "__extra":
            raise ValueError("Parameter names must be strings other than the reserved __extra key")
        if isinstance(value, dict):
            result[key] = editor_tree(value)
            continue
        pattern = {bool: "[Bool]", int: "[Integer]", float: "[Double]"}.get(type(value), "[Anything]")
        text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, allow_nan=False)
        result[key] = leaf(text, pattern, "")
    return result


def template_for(target, machine, source=None):
    """Return the editor defaults and, for a plain document, its value types."""
    name = source or target.parameter_template
    if not name:
        return {}, None
    return parse_template(name, machine.get("/", name).decode("utf-8"))


def parse_template(name, text):
    try:
        suffix = PurePosixPath(name).suffix
        if suffix == ".prm":
            return parse_prm(text), None
        if suffix in {".yaml", ".yml"}:
            yaml = yaml_codec()
            try:
                document = yaml.safe_load(text)
            except yaml.YAMLError as error:
                raise ValueError(str(error)) from error
        elif suffix == ".json":
            document = json.loads(text)
            try:
                check("parameters", document, "invalid_parameters")
            except Error:
                pass
            else:
                return document, None
        else:
            raise ValueError("Expected a PRM, JSON or YAML template")
        if not isinstance(document, dict):
            raise ValueError("Expected a mapping at the root of the template")
        return editor_tree(document), document
    except (ValueError, TypeError) as error:
        raise Error("invalid_parameters", f"{name}: {error}") from error


def merge_tree(defaults, overrides):
    merged = dict(defaults)
    for key, item in overrides.items():
        if key == "__extra":
            continue
        previous = merged.get(key, {})
        if isinstance(item.get("value"), str) or isinstance(previous.get("value"), str):
            merged[key] = item
        else:
            merged[key] = merge_tree(previous, item)
    return merged


def plain_values(tree, prototype):
    result = {}
    for key, item in tree.items():
        if key == "__extra":
            continue
        if not isinstance(item.get("value"), str):
            sample = prototype.get(key, {})
            result[key] = plain_values(item, sample if isinstance(sample, dict) else {})
            continue
        value = item["value"]
        pattern = item.get("pattern", "")
        if key not in prototype:
            sample = {"[Bool]": False, "[Integer]": 0, "[Double]": 0.0}.get(pattern, "")
        else:
            sample = prototype[key]
        if isinstance(sample, str):
            result[key] = value
            continue
        decoded = json.loads(value)
        if type(decoded) is not type(sample) and not (type(sample) is float and type(decoded) is int):
            raise ValueError(f"{key}: expected a {type(sample).__name__} value")
        result[key] = decoded
    return result


def render_parameters(stage, machine, source=None):
    target = stage.target
    filename = target.parameter_file
    defaults, prototype = template_for(target, machine, source)
    tree = merge_tree(defaults, stage.choices["parameters"])
    validate_parameter_values(defaults, tree, stage.qid)
    try:
        if filename.endswith(".prm") or (filename.endswith(".json") and prototype is None):
            return parameter_text(tree, filename)
        document = plain_values(tree, prototype or {})
        if filename.endswith(".json"):
            return encode(document)
        return yaml_codec().safe_dump(document, allow_unicode=True, sort_keys=False)
    except ValueError as error:
        raise Error("invalid_parameters", f"{stage.qid}: {error}", qualified_id=stage.qid) from error
