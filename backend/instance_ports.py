"""Resolve named configuration ports at the boundary of the native adapter."""

from parameter_files import LITERAL_KINDS, parameter_handle
from protocol import Error
from public_registry import PRIMITIVE_NODE_TYPES, named_ports


def expose_configuration_input(node, port):
    """Bind the registry's declared input to its configuration leaf."""
    path = list(port["configuration_path"])
    node.setdefault("configuration", {})
    exposures = node.setdefault("configuration_exposures", {"exposures": []})["exposures"]
    if not any(item["path"] == path for item in exposures):
        exposures.append({"path": path, "type": LITERAL_KINDS.get(port["type"], port["type"]),
                          "input": True, "output": False})
    return parameter_handle(path, "input")


def configuration_ports(item, node, definition, qid):
    """Index by direction and stable ID. A single leaf can be both read and written."""
    resource = item.get("parameter_resource") or definition.get("parameter_resource")
    ports = item.get("instance_ports", {})
    handles = {"inputs": {}, "outputs": {}}
    if not resource and not any(ports.values()):
        return handles

    def invalid(message):
        raise Error("incompatible_port", f"{qid}: {message}", qualified_id=qid)

    if resource and not isinstance(item.get("value"), str):
        invalid("A parameter resource requires a file name")
    if not resource and definition.get("node_type") in PRIMITIVE_NODE_TYPES:
        invalid("Use the primitive's declared value input and declared output")
    exposures = {}
    for side in handles:
        direction = side[:-1]
        fixed = named_ports(definition, side)
        for port in ports.get(side, []):
            name = port["port_id"]
            if "configuration_path" not in port:
                invalid(f"No named {direction} family for {name}")
            if (name in fixed or name in handles[side] or
                    name.startswith(("parameter-input-", "parameter-output-"))):
                invalid(f"Duplicate or reserved {direction} port {name}")
            path = tuple(port["configuration_path"])
            if not path or path[0] == "$workflow":
                invalid(f"Invalid leaf for {direction} port {name}")
            kind = LITERAL_KINDS.get(port["type"], port["type"])
            binding = exposures.setdefault(path, {
                "path": list(path), "type": kind, "input": False, "output": False,
                **({"choices": port["choices"]} if "choices" in port else {}),
            })
            if binding[direction] or kind != binding["type"] or binding.get("choices") != port.get("choices"):
                invalid(f"Repeated or inconsistent leaf for {direction} port {name}")
            binding[direction] = True
            handles[side][name] = parameter_handle(path, direction)
    if not resource:
        node.setdefault("configuration", {})
    node["parameter_bindings" if resource else "configuration_exposures"] = {
        "exposures": list(exposures.values())
    }
    return handles


def lower_native_ports(network, registry, prefix=""):
    """Translate a private copy of a native graph before grouping and execution."""
    workflow = network["workflow"]
    ports = {}
    for key, node in workflow["nodes"].items():
        qid = prefix + key
        definition = registry.get(node["type"], {})
        interface = {"inputs": [], "outputs": [], "arguments": [], **definition, **node}
        ports[key] = configuration_ports(node, node, interface, qid)
        node.pop("instance_ports", None)
        node.pop("parameter_resource", None)
        if node.get("node_type") == "network":
            child = definition.get("value")
            scope = child.get("registry", registry) if isinstance(child, dict) else registry
            lower_native_ports(node["value"], scope, qid + "_")
    for edge in workflow["edges"].values():
        for side, direction in (("source", "outputs"), ("target", "inputs")):
            field = side + "_handle"
            if field not in edge:
                continue
            key, name = str(edge[side]), edge[field]
            if key not in ports:
                raise Error("invalid_edge", f"Unknown {side} node {key}")
            handle = ports[key][direction].get(name)
            node = workflow["nodes"][key]
            if handle is None and side == "target":
                definition = registry.get(node["type"])
                declared = named_ports(definition, direction).get(name) if definition else None
                if declared and "configuration_path" in declared:
                    handle = expose_configuration_input(node, declared)
            if handle is None:
                raise Error("invalid_edge", f"Unknown {side} port {name}", qualified_id=prefix + key)
            edge[field] = handle
