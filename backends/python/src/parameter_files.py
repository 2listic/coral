"""Materialize parameter file nodes inside saved CORAL graphs."""

import json
from decimal import Decimal, InvalidOperation
import re
from graphlib import TopologicalSorter
from pathlib import PurePosixPath
from urllib.parse import quote, unquote

from executable_ports import argument_at
from json_values import selection_options
from primitive_values import evaluate_expression, primitive_scalar, scalar_text
from public_registry import PRIMITIVE_NODE_TYPES
from registry_scopes import node_registry
from protocol import (
    JSON_READERS,
    LITERAL_DEFAULTS,
    SELECTION_TYPE,
    Error,
    check,
    dependencies,
    leaf,
    merge_choices,
    parameter_text,
)

LITERAL_TYPES = {
    "string": "std::string",
    "selection": "std::string",
    "int": "int",
    "unsigned int": "unsigned int",
    "double": "double",
    "bool": "bool",
}

LITERAL_KINDS = {type_name: kind for kind, type_name in LITERAL_TYPES.items() if kind != "selection"}
INTEGER_PATTERN = r"^[+-]?[0-9]+$"
NUMBER_PATTERN = r"^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$"


def parameter_handle(path, direction):
    """Encode a configuration path as the handle of an exposed port."""
    text = json.dumps(list(path), ensure_ascii=False, separators=(",", ":"))
    encoded = quote(text, safe="-_.!~*'()")
    return f"parameter-{direction}-{encoded}"


def parameter_handle_path(handle, direction):
    prefix = f"parameter-{direction}-"
    try:
        if handle.startswith(prefix):
            path = json.loads(unquote(handle.removeprefix(prefix)))
            if isinstance(path, list) and all(isinstance(part, str) for part in path):
                return tuple(path)
    except ValueError:
        pass
    return None


def workflow_input_ports(network, prefix=""):
    """Map public handle paths to unbound CORAL parameter-file inputs."""
    workflow = network["workflow"]
    wired = {
        (str(edge["target"]), parameter_handle_path(edge["target_handle"], "input"))
        for edge in workflow["edges"].values()
        if "target_handle" in edge
    }
    ports = {}
    for key, node in sorted(workflow["nodes"].items(), key=lambda item: int(item[0])):
        address = prefix + key
        if node.get("node_type") == "network":
            ports.update(workflow_input_ports(node["value"], address + "_"))
        kind = LITERAL_KINDS.get(node["type"], node["type"])
        for port in node.get("configuration_exposures", {}).get("exposures", []):
            if (port["input"] and not port["output"] and port["path"] == ["value"]
                    and port["type"] == kind and (key, ("value",)) not in wired):
                ports[("$workflow", address, "value")] = (node, port)
        for port in node.get("parameter_bindings", {}).get("exposures", []):
            path = tuple(port["path"])
            if port["input"] and (key, path) not in wired:
                ports[("$workflow", address, *path)] = (node, port)
    return ports


def parse_prm(text):
    sections = [{}]
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        if line.startswith("subsection "):
            section = sections[-1].setdefault(line[11:].strip(), {})
            sections.append(section)
        elif line == "end" and len(sections) > 1:
            sections.pop()
        elif line.startswith("set ") and "=" in line:
            name, value = line[4:].split("=", 1)
            sections[-1][name.strip()] = leaf(value.strip(), "[Anything]", "")
        else:
            raise Error("invalid_parameters", f"Unsupported PRM line {line!r}")
    if len(sections) != 1:
        raise Error("invalid_parameters", "Unterminated PRM subsection")
    return sections[0]


def exposure(node, edge, direction, metadata="parameter_bindings"):
    try:
        endpoint = "source" if direction == "output" else "target"
        path = parameter_handle_path(edge[f"{endpoint}_handle"], direction)
        return next(
            item
            for item in node[metadata]["exposures"]
            if tuple(item["path"]) == path and item[direction]
        )
    except (KeyError, StopIteration) as error:
        raise Error(
            "invalid_edge",
            f"{node['qualified_id']}: undeclared {direction} parameter port",
            qualified_id=node["qualified_id"],
        ) from error


