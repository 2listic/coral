"""Translate native argument conventions at the service boundary."""

import re

PRIMITIVE_NODE_TYPES = {"elementary_constructor", "primitive"}
PRIMITIVE_VALUE_PATH = ["value"]
TYPE_ONLY_NODES = {"abstract", "output_only"}


def editor_tree(tree):
    """Translate native parameter hints at the public service boundary."""
    result = {}
    for key, entry in tree.items():
        if not isinstance(entry, dict):
            result[key] = entry
        elif not isinstance(entry.get("value"), str):
            result[key] = editor_tree(entry)
        elif "editor" in entry or entry.get("selection_options"):
            result[key] = entry
        else:
            pattern = entry.get("pattern_description", "")
            if pattern.startswith("[Selection "):
                choices = [value.strip() for value in pattern.removeprefix("[Selection ").removesuffix("]").split("|") if value.strip()]
                editor = {"kind": "selection", "choices": list(dict.fromkeys(choices))} if choices else {"kind": "text"}
            elif pattern.startswith(("[Integer", "[Double")):
                editor = {"kind": "integer" if pattern.startswith("[Integer") else "number"}
                bounds = re.search(r"range ([+-]?\d+)\.{2,3}([+-]?\d+)", pattern)
                if bounds:
                    editor.update(minimum=int(bounds[1]), maximum=int(bounds[2]))
                    if editor["kind"] == "integer" and int(bounds[1]) >= 0 and int(bounds[2]) > 2147483647:
                        editor["port_type"] = "unsigned int"
            else:
                editor = {"kind": "boolean" if pattern == "[Bool]" else "text"}
            result[key] = {**entry, "editor": editor}
    return result


def native_settings(previous, edited):
    """Preserve native defaults and omit editor hints synthesized for clients."""
    result = {}
    for key, entry in edited.items():
        old = previous.get(key)
        if isinstance(entry, dict) and isinstance(old, dict):
            if isinstance(old.get("value"), str) and isinstance(entry.get("value"), str):
                entry = {**entry, "default_value": old["default_value"]}
                if "editor" not in old and "pattern_description" in old:
                    entry.pop("editor", None)
            elif "value" not in old or not isinstance(old["value"], str):
                entry = native_settings(old, entry)
        result[key] = entry
    return result


def argument_id(argument, index):
    return argument.get("port_id") or argument["name"] or f"arg-{index}"


def python_input_orders(child):
    """Keep coral-python's native parameter order private to source import."""
    return {
        name: tuple(argument_id(node["arguments"][i], i) for i in node["inputs"])
        for name, node in child.items()
        if not name.startswith("__") and node.get("node_type") == "function"
    }


def directional_argument(definition, index, side):
    """A native mutable reference requires a provider, but may have no consumers.

    The legacy argument is shared between directions. Preserve explicit
    limits and do not change the stored definition or group interfaces.
    """
    argument = definition["arguments"][index]
    if (side == "inputs" and argument.get("connection_type") == "pass_through"
            and definition.get("node_type") in {"function", "void_function", "method", "void_method",
                                                "const_method", "void_const_method", "constructor"}
            and "min_connections" not in argument):
        return {**argument, "min_connections": 1}
    return argument


def named_ports(definition, side):
    ports = {}
    for index in definition[side]:
        argument = (
            {"name": "self", "type": definition.get("output_type", definition["type"])}
            if index == -1 else directional_argument(definition, index, side)
        )
        port_id = argument_id(argument, index)
        if port_id in ports:
            raise ValueError(f"{definition['type']}: duplicate {side} ID {port_id!r}")
        port = {field: argument[field] for field in
                ("name", "type", "max_connections", "min_connections", "choices", "file_path", "configuration_path", "bases", "runtime_value", "runtime_input")
                if field in argument}
        port["name"] = port["name"] or port_id
        if index == -1 and "output_type" not in definition and definition.get("bases"):
            port["bases"] = definition["bases"]
        if "base" in argument:
            port["bases"] = list(dict.fromkeys([*port.get("bases", []), argument["base"]]))
        if side == "outputs" and index in definition["inputs"] and argument.get("connection_type") == "pass_through":
            port["passthrough_input"] = port_id
        ports[port_id] = port
    if side == "inputs" and definition.get("node_type") in PRIMITIVE_NODE_TYPES:
        # The native definition has no argument for it: resolve() binds an edge here as a configuration exposure.
        if "value" in ports:
            raise ValueError(f"{definition['type']}: duplicate inputs ID 'value'")
        ports["value"] = {"name": "value", "type": definition.get("output_type", definition["type"]),
                          "configuration_path": PRIMITIVE_VALUE_PATH}
    return ports


def public_registry(registry):
    from protocol import JSON_SELECTION_READER

    result = {}
    for key, node in registry.items():
        if key.startswith("__"):
            result[key] = (
                {**node, "configuration": editor_tree(node["configuration"])}
                if "configuration" in node and "configuration_schema" not in node
                else node
            )
            continue
        entry = {k: v for k, v in node.items() if k != "arguments"}
        # Keep conversion metadata for port matching while excluding
        # non-constructible types from the editor and MCP node palettes.
        if node.get("node_type") in TYPE_ONLY_NODES:
            entry["hidden"] = True
        if "configuration" in entry:
            entry["configuration"] = editor_tree(entry["configuration"])
        for side in ("inputs", "outputs"):
            entry[side] = named_ports(node, side)
        if isinstance(node.get("value"), dict) and "registry" in node["value"]:
            child = public_registry(node["value"]["registry"])
            if "__backend" in child and child["__backend"].get("id") != "coral-python":
                child["__backend"] = {**child["__backend"], "type_matching": "coral-cpp"}
            entry["value"] = {"registry": child}
        if key == JSON_SELECTION_READER:
            # The wire port carries the fixed domain. Only the native adapter accepts instance overrides.
            entry["configuration"].pop("options", None)
        if node.get("selection_source"):
            entry.pop("configuration", None)
            entry.pop("configuration_exposable", None)
            for port in entry["outputs"].values():
                port.pop("configuration_path", None)
        result[key] = entry
    return result
