"""Translate source text to a draft using the selected backend's registry."""

import ast
import math
from collections import Counter

from protocol import Error, compatible_native_port, require_configuration
from public_registry import public_registry, python_input_orders


class Graph:
    """A flat saved graph with stable IDs, named ports and left-to-right layout."""

    def __init__(self, registry):
        self.registry = registry
        self.signatures = {}
        self.nodes = {}
        self.edges = {}

    def add(self, kind, *, node_kind="registered", **settings):
        if len(self.nodes) >= 256:
            raise Error("unsupported_source", "Import at most 256 nodes including literals and files.")
        definition = self.registry[kind]
        self.signatures[kind] = {key: definition[key] for key in ("inputs", "outputs", "dynamic_ports")
                                 if key in definition}
        key = str(len(self.nodes))
        self.nodes[key] = {"id": key, "kind": node_kind, "type": kind, **settings}
        return key

    def connect(self, source, output, target, port):
        self.edges[str(len(self.edges))] = {
            "source": {"node": source, "port": output},
            "target": {"node": target, "port": port},
        }

    def workflow(self):
        from graphlib import TopologicalSorter

        parents = {key: set() for key in self.nodes}
        for edge in self.edges.values():
            parents[edge["target"]["node"]].add(edge["source"]["node"])
        depth, rows = {}, Counter()
        for key in TopologicalSorter(parents).static_order():
            column = max((depth[parent] + 1 for parent in parents[key]), default=0)
            depth[key] = column
            self.nodes[key]["position"] = {"x": column * 360, "y": rows[column] * 240}
            rows[column] += 1
        return {"nodes": self.nodes, "edges": self.edges}

    def document(self):
        return {"version": 1, "registry": "orchestrator", "registries": {"orchestrator": self.signatures},
                "workflow": self.workflow()}


def reject(node, message):
    raise Error("unsupported_source", f"Line {node.lineno}: {message}")


def python_graph(source, registry, target, *, input_orders=None):
    """Read a straight-line expression graph. Never import modules or evaluate source."""
    try:
        tree = ast.parse(source, mode="exec")
    except (SyntaxError, ValueError, RecursionError) as error:
        raise Error("unsupported_source", f"Invalid Python source: {error}") from error

    try:
        return _python_graph(tree, registry, target, input_orders or {})
    except RecursionError as error:
        raise Error("unsupported_source", "Python expression nesting is too deep.") from error


def _python_child(registry, target):
    entry = registry.get(target)
    value = entry.get("value") if isinstance(entry, dict) else None
    child = value.get("registry") if isinstance(value, dict) else None
    if not isinstance(child, dict):
        raise Error("target_unavailable", f"Cannot access the Python registry on {target}.")
    return child


