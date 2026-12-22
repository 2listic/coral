"""Resolve a saved workflow against the registry selected for this run."""

import json

from file_ports import instance_file_declarations, instance_file_ports
from parameter_files import LITERAL_KINDS, parameter_handle, parameter_handle_path
from public_registry import PRIMITIVE_NODE_TYPES, PRIMITIVE_VALUE_PATH, named_ports
from protocol import JSON_SELECTION_READER, Error, check, leaf
from workflow_groups import GROUP_TYPES, boundary

SIDES = (("source", "outputs", "source_output"), ("target", "inputs", "target_input"))


def parameter_tree(values, template):
    tree = {}
    for key, value in values.items():
        entry = template.get(key, {})
        if isinstance(value, dict) and not isinstance(entry.get("value"), str):
            tree[key] = parameter_tree(value, entry)
        else:
            text = (
                value
                if isinstance(value, str)
                else json.dumps(value, separators=(",", ":"), ensure_ascii=False)
            )
            pattern = {bool: "[Bool]", int: "[Integer]", float: "[Double]"}.get(type(value), "[Anything]")
            tree[key] = {**(entry or leaf(text, pattern, "")), "value": text}
    return tree


def port_table(definition, direction):
    return {name: (index, port) for index, (name, port)
            in enumerate(named_ports(definition, direction).items())}


def expose_configuration_input(node, port):
    """Bind an input that declares a configuration path as the native exposure of that leaf."""
    path = list(port["configuration_path"])
    node.setdefault("configuration", {})
    exposures = node.setdefault("configuration_exposures", {"exposures": []})["exposures"]
    if not any(item["path"] == path for item in exposures):
        exposures.append({"path": path, "type": LITERAL_KINDS.get(port["type"], port["type"]),
                          "input": True, "output": False})
    return parameter_handle(path, "input")


def recorded_definition(type_name, signature):
    """Use a saved interface for structural checks when its installation is offline."""
    node = {"type": type_name, "node_type": "void_function", "arguments": [],
            "inputs": [], "outputs": [], "_unavailable": True}
    for direction in ("inputs", "outputs"):
        for port_id, port in signature[direction].items():
            node[direction].append(len(node["arguments"]))
            node["arguments"].append({**port, "port_id": port_id,
                                      "connection_type": direction[:-1]})
    if "dynamic_ports" in signature:
        node["dynamic_ports"] = signature["dynamic_ports"]
    return node


def with_unavailable(document, registry, targets):
    signatures = document["registries"].get(document["registry"], {})
    result = dict(registry)
    for key in (targets.keys() - registry.keys()) & signatures.keys():
        result[key] = recorded_definition(key, signatures[key])
        # Preserve numeric widening when checking a temporarily offline Python child.
        if targets[key].python_plugins:
            result[key]["_type_matching"] = "coral-python"
    return result


