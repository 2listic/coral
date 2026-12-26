"""Resolve the boundary ports of editor groups in orchestrator workflows."""

from collections import Counter

from parameter_files import LITERAL_TYPES, parameter_handle, parameter_handle_path, workflow_input_ports
from protocol import Error, IDENTITY
from public_registry import directional_argument
from registry_scopes import node_registry

GROUP_TYPES = {"coral::Network", "network::coral"}
PORT_FIELDS = {"source": "source_output", "target": "target_input"}


def workflow_nodes(network):
    for node in network["workflow"]["nodes"].values():
        if node["type"] in GROUP_TYPES:
            yield from workflow_nodes(node["value"])
        else:
            yield node


def workflow_group_members(network):
    """List orchestrator groups and their direct members, from children to parents."""
    for node in network["workflow"]["nodes"].values():
        if node["type"] in GROUP_TYPES:
            child = node["value"]
            yield from workflow_group_members(child)
            yield node["qualified_id"], [
                member["qualified_id"] for member in child["workflow"]["nodes"].values()
            ]


def report_group_states(nodes, groups, *, require_all=False, started=()):
    """Include a group's execution state among the states of its members."""
    started = set(started)
    for qid, members in groups:
        children = [nodes[member] for member in members if member in nodes]
        if not children or (require_all and len(children) != len(members)):
            continue
        phases = {child["state"] for child in children}
        state = next(
            phase for phase in ("failed", "running", "queued", "cancelled", "succeeded", "skipped")
            if phase in phases
        )
        if not started.isdisjoint(members):
            started.add(qid)
            # A group remains active between stages after execution has begun.
            if state == "queued":
                state = "running"
        record = {"qualified_id": qid, "state": state}
        if state == "failed":
            error = next(
                (child["error"] for child in children
                 if child["state"] == "failed" and "error" in child),
                None,
            )
            if error is not None:
                record["error"] = error
        nodes[qid] = record


def base_types(item):
    bases = list(item.get("bases", []))
    if "base" in item:
        bases.append(item["base"])
    return tuple(dict.fromkeys(bases))


def node_ports(node, registry):
    definition = {**node_registry(registry, node).get(node["type"], {}), **node}
    arguments = definition.get("arguments", [])
    sides = (("target", "input"), ("source", "output"))
    for side, direction in sides:
        for index, argument in enumerate(definition.get(direction + "s", [])):
            if side == "source" and argument == -1:
                yield side, PORT_FIELDS[side], index, {
                    "name": "self",
                    "type": definition.get("output_type", node["type"]),
                    "bases": base_types(definition),
                }
            elif 0 <= argument < len(arguments):
                port = directional_argument(definition, argument, direction + "s")
                if side == "source" and definition.get("selection_source") and node.get("choices"):
                    port = {**port, "choices": node["choices"]}
                yield side, PORT_FIELDS[side], index, port
    metadata = node.get("configuration_exposures", node.get("parameter_bindings", {}))
    exposures = list(metadata.get("exposures", []))
    if (definition.get("workflow_inputs") or definition.get("_unavailable")) and node.get("node_type") == "network":
        exposures.extend(
            {**port, "path": path, "output": False}
            for path, (_, port) in workflow_input_ports(node["value"]).items()
        )
    for side, direction in sides:
        for item in exposures:
            if not item[direction]:
                continue
            yield side, side + "_handle", parameter_handle(item["path"], direction), {
                "name": " / ".join(item["path"]) or "parameter",
                "type": "selection" if item["type"] == "selection" else LITERAL_TYPES.get(item["type"], item["type"]),
                **({"choices": item["choices"]} if "choices" in item else {}),
            }


def port_identity(field, port):
    if field in {"target_handle", "source_handle"}:
        direction = "input" if field == "target_handle" else "output"
        return parameter_handle_path(port, direction)
    return port


