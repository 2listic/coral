"""Ordered native interfaces for file arguments on orchestrated stages."""

import re

FILE_PORT = "orchestrator::file"
LEGACY_FILE_INPUT = "Input files"
FILE_INPUT_ID = "input-file-"
REFERENCE = re.compile(r"\{(?:(input|input_dir|output):([^{}]+)|(workdir|rundir|workflowdir))\}")


def input_paths(arguments):
    """Keep the first occurrence of each file in command-line order."""
    return list(dict.fromkeys(
        match[2] for argument in arguments or () for match in REFERENCE.finditer(argument)
        if match[1] in {"input", "input_dir"}
    ))


def ordered_file_inputs(definition, paths):
    """Replace the legacy aggregate input with one native input per file."""
    return instance_file_ports(definition, "inputs", paths)


def instance_file_outputs(definition, paths):
    return instance_file_ports(definition, "outputs", paths)


def dynamic_file_family(side, binding, replace=()):
    return {"type": FILE_PORT, "label": "Input file" if side == "inputs" else "Output file",
            "binding": binding, **({"replace": list(replace)} if replace else {})}


def instance_file_declarations(side, entries):
    """Fixed paths and named ports whose paths come from a connected File."""
    result = {}
    names = set()
    for order, entry in enumerate(entries, start=1):
        port_id = f"{side[:-1]}-file-{order}"
        if isinstance(entry, str):
            binding = {"path": entry}
        else:
            port_id = entry.get("port_id", port_id)
            binding = {"alias": entry["id"]} if "id" in entry else {"path": entry["path"]}
        name = next(iter(binding.values()))
        if port_id.startswith(("parameter-input-", "parameter-output-")):
            raise ValueError(f"Reserved instance port ID: {port_id}")
        if port_id in result or name in names:
            raise ValueError(f"Duplicate {side} file port: {port_id} ({name})")
        result[port_id] = {"type": FILE_PORT, **binding}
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
    replaced = family.get("replace", ())
    indices = [index for index in definition[side] if port_id(index) not in replaced]
    fixed = {port_id(index) for index in indices}
    direction = side[:-1]
    for order, (key, entry) in enumerate(instance_file_declarations(side, paths).items(), 1):
        if key in fixed:
            raise ValueError(f"{key} collides with a static {direction} port")
        name = entry.get("alias", entry.get("path"))
        indices.append(len(arguments))
        arguments.append({
            "name": f"{family['label']} {order} · {name}",
            "type": family["type"],
            "port_id": key,
            "connection_type": direction,
            **({"min_connections": 1} if side == "inputs" or family["binding"] == "alias" else {}),
            **({"max_connections": 1} if side == "inputs" else {}),
        })
    return {**definition, "arguments": arguments, side: indices}
