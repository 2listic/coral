"""Resolve a saved workflow against the registry selected for this run."""

import json

from file_ports import instance_file_declarations, instance_file_outputs, ordered_file_inputs
from public_registry import named_ports
from protocol import Error, check, leaf
from workflow_groups import boundary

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
            tree[key] = {**(entry or leaf(text, "[Anything]", "")), "value": text}
    return tree


def port_table(definition, direction):
    return {name: (index, port["type"]) for index, (name, port)
            in enumerate(named_ports(definition, direction).items())}


def resolve(document, registry):
    check("workflow-v1", document, "invalid_network")
    if set(document.get("required_features", [])) - set(
        registry["__backend"].get("features", [])
    ):
        raise Error(
            "unsupported_feature", "Workflow requires an unavailable feature"
        )
    paths = {}

    def graph(saved, scope, definitions, prefix, parent):
        signatures = document["registries"].get(scope)
        if signatures is None:
            raise Error("invalid_network", f"Missing registry scope {scope}")
        ids, interfaces, nodes, edges = {}, {}, {}, {}
        for key, item in saved["nodes"].items():
            identity = item.get("id", key)
            if identity in ids:
                raise Error("invalid_network", f"Duplicate node ID {identity}")
            ids[identity] = key
            qid = prefix + key
            paths[qid] = [*parent, identity]
            kind = item["kind"]
            typename = item.get("type", "coral::Network")
            definition = (
                {"type": typename} if kind == "group" else definitions.get(typename)
            )
            if definition is None or (kind != "group" and typename not in signatures):
                error = Error(
                    "unknown_node",
                    f"Missing definition or signature for {typename}",
                    qualified_id=qid,
                )
                error.node_path = paths[qid]
                raise error
            if "run_when" in item and not definition.get("supports_run_when"):
                error = Error("unsupported_feature", "This node does not support run_when", qualified_id=qid)
                error.node_path = paths[qid]
                raise error
            if definition.get("selection_source") and "configuration" in item:
                raise Error("invalid_parameters", "Selection literals store choices and value on the instance",
                            qualified_id=qid)
            if any(item.get("instance_ports", {}).values()):
                raise Error("incompatible_port", f"{qid}: this backend does not offer named instance port families", qualified_id=qid)
            node = {"type": typename}
            for side, apply in (("inputs", ordered_file_inputs), ("outputs", instance_file_outputs)):
                field = f"file_{side}"
                entries = item.get(field)
                if entries is None and side == "inputs":
                    entries = definition.get("_file_inputs")
                if not entries:
                    continue
                recorded = signatures.get(typename, {}).get("dynamic_ports", {}).get(side)
                family = definition.get("dynamic_ports", {}).get(side, {})
                if recorded and any(recorded[key] != family.get(key) for key in ("type", "binding")):
                    raise Error("incompatible_port", f"{qid}: incompatible instance {side}", qualified_id=qid)
                try:
                    definition = apply(definition, entries)
                except ValueError as exc:
                    raise Error("incompatible_port", f"{qid}: {exc}", qualified_id=qid) from exc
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
            if "configuration" in item:
                node["configuration"] = parameter_tree(
                    item["configuration"], definition.get("configuration", {})
                )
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
                    definition.get("value", {}).get("registry")
                    if nested
                    else definitions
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
                child, child_endpoint = graph(
                    item["workflow"],
                    item["registry"] if nested else scope,
                    registry_child,
                    qid + "_",
                    paths[qid],
                )
                node["value"] = {**item.get("metadata", {}), "workflow": child}
                if not nested:
                    bindings = {
                        side: {label: child_endpoint(target, side, direction, index)
                               for label, target in item[direction].items()}
                        for side, direction, index in SIDES
                    }
                    native_ports = boundary(node, definitions, populate=True)
                    if any(
                        binding not in native_ports["source"] for binding in bindings["source"].values()
                    ):
                        native_ports = boundary(node, definitions, populate=True, shared_outputs=True)
                    group_ports = {}
                    for side, direction, _ in SIDES:
                        free = native_ports[side]
                        group_ports[direction] = {}
                        for label, binding in bindings[side].items():
                            if binding not in free:
                                raise Error(
                                    "invalid_edge",
                                    f"Group port {label} has no available child endpoint",
                                )
                            group_ports[direction][label] = free.index(binding)
                    interfaces[key] = group_ports
            nodes[key] = node

        def endpoint(endpoint, side, direction, index):
            key = ids.get(endpoint["node"])
            if key is None:
                raise Error("invalid_edge", f"Unknown node {endpoint['node']}")
            port = endpoint["port"]
            definition = interfaces[key]
            if saved["nodes"][key]["kind"] == "group":
                current = definition[direction].get(port)
                if current is None:
                    raise Error("invalid_edge", f"Unknown group port {port}")
                return key, index, current
            if port.startswith("parameter-" + direction[:-1] + "-"):
                return key, side + "_handle", port
            current = port_table(definition, direction).get(port)
            recorded = (
                signatures.get(definition["type"], {}).get(direction, {}).get(port, {})
            )
            instance_port = port in instance_file_declarations(direction, saved["nodes"][key].get(f"file_{direction}", ()))
            if instance_port:
                recorded = {"type": current[1]} if current else {}
            if current is None or current[1] != recorded.get("type"):
                error = Error(
                    "incompatible_port",
                    f"Incompatible {direction} port {port}",
                    qualified_id=prefix + key,
                )
                error.node_path = paths[prefix + key]
                raise error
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
        return {"nodes": nodes, "edges": edges}, endpoint

    workflow, _ = graph(document["workflow"], document["registry"], registry, "", [])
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
