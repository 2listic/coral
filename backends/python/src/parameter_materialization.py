"""Translate a backend-owned parameter document to and from the editor tree."""

import json
from pathlib import PurePosixPath

from jsonschema import Draft202012Validator
from jsonschema.exceptions import SchemaError
from referencing import Registry
from referencing.exceptions import Unresolvable
from referencing.jsonschema import DRAFT202012

from file_ports import REFERENCE
from parameter_files import INTEGER_PATTERN, NUMBER_PATTERN, parse_prm, validate_parameter_values
from protocol import Error, check, encode, leaf, parameter_text
from public_registry import editor_tree as public_tree


def yaml_codec():
    try:
        import yaml
    except ImportError as error:
        raise Error("missing_dependency", "YAML parameter files require PyYAML") from error
    return yaml


def parameter_tree(document):
    result = {}
    for key, value in document.items():
        if not isinstance(key, str) or key == "__extra":
            raise ValueError("Parameter names must be strings other than the reserved __extra key")
        if isinstance(value, dict):
            result[key] = parameter_tree(value)
            continue
        pattern = {bool: "[Bool]", int: "[Integer]", float: "[Double]"}.get(type(value), "[Anything]")
        text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, allow_nan=False)
        result[key] = leaf(text, pattern, "")
    return result


def template_for(target, machine, source=None):
    """Return the editor defaults and, for a plain document, its value types."""
    name = target.parameter_template or source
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
        return parameter_tree(document), document
    except (ValueError, TypeError) as error:
        raise Error("invalid_parameters", f"{name}: {error}") from error


def template_schema(tree, prototype, *, allow_missing=False):
    """Derive a closed schema over the string-valued ParameterTree."""
    constraints = {
        "boolean": {"enum": ["true", "false"]},
        "integer": {"pattern": INTEGER_PATTERN},
        "number": {"pattern": NUMBER_PATTERN},
    }

    def section(entries, samples):
        properties = {}
        for key, entry in entries.items():
            if key == "__extra":
                continue
            sample = samples.get(key)
            if not isinstance(entry.get("value"), str):
                properties[key] = section(entry, sample if isinstance(sample, dict) else {})
                continue
            editor = entry.get("editor", {})
            value = {"type": "string", **constraints.get(editor.get("kind"), {})}
            if editor.get("kind") == "selection" and not entry.get("selection_options"):
                value["enum"] = editor["choices"]
            if type(sample) is int:
                value["pattern"] = r"^-?(?:0|[1-9][0-9]*)$"
            elif type(sample) is float:
                value["pattern"] = r"^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$"
            elif isinstance(sample, list):
                value.update(pattern=r"^\s*\[[\s\S]*\]\s*$", contentMediaType="application/json",
                             contentSchema={"type": "array"})
            elif key in samples and sample is None:
                value["pattern"] = r"^\s*null\s*$"
            if allow_missing:
                # The editor needs a blank field even when the schema has no default.
                value = {"anyOf": [value, {"const": ""}]}
            properties[key] = {"type": "object", "properties": {"value": value}, "required": ["value"]}
        return {
            "type": "object", "required": [] if allow_missing else list(properties),
            "properties": {**properties, "__extra": {"type": "boolean"}},
            "additionalProperties": allow_missing,
        }

    return {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object", "required": ["parameters"],
        "properties": {"parameters": section(tree, prototype or {})},
    }


def template_preview(tree, prototype, *, has_template):
    inherited = public_tree(tree)
    result = {"inherited_configuration": {"parameters": inherited}}
    if has_template:
        result["configuration_schema"] = template_schema(inherited, prototype)
    return result


def parse_parameter_schema(name, text):
    """Load a 2020-12 schema for the generated plain JSON/YAML object."""
    try:
        schema = json.loads(text)
        if not isinstance(schema, dict) or schema.get("type", "object") != "object":
            raise ValueError("the parameter schema must define an object")
        Draft202012Validator.check_schema(schema)
        if "$schema" in schema and schema["$schema"].removesuffix("#") != Draft202012Validator.META_SCHEMA["$id"]:
            raise ValueError("expected JSON Schema Draft 2020-12")
        return schema
    except (ValueError, SchemaError) as error:
        message = error.message if isinstance(error, SchemaError) else str(error)
        raise Error("invalid_parameters", f"{name}: {message}") from error