def entry(tree, path, qid):
    for key in path:
        tree = tree.get(key) if isinstance(tree, dict) else None
    if not isinstance(tree, dict) or not isinstance(tree.get("value"), str):
        raise Error(
            "invalid_parameters", f"{qid}: missing parameter {' / '.join(path)}",
            qualified_id=qid,
        )
    return tree


def convert(value, kind, qid):
    if kind in {"string", "std::string", "selection"} or kind not in LITERAL_TYPES:
        return value
    if kind == "bool" and value in {"true", "false"}:
        return value
    if kind == "unsigned int":
        return str(primitive_scalar(value, kind, qid))
    if kind == "int" and re.fullmatch(r"[+-]?[0-9]+", value):
        return str(int(value))
    if kind == "double" and re.fullmatch(
        r"[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?", value
    ):
        return value
    raise Error(
        "invalid_parameters", f"{qid}: {value!r} is invalid for a {kind} parameter",
        qualified_id=qid,
    )


def section_at(tree, path):
    for part in path:
        tree = tree.get(part, {}) if isinstance(tree, dict) else {}
    return tree if isinstance(tree, dict) else {}


def parameter_editor(declaration):
    from public_registry import editor_tree
    return editor_tree({"field": declaration})["field"].get("editor", {})


def parameter_type(declaration):
    editor = parameter_editor(declaration)
    if "editor" not in declaration and declaration.get("selection_options"):
        return "selection"
    return editor.get("port_type", {
        "selection": "selection", "boolean": "bool", "integer": "int", "number": "double",
    }.get(editor.get("kind"), "string"))


def selection_choices(template, effective, path):
    """Use the declared editor, or the native pattern and its declared sibling."""
    declared = section_at(template, path)
    if "editor" not in declared and (sibling := declared.get("selection_options")):
        parent = section_at(effective, path[:-1])
        text = parent.get(sibling, {}).get("value", "")
        return [option.strip() for option in text.split("|") if option.strip()]
    editor = parameter_editor(declared)
    return editor.get("choices") if editor.get("kind") == "selection" else None


def check_selection_edge(offered, accepted, qid):
    if accepted is not None and (not offered or not set(offered).issubset(accepted)):
        raise Error("invalid_edge", f"{qid}: selection {offered} is incompatible with {accepted}", qualified_id=qid)


def validate_parameter_values(template, effective, qid, path=()):
    for key, declared in template.items():
        actual = effective.get(key)
        if not isinstance(declared, dict) or not isinstance(actual, dict):
            continue
        address = (*path, key)
        if not isinstance(declared.get("value"), str):
            validate_parameter_values(declared, actual, qid, address)
            continue
        value = actual["value"]
        options = selection_choices(template, effective, (key,))
        editor = parameter_editor(declared)
        kind = editor.get("kind")
        message = None
        if options is not None and value not in options:
            message = f"choose one of {options}"
        elif kind == "boolean" and value not in {"true", "false"}:
            message = "expected true or false"
        elif kind in {"integer", "number"}:
            try:
                number = Decimal(value)
                if (not number.is_finite() or not re.fullmatch(
                    INTEGER_PATTERN if kind == "integer" else NUMBER_PATTERN, value
                )):
                    raise InvalidOperation
            except InvalidOperation:
                message = f"expected a finite {kind}"
            else:
                if ("minimum" in editor and number < Decimal(str(editor["minimum"]))
                        or "maximum" in editor and number > Decimal(str(editor["maximum"]))):
                    message = "value is outside the declared bounds"
        if message:
            raise Error("invalid_parameters", f"{qid}: {' / '.join(address)}: {message}",
                        qualified_id=qid)