def resolve(document, registry, *, linked_registries=None):
    check("workflow-v1", document, "invalid_network")
    linked_registries = linked_registries or {}
    if set(document.get("required_features", [])) - set(
        registry["__backend"].get("features", [])
    ):
        raise Error(
            "unsupported_feature", "Workflow requires an unavailable feature"
        )
    paths = {}
    offline_children = {}

    def graph(saved, scope, definitions, prefix, parent, *, offline=False):
        signatures = document["registries"].get(scope)
        if signatures is None:
            raise Error("invalid_network", f"Missing registry scope {scope}",
                        qualified_id=prefix.removesuffix("_") or None)
        if offline:
            definitions = {key: recorded_definition(key, signature) for key, signature in signatures.items()}
        ids, interfaces, instances, nodes, edges, stage_inputs = {}, {}, {}, {}, {}, {}
        for key, item in saved["nodes"].items():
            identity = item.get("id", key)
            qid = prefix + key
            paths[qid] = [*parent, identity]
            if identity in ids:
                raise Error("invalid_network", f"Duplicate node ID {identity}", qualified_id=qid)
            ids[identity] = key
            kind = item["kind"]
            if "link" in item:
                error = Error("unresolved_workflow_link",
                              f"Resolve linked workflow {item['link']['path']} before execution",
                              qualified_id=qid)
                error.node_path = paths[qid]
                raise error
            typename = item.get("type", "coral::Network")
            if kind == "group" and typename not in GROUP_TYPES:
                typename = "coral::Network"
            definition = (
                {"type": typename} if kind == "group" else definitions.get(typename)
            )
            if definition is None or (kind != "group" and typename not in signatures):
                raise Error(
                    "unknown_node",
                    f"Missing definition or signature for {typename}",
                    qualified_id=qid,
                )
            unavailable = definition.get("_unavailable", False)
            native_value = definition.get("value")
            delegated = isinstance(native_value, dict) and "registry" in native_value
            if kind != "group" and not unavailable and (kind == "delegated") != delegated:
                raise Error("invalid_network", f"{typename}: node kind disagrees with the registry",
                            qualified_id=qid)
            if "run_when" in item and not unavailable and not definition.get("supports_run_when"):
                raise Error("unsupported_feature", "This node does not support run_when", qualified_id=qid)
            if definition.get("selection_source") and (
                "configuration" in item or "choices" not in item
            ):
                raise Error("invalid_parameters", "Selection literals store choices and value on the instance",
                            qualified_id=qid)
            if any(item.get("instance_ports", {}).values()):
                raise Error("incompatible_port", f"{qid}: this backend does not offer named instance port families", qualified_id=qid)
            node = {"type": typename}
            for side in ("inputs", "outputs"):
                field = f"file_{side}"
                entries = item.get(field)
                if not entries:
                    continue
                recorded = signatures.get(typename, {}).get("dynamic_ports", {}).get(side)
                family = definition.get("dynamic_ports", {}).get(side, {})
                if recorded and any(recorded[key] != family.get(key) for key in ("type", "binding")):
                    raise Error("incompatible_port", f"{qid}: incompatible instance {side}", qualified_id=qid)
                try:
                    declared = instance_file_declarations(side, entries)
                    definition = instance_file_ports(definition, side, entries)
                except ValueError as exc:
                    raise Error("incompatible_port", f"{qid}: {exc}", qualified_id=qid) from exc
                instances[key, side] = declared
                node[field] = entries
                node.update({key: definition[key] for key in ("arguments", "inputs", "outputs")})
            interfaces[key] = definition
            for field in (
                "name",
                "position",
                "configuration",
                "parameter_bindings",
                "configuration_exposures",
                "run_when",
                "bases",
                "choices",
            ):
                if field in item:
                    node[field] = item[field]
            if (kind == "registered" and definition.get("node_type") in PRIMITIVE_NODE_TYPES
                    and "configuration_exposures" in node):
                # The declared `value` port replaces the exposure older editors saved for it.
                kept = [entry for entry in node["configuration_exposures"]["exposures"]
                        if entry["path"] != PRIMITIVE_VALUE_PATH]
                if kept:
                    node["configuration_exposures"] = {**node["configuration_exposures"], "exposures": kept}
                else:
                    del node["configuration_exposures"]
            if "configuration" in item or "configuration_exposures" in node:
                overrides = item.get("configuration", {})
                if typename == JSON_SELECTION_READER and "options" in overrides:
                    from json_values import selection_options
                    text = overrides["options"]
                    offered = selection_options(text if isinstance(text, str) else json.dumps(text), qid)
                    choices = definition["arguments"][definition["outputs"][0]]["choices"]
                    if set(offered) != set(choices):
                        raise Error("invalid_parameters", "The JSON reader's selection domain is set in the backend profile",
                                    qualified_id=qid)
                    overrides = {key: value for key, value in overrides.items() if key != "options"}
                node["configuration"] = parameter_tree(overrides, definition.get("configuration", {}))
            if kind == "registered":
                if "value" in item:
                    value = item["value"]
                    node["value"] = (
                        value
                        if value is None or isinstance(value, str)
                        else json.dumps(value, separators=(",", ":"))
                    )
            else:
                nested = kind == "delegated"
                registry_child = (
                    ({} if unavailable else definition["value"]["registry"])
                    if nested
                    else linked_registries.get(qid, definitions)
                )
                if registry_child is None:
                    raise Error(
                        "invalid_network",
                        f"{typename} has no child registry",
                        qualified_id=qid,
                    )
                if nested:
                    node.update(
                        {
                            field: definition[field]
                            for field in ("arguments", "inputs", "outputs")
                        }
                    )
                node["node_type"] = "network"
                child, child_endpoint, child_definitions = graph(
                    item["workflow"],
                    item["registry"] if nested else scope,
                    registry_child,
                    qid + "_",
                    paths[qid],
                    offline=unavailable if nested else offline,
                )
                node["value"] = {**item.get("metadata", {}), "workflow": child}
                if nested and item.get("inputs"):
                    if not unavailable and not definition.get("workflow_inputs"):
                        raise Error("invalid_network", f"{typename} does not expose child inputs",
                                    qualified_id=qid)
                    static = port_table(definition, "inputs")
                    stage_inputs[key] = {}
                    for label, target in item["inputs"].items():
                        if label in static:
                            raise Error("invalid_network", f"Stage input {label} repeats a declared input",
                                        qualified_id=qid)
                        child_key, field, handle = child_endpoint(target, "target", "inputs", "target_input")
                        path = parameter_handle_path(handle, "input") if field == "target_handle" else None
                        if path is None:
                            raise Error("invalid_edge", f"Stage input {label} must bind a configuration input",
                                        qualified_id=qid)
                        if any(str(edge["target"]) == child_key and edge.get("target_handle") == handle
                               for edge in child["edges"].values()):
                            raise Error("invalid_edge", f"Stage input {label} is connected inside the stage",
                                        qualified_id=qid)
                        # The native adapter addresses a forwarded child input by its path in the stage.
                        stage_inputs[key][label] = parameter_handle(["$workflow", child_key, *path], "input")
                if nested and unavailable:
                    from protocol import identify, native_graph
                    if "_type_matching" in definition:
                        child_definitions["__backend"] = {"type_matching": definition["_type_matching"]}
                    offline_children[qid] = child_definitions
                    identify(node["value"], qid + "_", set())
                    native_graph(node["value"], child_definitions, offline_children=offline_children)
                if not nested:
                    bindings = {
                        side: {label: child_endpoint(target, side, direction, index)
                               for label, target in item[direction].items()}
                        for side, direction, index in SIDES
                    }
                    native_ports = boundary(node, child_definitions, populate=True)
                    if any(
                        binding not in native_ports[side]
                        for side, ports in bindings.items() for binding in ports.values()
                    ):
                        native_ports = boundary(node, child_definitions, populate=True, shared_ports=True)
                    group_ports = {}
                    for side, direction, _ in SIDES:
                        free = native_ports[side]
                        group_ports[direction] = {}
                        for label, binding in bindings[side].items():
                            if binding not in free:
                                raise Error(
                                    "invalid_edge",
                                    f"Group port {label} has no available child endpoint",
                                    qualified_id=qid,
                                )
                            group_ports[direction][label] = free.index(binding)
                    interfaces[key] = group_ports
            nodes[key] = node

        def endpoint(endpoint, side, direction, index):
            key = ids.get(endpoint["node"])
            if key is None:
                raise Error("invalid_edge", f"Unknown node {endpoint['node']}",
                            qualified_id=prefix.removesuffix("_") or None)
            port = endpoint["port"]
            definition = interfaces[key]
            if saved["nodes"][key]["kind"] == "group":
                current = definition[direction].get(port)
                if current is None:
                    raise Error("invalid_edge", f"Unknown group port {port}", qualified_id=prefix + key)
                return key, index, current
            kind = saved["nodes"][key]["kind"]
            if direction == "inputs" and port in stage_inputs.get(key, {}):
                return key, side + "_handle", stage_inputs[key][port]
            if port.startswith("parameter-" + direction[:-1] + "-"):
                path = list(parameter_handle_path(port, direction[:-1]) or ())
                if direction == "inputs" and kind == "delegated" and path[:1] == ["$workflow"]:
                    raise Error("invalid_edge", f"Unknown stage input {port}: bind the child input on the stage",
                                qualified_id=prefix + key)
                if (direction == "inputs" and path == PRIMITIVE_VALUE_PATH
                        and definition.get("node_type") in PRIMITIVE_NODE_TYPES):
                    raise Error("invalid_edge", "Reconnect this edge to the primitive's value port",
                                qualified_id=prefix + key)
                return key, side + "_handle", port
            current = port_table(definition, direction).get(port)
            recorded = (
                signatures.get(definition["type"], {}).get(direction, {}).get(port, {})
            )
            if port in instances.get((key, direction), {}) and not recorded:
                recorded = {"type": current[1]["type"]} if current else {}
            if current is None or current[1]["type"] != recorded.get("type"):
                raise Error(
                    "incompatible_port",
                    f"Incompatible {direction} port {port}",
                    qualified_id=prefix + key,
                )
            if direction == "inputs" and "configuration_path" in current[1]:
                return key, side + "_handle", expose_configuration_input(nodes[key], current[1])
            return key, index, current[0]

        group_uses = {}
        for edge_key, edge in saved["edges"].items():
            native = {}
            for side, direction, index in SIDES:
                key, field, value = endpoint(edge[side], side, direction, index)
                if side == "source" and saved["nodes"][key]["kind"] == "group":
                    group = nodes[key]
                    limit = group["arguments"][group["outputs"][value]].get("max_connections")
                    address = key, value
                    group_uses[address] = group_uses.get(address, 0) + 1
                    if limit is not None and group_uses[address] > limit:
                        raise Error("invalid_edge", "Group output exceeds its connection limit",
                                    qualified_id=prefix + key)
                native[side] = int(key)
                native[field] = value
            edges[edge_key] = native
        return {"nodes": nodes, "edges": edges}, endpoint, definitions

    try:
        workflow, _, _ = graph(document["workflow"], document["registry"], registry, "", [])
    except Error as error:
        if error.qualified_id in paths:
            error.node_path = paths[error.qualified_id]
        raise
    return {"version": 1, "workflow": workflow}, paths


def locate(result, paths):
    for key, node in result.get("nodes", {}).items():
        if key in paths:
            node["node_path"] = paths[key]
        if "error" in node:
            locate(node, paths)
    error = result.get("error", {})
    if error.get("qualified_id") in paths:
        error["node_path"] = paths[error["qualified_id"]]
    return result