def schema_projection(schema, resolver, ancestors):
    """Resolve local references for editor hints, leaving validation to JSON Schema."""
    spec = {}
    while isinstance(schema, dict) and id(schema) not in ancestors:
        ancestors = ancestors | {id(schema)}
        spec = {**schema, **spec}
        if "$ref" not in schema:
            break
        try:
            target = resolver.lookup(schema["$ref"])
        except Unresolvable as error:
            raise ValueError(f"unresolved JSON Schema reference: {error}") from error
        schema, resolver = target.contents, target.resolver
    return spec, resolver, ancestors


def schema_parameters(schema, *, preview=False, values=None, resolver=None, ancestors=frozenset()):
    """Project declared object fields into the editor tree without inventing defaults."""
    if resolver is None:
        resolver = Registry().resolver_with_root(DRAFT202012.create_resource(schema))
    schema, resolver, ancestors = schema_projection(schema, resolver, ancestors)
    samples = {"string": "", "integer": 0, "number": 0.0, "boolean": False, "array": [], "null": None}
    kinds = {"integer": "integer", "number": "number", "boolean": "boolean"}
    default = schema.get("default", {})
    if not isinstance(default, dict):
        raise ValueError("expected an object default")
    values = {**default, **(values or {})}
    tree, prototype = {}, {}
    for key, spec in schema.get("properties", {}).items():
        if spec is False:
            continue
        if spec is True:
            spec = {}
        if key == "__extra":
            raise ValueError("the parameter name __extra is reserved")
        # A field can introduce a local resource before referring to another field.
        field_resolver = resolver.in_subresource(DRAFT202012.create_resource(spec))
        spec, field_resolver, field_ancestors = schema_projection(spec, field_resolver, ancestors)
        kind = spec.get("type")
        if kind == "object" or "properties" in spec:
            supplied = values.get(key)
            if key in values and not isinstance(supplied, dict):
                raise ValueError(f"{key}: expected an object default")
            properties = {key: value for key, value in spec.items() if key != "$ref"}
            branch, shape = schema_parameters(
                properties, preview=preview, values=supplied,
                resolver=field_resolver, ancestors=field_ancestors,
            )
            prototype[key] = shape
            if branch or key in values or "default" in spec or preview:
                tree[key] = branch
            continue
        supplied = key in values or "default" in spec
        choices = spec.get("enum", [])
        example = samples.get(kind, choices[0] if choices else "") if isinstance(kind, str) else ""
        value = values.get(key, spec.get("default", example))
        if isinstance(kind, str) and kind in samples:
            prototype[key] = example
        elif supplied:
            prototype[key] = value
        if not (supplied or preview):
            continue
        text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, allow_nan=False)
        entry = leaf(text if supplied else "", "[Anything]", spec.get("description", ""))
        if choices and all(isinstance(choice, str) and choice for choice in choices):
            entry["editor"] = {"kind": "selection", "choices": choices}
        elif isinstance(kind, str) and kind in kinds:
            entry["editor"] = {"kind": kinds[kind]}
            if kind in {"integer", "number"}:
                entry["editor"].update({field: spec[field] for field in ("minimum", "maximum") if field in spec})
        tree[key] = entry
    for key, value in values.items():
        if key in tree:
            continue
        if key == "__extra":
            raise ValueError("the parameter name __extra is reserved")
        tree.update(parameter_tree({key: value}))
        prototype[key] = value
    return tree, prototype


def merge_prototypes(template, declared):
    merged = dict(template)
    for key, value in declared.items():
        previous = merged.get(key)
        merged[key] = (merge_prototypes(previous, value)
                       if isinstance(previous, dict) and isinstance(value, dict) else value)
    return merged


def schema_preview(schema, tree, prototype):
    defaults, shape = schema_parameters(schema, preview=True)
    inherited = public_tree(merge_tree(defaults, tree))
    return {
        "inherited_configuration": {"parameters": inherited},
        "configuration_schema": template_schema(inherited, merge_prototypes(prototype or {}, shape),
                                                allow_missing=True),
    }