def bind_configuration(workflow, registry, *, canonical=False):
    """Resolve exposed values before scheduling, leaving the saved graph intact."""
    metadata = "configuration_exposures"
    nodes, edges = workflow["nodes"], workflow["edges"]
    choices = {}
    literals = {}
    primitive_values = {}
    runtime_inputs = {}
    domains = {}
    workflow_ports = {}
    workflow_bindings = {}
    definitions = {
        key: node_registry(registry, node).get(node["type"], {}) for key, node in nodes.items()
    }
    for key, node in nodes.items():
        type_name = node["type"]
        definition = definitions[key]
        if (
            node.get("node_type") == "network"
            and definition.get("workflow_inputs")
        ):
            workflow_ports[key] = workflow_input_ports(node["value"])
        if "choices" in node and not definition.get("selection_source"):
            raise Error("invalid_parameters", "Only a selection literal can specialize its choices", qualified_id=node["qualified_id"])
        if type_name in LITERAL_DEFAULTS:
            qid = node["qualified_id"]
            if (
                node.get("node_type", definition["node_type"]) != definition["node_type"]
                or "parameter_bindings" in node
            ):
                raise Error("invalid_network", f"{qid}: set literal text in value")
            for field in ("arguments", "inputs", "outputs"):
                if node.get(field, definition[field]) != definition[field]:
                    raise Error("invalid_network", f"{qid}: {field} disagrees with the literal registry")
            choices[key] = merge_choices(definition["configuration"], node.get("configuration", {}), qid)
            if "value" in node and "value" not in node.get("configuration", {}):
                choices[key]["value"]["value"] = node["value"]
            for port in node.get(metadata, {}).get("exposures", []):
                if port["path"] != ["value"] or port["type"] != LITERAL_KINDS[type_name] or not port["input"] or port["output"]:
                    raise Error("invalid_parameters", f"{qid}: only expose the typed value input", qualified_id=qid)
        if type_name in JSON_READERS:
            choices[key] = merge_choices(definition["configuration"], node.get("configuration", {}), node["qualified_id"])
            if JSON_READERS[type_name] == "selection":
                domains[key] = selection_options(choices[key]["options"]["value"], node["qualified_id"])
        if type_name == SELECTION_TYPE:
            qid = node["qualified_id"]
            if node.get("node_type", "void_function") != "void_function" or "parameter_bindings" in node:
                raise Error("invalid_network", f"{qid}: set Selection options in configuration")
            template = definition["configuration"]
            choices[key] = merge_choices(template, node.get("configuration", {}), qid)
            if "choices" in node or "value" in node:
                domain = node.get("choices", definition["arguments"][0]["choices"])
                value = node.get("value", definition["value"])
                if value not in domain:
                    raise Error("invalid_parameters", f"{qid}: selection value is outside its choices", qualified_id=qid)
                choices[key]["choice"]["value"] = value
            else:
                validate_parameter_values(template, choices[key], qid)
                domain = selection_choices(template, choices[key], ["choice"])
            domains[key] = domain
        qid = node["qualified_id"]
        template = definition.get("configuration", {})
        if key not in choices:
            choices[key] = merge_choices(template, node.get("configuration", {}), qid)
        if metadata not in node:
            continue
        if not definition.get("configuration_exposable"):
            raise Error("invalid_parameters", f"{qid}: this node cannot expose configuration",
                        qualified_id=qid)
        seen = set()
        for port in node[metadata]["exposures"]:
            path = tuple(port["path"])
            if path in seen or not (port["input"] or port["output"]):
                raise Error("invalid_parameters", f"{qid}: invalid repeated or unused exposure {path}")
            seen.add(path)
            entry(choices[key], path, qid)
            declared = section_at(template, path)
            if isinstance(declared.get("value"), str) and type_name not in LITERAL_DEFAULTS:
                expected = parameter_type(declared)
                if LITERAL_TYPES.get(expected, expected) != LITERAL_TYPES.get(port["type"], port["type"]) or (
                    canonical and expected == "selection" and port["type"] != "selection"
                ):
                    raise Error("invalid_parameters", f"{qid}: exposure {' / '.join(path)} requires {expected}",
                                qualified_id=qid)

    incoming = {}
    configuration_edges = {}
    execution_edges = {}
    for key, edge in edges.items():
        if "source_handle" not in edge and "target_handle" not in edge:
            execution_edges[key] = edge
            continue
        configuration_edges[key] = edge
        incoming.setdefault(str(edge["target"]), []).append(edge)
    parents = dependencies({**workflow, "edges": configuration_edges})
    for target in TopologicalSorter(parents).static_order():
        seen = set()
        input_source = None
        for edge in incoming.get(target, []):
            source = str(edge["source"])
            qid = nodes[target]["qualified_id"]
            path = parameter_handle_path(edge.get("target_handle", ""), "input")
            child = None
            if path and path[0] == "$workflow" and target in workflow_ports:
                endpoint = workflow_ports[target].get(path)
                if endpoint is None:
                    raise Error(
                        "invalid_edge", f"{qid}: undeclared CORAL workflow input {path[1:]}",
                        qualified_id=qid,
                    )
                child, port = endpoint
            else:
                port = exposure(nodes[target], edge, "input", metadata)
            value = literals.get(source)
            source_type = nodes[source]["type"]
            output = argument_at(definitions[source], "outputs", edge.get("source_output"))
            runtime = source_type in JSON_READERS or source in runtime_inputs or bool(output and output.get("runtime_value"))
            if runtime and "source_handle" not in edge:
                if not (output and output.get("runtime_value")) and edge.get("source_output") != 0:
                    raise Error("invalid_edge", f"{qid}: expected the scalar output", qualified_id=qid)
                output_type = output["type"] if output else source_type
                output_type = LITERAL_TYPES.get(output_type, output_type)
            elif value is not None:
                if edge.get("source_output") != 0:
                    raise Error("invalid_edge", f"{qid}: expected the literal output")
                output_type = nodes[source]["type"]
            elif "source_handle" in edge:
                output = exposure(nodes[source], edge, "output", metadata)
                output_path = output["path"]
                output_type = LITERAL_TYPES.get(output["type"], output["type"])
            else:
                definition = definitions[source]
                try:
                    index = definition["outputs"][edge["source_output"]]
                    argument = definition["arguments"][index] if index >= 0 else {}
                    output_path = argument["configuration_path"]
                except (IndexError, KeyError) as error:
                    raise Error("invalid_edge", f"{qid}: expected a configuration output") from error
                output_type = argument["type"]
            accepted = port.get("choices")
            if child is None:
                declared = selection_choices(
                    definitions[target].get("configuration", {}), choices.get(target, {}), path
                )
                if declared is not None:
                    accepted = declared
            offered = domains.get(source, (output or {}).get("choices"))
            if "source_handle" in edge:
                live = selection_choices(definitions[source].get("configuration", {}), choices[source], output_path)
                offered = live if live is not None else output.get("choices")
            check_selection_edge(offered, accepted, qid)
            if output_type == "selection":
                output_type = "std::string"
            if path in seen or output_type != LITERAL_TYPES.get(port["type"], port["type"]):
                raise Error("invalid_edge", f"{qid}: incompatible or repeated input for {path}", qualified_id=qid)
            seen.add(path)
            if runtime and "source_handle" not in edge:
                if nodes[target]["type"] not in LITERAL_DEFAULTS or path != ("value",) or child is not None:
                    raise Error("invalid_edge", f"{qid}: connect a runtime value to a typed primitive input",
                                qualified_id=qid)
                runtime_inputs[target] = (source, output["port_id"])
                continue
            if value is None:
                value = entry(
                    choices.get(source, {}), output_path, nodes[source]["qualified_id"]
                )["value"]
                if child is None or port["type"] in LITERAL_TYPES:
                    value = convert(value, port["type"], qid)
            if child is None:
                entry(choices[target], path, qid)["value"] = value
                input_source = source
            else:
                overrides = workflow_bindings.setdefault(target, {})
                overrides.setdefault(child["qualified_id"], []).append({
                    "path": port["path"], "value": value, **({"choices": offered} if offered is not None else {}),
                })
        node = nodes[target]
        if node["type"] in LITERAL_DEFAULTS and target not in runtime_inputs:
            qid = node["qualified_id"]
            kind = LITERAL_KINDS[node["type"]]
            current = choices[target]
            value = primitive_scalar(current["value"]["value"], kind, qid)
            validate_parameter_values(definitions[target]["configuration"], current, qid)
            upstream = None if input_source is None else choices.get(input_source, {})
            expression = current["output_value"]["value"]
            result = evaluate_expression(expression, value, kind, upstream, qid)
            literals[target] = current["value"]["value"] if kind == "double" and expression == "{value}" else scalar_text(result)
            port = argument_at(definitions[target], "outputs", 0)["port_id"]
            primitive_values[qid] = {"input_value": value, "port_values": {port: result}}
    return choices, execution_edges, workflow_bindings, primitive_values, runtime_inputs, domains