def boundary(group, registry, *, populate=False, shared_ports=False):
    """Recover the serialized boundary in the order used to create the group."""
    workflow = group["value"]["workflow"]
    occupied = {side: Counter() for side in PORT_FIELDS}
    for edge in workflow["edges"].values():
        for side, field in PORT_FIELDS.items():
            field = field if field in edge else side + "_handle"
            port = port_identity(field, edge[field])
            occupied[side][str(edge[side]), port] += 1

    free = {}
    descriptors = {}
    output_limits = {}
    # The canvas serializes positional ports using numeric node order,
    # visiting ordinary ports before the configuration and parameter ports.
    for key, node in sorted(workflow["nodes"].items(), key=lambda item: int(item[0])):
        for side, field, port, argument in node_ports(node, registry):
            identity = port_identity(field, port)
            used = occupied[side][key, identity]
            limit = argument.get("max_connections", 1 if side == "target" else None)
            reduced_output = side == "source" and used and limit is not None
            if (not used or shared_ports) and (limit is None or used < limit):
                if isinstance(port, str):
                    native_id = identity
                else:
                    definition = {**node_registry(registry, node).get(node["type"], {}), **node}
                    native_id = definition["outputs" if side == "source" else "inputs"][port]
                signature = key, native_id, bool(reduced_output)
                descriptors[signature] = argument
                free.setdefault(signature, {}).setdefault(side, (key, field, port))
                if side == "source" and "max_connections" in argument:
                    output_limits.setdefault(signature, limit - used if limit is not None else None)

    arguments, inputs, outputs, limits = [], [], [], []
    mappings = {side: [] for side in PORT_FIELDS}
    for signature, endpoints in free.items():
        descriptor = descriptors[signature]
        name, kind = descriptor["name"], descriptor["type"]
        bases, choices = base_types(descriptor), tuple(descriptor.get("choices", []))
        if "target" in endpoints:
            inputs.append(len(arguments))
            mappings["target"].append(endpoints["target"])
        if "source" in endpoints:
            outputs.append(len(arguments))
            mappings["source"].append(endpoints["source"])
        direction = "pass_through" if len(endpoints) == 2 else (
            "input" if "target" in endpoints else "output"
        )
        arguments.append((name, kind, direction, bases, choices))
        limits.append(output_limits.get(signature))

    if populate:
        group.update(
            inputs=inputs, outputs=outputs,
            arguments=[{"name": name, "type": kind, "connection_type": direction,
                        **({"bases": list(bases)} if bases else {}),
                        **({"choices": list(choices)} if choices else {}),
                        **({"max_connections": limit} if limit is not None else {})}
                       for (name, kind, direction, bases, choices), limit in zip(arguments, limits)],
        )
        return mappings

    saved = [
        (arg["name"], arg["type"], arg["connection_type"], base_types(arg), tuple(arg.get("choices", [])))
        for arg in group.get("arguments", [])
    ]
    if (saved, group.get("inputs", []), group.get("outputs", [])) != (
        arguments, inputs, outputs
    ):
        if not shared_ports:
            # Legacy positional groups excluded wired ports. Canonical
            # groups may share endpoints with remaining capacity.
            return boundary(group, registry, shared_ports=True)
        qid = group["qualified_id"]
        raise Error(
            "invalid_network", f"{qid}: group ports disagree with its contents",
            qualified_id=qid,
        )
    return mappings


def flatten_workflow(workflow, registry, *, native=False):
    if not any(node["type"] in GROUP_TYPES for node in workflow["nodes"].values()):
        return workflow

    nodes, edges = {}, {}

    def mount(scope, prefix=""):
        groups = {}
        for key, node in scope["nodes"].items():
            qid = node["qualified_id"]
            if node["type"] not in GROUP_TYPES:
                nodes[qid] = node
                continue
            child = node["value"]
            identity = child.get("backend", IDENTITY)
            if not native and (identity["id"] != IDENTITY["id"] or identity.get("plugin") or "plugin" in child):
                raise Error(
                    "incompatible_backend", f"{qid}: group requires an orchestrator registry",
                    qualified_id=qid,
                )
            child_endpoint = mount(child["workflow"], f"{qid}_")
            group = dict(node) if native else node
            groups[key] = {
                side: [child_endpoint(side, *item) for item in endpoints]
                for side, endpoints in boundary(group, registry, populate=native and "arguments" not in node).items()
            }

        def endpoint(side, key, field, port):
            if key not in scope["nodes"]:
                raise Error("invalid_edge", f"{prefix}{key}: edge endpoint does not exist")
            qid = scope["nodes"][key]["qualified_id"]
            if key not in groups:
                return qid, field, port
            if field == PORT_FIELDS[side] and port < len(groups[key][side]):
                return groups[key][side][port]
            raise Error("invalid_edge", f"{qid}: undeclared group port {port}", qualified_id=qid)

        for key, edge in scope["edges"].items():
            mapped = {}
            for side, field in PORT_FIELDS.items():
                if field not in edge:
                    field = side + "_handle"
                qid, port_field, port = endpoint(side, str(edge[side]), field, edge[field])
                mapped[side] = qid
                mapped[port_field] = port
            edges[prefix + key] = mapped
        return endpoint

    mount(workflow)
    return {**workflow, "nodes": nodes, "edges": edges}
