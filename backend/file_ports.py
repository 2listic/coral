"""Ordered native interfaces for file arguments on orchestrated stages."""

import re

FILE_PORT = "orchestrator::file"
REFERENCE = re.compile(r"\{(?:(input|input_dir|output):([^{}]+)|(workdir|rundir|workflowdir))\}")


def dynamic_file_family(side):
    return {"type": FILE_PORT, "label": "Input file" if side == "inputs" else "Output file",
            "binding": "alias"}


def instance_file_declarations(side, entries):
    """Named ports whose paths come from a connected File."""
    result = {}
    names = set()
    for order, entry in enumerate(entries, start=1):
        if not isinstance(entry, dict) or "id" not in entry:
            raise ValueError(f"{side}: use a named File port connected to a File node")
        port_id = entry.get("port_id", f"{side[:-1]}-file-{order}")
        name = entry["id"]
        if port_id.startswith(("parameter-input-", "parameter-output-")):
            raise ValueError(f"Reserved instance port ID: {port_id}")
        if port_id in result or name in names:
            raise ValueError(f"Duplicate {side} file port: {port_id} ({name})")
        result[port_id] = {"type": FILE_PORT, "alias": name}
        names.add(name)
    return result


def instance_file_ports(definition, side, paths):
    family = definition.get("dynamic_ports", {}).get(side)
    if not family:
        raise ValueError(f"{definition['type']} does not accept instance {side}")
    arguments = list(definition["arguments"])
    def port_id(index):
        if index == -1:
            return "self"
        arg = arguments[index]
        return arg.get("port_id") or arg["name"] or f"arg-{index}"
    indices = list(definition[side])
    fixed = {port_id(index) for index in indices}
    direction = side[:-1]
    for order, (key, entry) in enumerate(instance_file_declarations(side, paths).items(), 1):
        if key in fixed:
            raise ValueError(f"{key} collides with a static {direction} port")
        name = entry["alias"]
        indices.append(len(arguments))
        arguments.append({
            "name": f"{family['label']} {order} · {name}",
            "type": family["type"],
            "port_id": key,
            "connection_type": direction,
            "min_connections": 1,
            **({"max_connections": 1} if side == "inputs" else {}),
        })
    return {**definition, "arguments": arguments, side: indices}