def lower_coral_values(workflow, registry, workflow_inputs):
    """Use a configured default or forward the connected source to each consumer."""
    nodes, edges = workflow["nodes"], workflow["edges"]
    order = TopologicalSorter(dependencies(workflow)).static_order()
    for key in order:
        node = nodes[key]
        definition = registry.get(node["type"], {})
        # A v1 literal can store its fallback directly in value, leaving
        # configuration empty even when the value input is connected.
        if (definition.get("node_type") not in PRIMITIVE_NODE_TYPES
                or "parameter_bindings" in node
                or ("value" not in node.get("configuration", {}) and "configuration_exposures" not in node)):
            continue
        qid = node["qualified_id"]
        configuration = node.pop("configuration", {})
        kind = LITERAL_KINDS.get(node["type"], node["type"])
        inputs = [
            (edge_key, edge) for edge_key, edge in edges.items()
            if str(edge["target"]) == key and "target_handle" in edge
        ]
        supplied = workflow_inputs.get(qid, [])
        if len(inputs) + len(supplied) > 1:
            raise Error("invalid_edge", f"{qid}: the value input has more than one source", qualified_id=qid)
        if inputs:
            edge_key, provider = inputs[0]
            binding = exposure(node, provider, "input", "configuration_exposures")
            if binding["path"] != ["value"] or binding["type"] != kind:
                raise Error("invalid_edge", f"{qid}: expected the typed value input", qualified_id=qid)
            producer = nodes[str(provider["source"])]
            source = node_registry(registry, producer).get(producer["type"], {})
            if not source:
                raise Error("unknown_node", f"{producer['type']} is unavailable",
                            qualified_id=producer["qualified_id"])
            if "source_output" in provider and source.get("node_type") not in PRIMITIVE_NODE_TYPES:
                output = argument_at(source, "outputs", provider["source_output"]) or {}
                if "configuration_path" not in output and not output.get("runtime_value"):
                    raise Error("invalid_edge", f"{qid}: the value input requires a literal, configuration "
                                "output or runtime value", qualified_id=qid)
            del edges[edge_key]
            for edge in edges.values():
                if str(edge["source"]) == key and edge.get("source_output") == 0:
                    edge.pop("source_output")
                    edge.update({field: value for field, value in provider.items() if field.startswith("source")})
        local = supplied[0]["value"] if supplied else configuration.get("value", {}).get("value", node.get("value"))
        if local is not None:
            node["value"] = convert(local, kind, qid) if kind in LITERAL_TYPES else local
        node.pop("configuration_exposures", None)