def _python_graph(tree, registry, target, input_orders):
    child = _python_child(registry, target)
    graph = Graph(child)
    bindings = {}
    modules = {}

    def symbol(node):
        if isinstance(node, ast.Name) and node.id not in bindings:
            return modules.get(node.id, node.id)
        if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name) and node.value.id in modules:
            return modules[node.value.id] + "." + node.attr
        reject(node, "Use a registered function name or a registered module function.")

    def expression(node, need_result=True):
        if isinstance(node, ast.Name):
            if node.id not in bindings:
                reject(node, f"Unknown value {node.id}.")
            return bindings[node.id]
        if isinstance(node, ast.Call):
            name = symbol(node.func)
            definition = child.get(name, {})
            if definition.get("node_type") != "function":
                reject(node, f"{name} is not a registered Python function on {target}.")
            ports = definition["inputs"]
            if len(node.args) > len(ports):
                reject(node, f"Too many arguments for {name}.")
            order = input_orders.get(name, ())
            if node.args and (len(order) != len(ports) or set(order) != ports.keys()):
                reject(node, f"No reliable parameter order for {name}. Use named arguments.")
            args = dict(zip(order, node.args))
            for keyword in node.keywords:
                if keyword.arg not in ports or keyword.arg in args:
                    reject(keyword, f"Unknown or repeated argument to {name}.")
                args[keyword.arg] = keyword.value
            if args.keys() != ports.keys():
                reject(node, f"Supply all inputs for {name}: {', '.join(ports)}.")
            inputs = {key: expression(value) for key, value in args.items()}
            key = graph.add(name)
            for port, (producer, output, spec) in inputs.items():
                if not compatible_native_port([spec["type"], *spec.get("bases", [])], ports[port]["type"], child):
                    reject(node, f"Incompatible value for {name}.{port}.")
                graph.connect(producer, output, key, port)
        else:
            if isinstance(node, ast.Constant):
                value = node.value
            elif (isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd))
                  and isinstance(node.operand, ast.Constant) and type(node.operand.value) in (float, int)):
                value = -node.operand.value if isinstance(node.op, ast.USub) else node.operand.value
            else:
                reject(node, "Use a literal, a previously assigned value or a function call.")
            name = type(value).__name__
            definition = child.get(name, {})
            if (type(value) not in (int, float, str, bool) or definition.get("node_type") != "primitive"
                    or isinstance(value, float) and not math.isfinite(value)
                    or isinstance(value, int) and value.bit_length() > 53):
                reject(node, f"Unsupported {name} literal.")
            text = str(value).lower() if isinstance(value, bool) else str(value)
            if any(0xD800 <= ord(c) <= 0xDFFF for c in text):
                reject(node, "Expected Unicode text.")
            key = graph.add(name, value=text)
        if need_result:
            if len(definition["outputs"]) != 1:
                reject(node, f"Expected exactly one output from {name}.")
            port, spec = next(iter(definition["outputs"].items()))
            return key, port, spec

    for statement in tree.body:
        if isinstance(statement, ast.Import):
            for alias in statement.names:
                local = alias.asname or alias.name
                if (local in bindings or local in modules or "." in alias.name
                        or not any(name.startswith(alias.name + ".") for name in child)):
                    reject(statement, "Only registered module names can be imported.")
                modules[local] = alias.name
        elif (isinstance(statement, ast.Assign) and len(statement.targets) == 1
              and isinstance(statement.targets[0], ast.Name)):
            name = statement.targets[0].id
            if name in modules:
                reject(statement, "A module alias cannot be reassigned.")
            bindings[name] = expression(statement.value)
        elif isinstance(statement, ast.Expr) and isinstance(statement.value, ast.Call):
            expression(statement.value, need_result=False)
        else:
            reject(statement, "Expected an assignment, registered module name or function call.")
    if not graph.nodes:
        raise Error("unsupported_source", "Expected a Python expression graph.")
    root = Graph(registry)
    root.add(target, node_kind="delegated", registry="python", workflow=graph.workflow())
    document = root.document()
    document["registries"]["python"] = graph.signatures
    return document


def import_source(config, request, discover_native):
    require_configuration(request, config)
    language = request.get("language", "bash")
    options = request.get("options", {})
    args = request.get("arguments", [])
    source = request["source"]
    digest = {"configuration_digest": request["configuration_digest"]}
    if language == "python":
        native = discover_native()
        candidates = [key for key in config.targets
                      if native.get(key, {}).get("value", {}).get("registry", {}).get("__backend", {}).get("id") == "coral-python"]
        if not candidates:
            raise Error("unsupported_language", "Configure a coral-python target to import Python.")
        if args or options.keys() - {"target"}:
            raise Error("unsupported_source", "Python accepts only the target option.")
        target = options.get("target", candidates[0] if len(candidates) == 1 else None)
        if target not in candidates:
            raise Error("unknown_scope", "Select options.target from " + ", ".join(candidates))
        orders = python_input_orders(_python_child(native, target))
        registry = public_registry(native)
        return {**digest, "registry_digest": registry["__backend"]["registry_digest"],
                "document": python_graph(source, registry, target, input_orders=orders),
                "notes": ["Only data dependencies impose order. Review the graph before submitting it."]}
    if language == "bash":
        from bash_import import translate
        return {**digest, **translate(source, args, options, config, lambda: public_registry(discover_native()))}
    raise Error("unsupported_language", "Choose a language advertised by this backend.")