def validate_schema_document(schema, document):
    try:
        error = next(Draft202012Validator(schema, registry=Registry()).iter_errors(document), None)
    except Unresolvable as error:
        raise ValueError(f"unresolved JSON Schema reference: {error}") from error
    if error is not None:
        raise ValueError(f"{error.json_path}: {error.message}")


def check_schema_output(filename):
    if filename is not None and filename.endswith(".prm"):
        raise Error("invalid_parameters", "A JSON Schema requires a JSON or YAML output")


def validate_resolved_parameter_schema(stage, machine, source, text):
    """Validate path-expanded values before materializing the output file."""
    try:
        schema = parse_parameter_schema(source, machine.get("/", source).decode("utf-8"))
        document = (json.loads(text) if stage.target.parameter_file.endswith(".json")
                    else yaml_codec().safe_load(text))
        validate_schema_document(schema, document)
    except ValueError as error:
        raise Error("invalid_parameters", f"{stage.qid}: {error}", qualified_id=stage.qid) from error


def validate_template(schema, tree):
    error = next(Draft202012Validator(schema).iter_errors({"parameters": tree}), None)
    if error is None:
        return
    path = list(error.absolute_path)
    if error.validator == "additionalProperties" and not isinstance(error.instance.get("value"), str):
        unknown = sorted(error.instance.keys() - error.schema["properties"].keys())
        path.append(unknown[0])
        message = "parameter is absent from the current template"
    else:
        if path[-1:] == ["value"]:
            path.pop()
        message = "value or section is incompatible with the current template"
    raise ValueError(f"{' / '.join(path)}: {message}")


def merge_tree(defaults, overrides):
    merged = dict(defaults)
    for key, item in overrides.items():
        if key == "__extra":
            continue
        previous = merged.get(key, {})
        if isinstance(previous.get("value"), str) and isinstance(item.get("value"), str):
            merged[key] = {**previous, "value": item["value"]}
        elif isinstance(item.get("value"), str) or isinstance(previous.get("value"), str):
            merged[key] = item
        else:
            merged[key] = merge_tree(previous, item)
    return merged


def plain_values(tree, prototype, path=("parameters",)):
    result = {}
    for key, item in tree.items():
        if key == "__extra":
            continue
        if not isinstance(item.get("value"), str):
            sample = prototype.get(key, {})
            result[key] = plain_values(item, sample if isinstance(sample, dict) else {}, (*path, key))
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
        try:
            decoded = json.loads(value)
        except ValueError as exc:
            raise ValueError(f"{' / '.join((*path, key))}: expected a {type(sample).__name__} value") from exc
        if type(decoded) is not type(sample) and not (type(sample) is float and type(decoded) is int):
            raise ValueError(f"{' / '.join((*path, key))}: expected a {type(sample).__name__} value")
        result[key] = decoded
    return result


def render_parameters(stage, machine, source=None, schema_source=None):
    target = stage.target
    filename = target.parameter_file
    defaults, prototype = template_for(target, machine, source)
    schema_source = target.parameter_schema or schema_source
    try:
        schema = None
        if schema_source:
            check_schema_output(filename)
            schema = parse_parameter_schema(schema_source, machine.get("/", schema_source).decode("utf-8"))
            schema_defaults, shape = schema_parameters(schema)
            defaults = merge_tree(schema_defaults, defaults)
            prototype = merge_prototypes(prototype or {}, shape)
        tree = merge_tree(defaults, stage.choices["parameters"])
        if schema is None and (source or target.parameter_template):
            validate_template(template_schema(public_tree(defaults), prototype), tree)
        validate_parameter_values(defaults, tree, stage.qid)
        document = plain_values(tree, prototype) if prototype is not None else None
        if schema is not None and not REFERENCE.search(encode(document)):
            validate_schema_document(schema, document)
        if filename.endswith(".prm") or (filename.endswith(".json") and prototype is None):
            return parameter_text(tree, filename)
        if document is None:
            document = plain_values(tree, {})
        if filename.endswith(".json"):
            return encode(document)
        return yaml_codec().safe_dump(document, allow_unicode=True, sort_keys=False)
    except ValueError as error:
        raise Error("invalid_parameters", f"{stage.qid}: {error}", qualified_id=stage.qid) from error