def stage_parameter_files(network, load, registry, artifacts, occupied, workflow_inputs):
    workflow = network["workflow"]
    nodes, edges = workflow["nodes"], workflow["edges"]
    lower_coral_values(workflow, registry, workflow_inputs)
    trees = {}
    filenames = {}
    wrapped_requests = {}
    for key, node in nodes.items():
        if node.get("node_type") == "network":
            stage_parameter_files(
                node["value"], load, registry, artifacts, occupied, workflow_inputs
            )
        if "parameter_bindings" not in node:
            continue
        qid = node["qualified_id"]
        source = node.get("value", "")
        suffix = PurePosixPath(source).suffix
        if suffix not in {".json", ".prm"} or "\x00" in source:
            raise Error(
                "invalid_parameters", f"{qid}: expected a .json or .prm source file"
            )
        filename = f"parameter-{qid}{suffix}"
        filenames[key] = filename
        content = load(source)
        if node["parameter_bindings"]["exposures"]:
            if suffix == ".prm":
                tree = parse_prm(content)
            else:
                tree = json.loads(content)
                files = tree.get("files") if isinstance(tree, dict) else None
                if isinstance(files, dict) and isinstance(files.get("parameters.prm"), str):
                    wrapped_requests[key] = tree
                    tree = parse_prm(files["parameters.prm"])
            check("parameters", tree, "invalid_parameters")
            trees[key] = tree
            for item in node["parameter_bindings"]["exposures"]:
                entry(tree, item["path"], qid)
        else:
            artifacts[filename] = content
    if not trees:
        finish_files(nodes, filenames)
        return
    order = list(TopologicalSorter(dependencies(workflow)).static_order())
    incoming = {}
    for edge in edges.values():
        if "target_handle" in edge:
            incoming.setdefault(str(edge["target"]), []).append(edge)
    for key in order:
        if key not in trees:
            continue
        node = nodes[key]
        qid = node["qualified_id"]
        needed = {
            tuple(item["path"])
            for item in node["parameter_bindings"]["exposures"]
            if item["input"]
        }
        for binding in workflow_inputs.get(qid, []):
            path = tuple(binding["path"])
            needed.remove(path)
            check_selection_edge(binding.get("choices"), selection_choices(trees[key], trees[key], path), qid)
            entry(trees[key], path, qid)["value"] = binding["value"]
        for edge in incoming.get(key, []):
            binding = exposure(node, edge, "input")
            path = tuple(binding["path"])
            if path not in needed:
                raise Error("invalid_edge", f"{qid}: repeated parameter input {path}")
            needed.remove(path)
            source_key = str(edge["source"])
            source = nodes[source_key]
            offered = None
            if "source_handle" in edge:
                output = exposure(source, edge, "output")
                offered = selection_choices(trees[source_key], trees[source_key], output["path"])
                value = entry(
                    trees[source_key], output["path"], source["qualified_id"]
                )["value"]
            elif (
                edge["source_output"] == 0
                and source["type"] in LITERAL_TYPES.values()
                and source_key not in filenames
                and isinstance(source.get("value"), str)
            ):
                value = source["value"]
            else:
                raise Error(
                    "invalid_edge",
                    f"{qid}: parameter input requires a literal or a parameter output",
                )
            check_selection_edge(offered, selection_choices(trees[key], trees[key], path), qid)
            entry(trees[key], path, qid)["value"] = convert(value, binding["type"], qid)
        if needed:
            raise Error("invalid_edge", f"{qid}: missing bindings for {sorted(needed)}")
        if key in wrapped_requests:
            request = wrapped_requests[key]
            request["files"]["parameters.prm"] = parameter_text(trees[key], "parameters.prm")
            artifacts[filenames[key]] = json.dumps(request, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
        else:
            artifacts[filenames[key]] = parameter_text(trees[key], filenames[key])

    next_id = max(map(int, nodes), default=-1) + 1
    for key, edge in list(edges.items()):
        if "target_handle" in edge:
            exposure(nodes[str(edge["target"])], edge, "input")
            del edges[key]
        elif "source_handle" in edge:
            source_key = str(edge["source"])
            source = nodes[source_key]
            output = exposure(source, edge, "output")
            literal_type = LITERAL_TYPES[output["type"]]
            if literal_type not in registry:
                raise Error(
                    "unknown_node", f"The CORAL plugin cannot construct {literal_type}"
                )
            while f"{source['qualified_id']}_parameter_{next_id}" in occupied:
                next_id += 1
            qid = f"{source['qualified_id']}_parameter_{next_id}"
            occupied.add(qid)
            value = entry(trees[source_key], output["path"], source["qualified_id"])[
                "value"
            ]
            nodes[str(next_id)] = {
                "type": literal_type,
                "qualified_id": qid,
                "value": convert(value, output["type"], qid),
            }
            edge["source"] = next_id
            edge["source_output"] = 0
            del edge["source_handle"]
            next_id += 1
    finish_files(nodes, filenames)


def finish_files(nodes, filenames):
    for key, filename in filenames.items():
        del nodes[key]["parameter_bindings"]
        nodes[key]["value"] = filename
