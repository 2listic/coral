"""Declared executable arguments and typed ports."""

import json
import re
from pathlib import PurePosixPath

PORT_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
REFERENCE = re.compile(r"\{(inputs|outputs|config)\.([^{}]+)\}")
TYPES = {"file": "orchestrator::file", "int": "int", "double": "double",
         "bool": "bool", "string": "std::string", "selection": "selection"}


def normalize_profile(tree, leaf):
    """Accept plain JSON at the executable interface boundary."""
    def normalize(value):
        if isinstance(value, dict):
            if (isinstance(value.get("value"), str)
                    and {"default_value", "documentation"} <= value.keys()
                    and ("editor" in value or {"pattern", "pattern_description"} <= value.keys())):
                return value
            return {key: normalize(item) for key, item in value.items()}
        if isinstance(value, list):
            value = json.dumps(value, ensure_ascii=False)
        elif not isinstance(value, str):
            value = json.dumps(value)
        return leaf(value, "[Anything]", "")

    executables = tree.get("Executables", {})
    if not isinstance(executables, dict):
        return tree
    normalized = {}
    for name, spec in executables.items():
        if isinstance(spec, dict):
            spec = dict(spec)
            if isinstance(spec.get("argv"), list):
                spec["argv"] = dict(zip(map(str, range(len(spec["argv"]))), spec["argv"]))
            for field in ("inputs", "outputs", "argv", "config", "legacy_file_ports"):
                if field in spec:
                    spec[field] = normalize(spec[field])
        normalized[name] = spec
    return {**tree, "Executables": normalized}


def relative_path(path):
    return (
        isinstance(path, str) and bool(path)
        and not PurePosixPath(path).is_absolute()
        and not any(part in {"", ".", ".."} for part in path.split("/"))
        and not any(ch in path for ch in "\x00\r\n{}\\")
    )


def parse_interface(spec, label):
    from json_values import pointer_parts, selection_options
    from protocol import Error

    def fail(message):
        return Error("invalid_configuration", f"{label}: {message}")

    ports = {}
    for side in ("inputs", "outputs"):
        ports[side] = {}
        definitions = spec.get(side, {})
        if not isinstance(definitions, dict):
            raise fail(f"{side} must be an object")
        for name, entry in definitions.items():
            if isinstance(entry, str):
                entry = {"type": entry}
            if not PORT_NAME.fullmatch(name) or not isinstance(entry, dict):
                raise fail(f"invalid {side} declaration {name!r}")
            kind = entry.get("type")
            if not isinstance(kind, str) or kind not in TYPES:
                raise fail(f"{side}.{name} has an unknown type")
            fields = {"type"}
            result = {"type": TYPES[kind]}
            if kind == "selection":
                fields.add("choices")
                result["choices"] = selection_options(entry.get("choices", ""), label)
            if side == "outputs" and kind == "file":
                fields.add("path")
                path = entry.get("path")
                if not relative_path(path):
                    raise fail(f"outputs.{name}.path must be a relative file path")
                result["path"] = path
            elif side == "outputs":
                fields.add("from")
                source = entry.get("from")
                if not isinstance(source, dict) or source.keys() not in (
                    {"stdout_json"}, {"file", "json_pointer"}
                ):
                    raise fail(f"outputs.{name}.from must declare stdout_json or file and json_pointer")
                if "file" in source and not (isinstance(source["file"], str) and PORT_NAME.fullmatch(source["file"])):
                    raise fail(f"outputs.{name}.from.file must name a file output")
                pointer = source.get("stdout_json", source.get("json_pointer"))
                if not isinstance(pointer, str):
                    raise fail(f"outputs.{name}.from must specify a JSON Pointer")
                pointer_parts(pointer, label)
                result["from"] = source
            if entry.keys() - fields:
                raise fail(f"unknown settings on {side}.{name}")
            ports[side][name] = result

    file_paths = [port["path"] for port in ports["outputs"].values() if "path" in port]
    if len(file_paths) != len(set(file_paths)):
        raise fail("file output paths must be distinct")
    for name, port in ports["outputs"].items():
        source = port.get("from", {})
        if "file" in source and "path" not in ports["outputs"].get(source["file"], {}):
            raise fail(f"outputs.{name}.from.file must name a declared file output")
    return ports


def arguments_for(ports, side):
    direction = side[:-1]
    result = []
    for name, port in ports.get(side, {}).items():
        result.append({
            "name": f"{name} · {port['path']}" if "path" in port else name,
            "port_id": name, "type": port["type"],
            "connection_type": direction,
            **({"min_connections": 1} if side == "inputs" else {}),
            **({"choices": port["choices"]} if "choices" in port else {}),
            **({"runtime_value": True} if "from" in port else {}),
            **({"runtime_input": True} if side == "inputs" and port["type"] != TYPES["file"] else {}),
        })
    return result


def argument_at(node, side, index):
    try:
        index = node[side][index]
        return node["arguments"][index] if index >= 0 else None
    except (KeyError, TypeError, IndexError):
        return None


def value_at(configuration, path):
    for part in path.split("."):
        if not isinstance(configuration, dict):
            return None
        configuration = configuration.get(part)
    return configuration.get("value") if isinstance(configuration, dict) else None


def expand_arguments(argv, interface, configuration, file_input, file_output, scalar_input, qid):
    from protocol import Error

    def expand(match):
        side, name = match.groups()
        port = interface.get(side, {}).get(name)
        if side == "config":
            value = value_at(configuration, name)
        elif port is None:
            value = None
        elif side == "inputs":
            value = (file_input if port["type"] == TYPES["file"] else scalar_input)(name)
        else:
            value = file_output(name) if port["type"] == TYPES["file"] else None
        if value is None:
            raise Error("invalid_arguments", f"{qid}: unresolved {match[0]}", qualified_id=qid)
        if "\x00" in value:
            raise Error("invalid_arguments", f"{qid}: NUL in {match[0]}", qualified_id=qid)
        return value

    return [REFERENCE.sub(expand, argument) for argument in argv]
