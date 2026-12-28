"""Declared executable arguments and typed ports."""

import json
import re
from pathlib import PurePosixPath

REFERENCE = re.compile(r"\{(inputs|outputs|config)\.([^{}]+)\}")
TYPES = {"file": "orchestrator::file", "int": "int", "double": "double",
         "bool": "bool", "string": "std::string", "selection": "selection"}


def compile_tree(source):
    """Build a ParameterTree from the concise input of compile-profile."""
    from protocol import Error, leaf

    def convert(value, path):
        if path[:1] == ("Executables",) and len(path) == 3 and path[-1] == "argv":
            if not isinstance(value, list) or not all(isinstance(item, (str, dict)) for item in value):
                raise Error("invalid_configuration", f"{'.'.join(path)} must be an array of strings or argument specifications")
            return {str(index): convert(arg, (*path, str(index))) for index, arg in enumerate(value)}
        if isinstance(value, dict):
            if isinstance(value.get("value"), str) and {"default_value", "documentation"} <= value.keys():
                return value
            return {key: convert(item, (*path, key)) for key, item in value.items()}
        text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, allow_nan=False)
        pattern = {bool: "[Bool]", int: "[Integer]", float: "[Double]"}.get(type(value), "[Anything]")
        return leaf(text, pattern, "")

    return convert(source, ())


def relative_path(path):
    return (
        isinstance(path, str) and bool(path)
        and not PurePosixPath(path).is_absolute()
        and not any(part in {"", ".", ".."} for part in path.split("/"))
        and not any(ch in path for ch in "\x00\r\n{}\\")
    )


def parse_interface(spec, label):
    """Resolve a schema-validated interface and check references across ports."""
    from json_values import selection_options
    from protocol import configuration_error, configuration_field

    ports = {"inputs": {}, "outputs": {}}
    for side in ports:
        for name, entry in spec.get(side, {}).items():
            if name.endswith("\n"):
                raise configuration_error("Invalid port name.", "Executables", label, side, name)
            kind = entry["type"]
            result = {"type": TYPES[kind]}
            if kind == "selection":
                with configuration_field("Executables", label, side, name, "choices"):
                    result["choices"] = selection_options(entry["choices"], label)
            if side == "outputs":
                field = "path" if kind == "file" else "from"
                result[field] = entry[field]
            ports[side][name] = result

    file_paths = set()
    for name, port in ports["outputs"].items():
        if "path" in port:
            if port["path"] in file_paths:
                raise configuration_error("File output paths must be distinct.", "Executables", label, "outputs", name, "path")
            file_paths.add(port["path"])
        source = port.get("from", {})
        if "file" in source and "path" not in ports["outputs"].get(source["file"], {}):
            raise configuration_error("This must name a declared file output.", "Executables", label, "outputs", name, "from", "file")
    return ports


def arguments_for(ports, side):
    direction = side[:-1]
    result = []
    for name, port in ports.get(side, {}).items():
        result.append({
            "name": f"{name} · {port['path']}" if "path" in port else name,
            "port_id": name, "type": port["type"],
            "connection_type": direction,
            **({"file_path": port["path"]} if "path" in port else {}),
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
