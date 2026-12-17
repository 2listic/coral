#!/usr/bin/env python3
"""Generate a local profile and canonical CORAL mesh and ParaView workflow."""

import argparse
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
from protocol import FILE_PORT, IDENTITY, check, leaf, read, write  # noqa: E402
from public_registry import named_ports  # noqa: E402


def parameters(values):
    return {
        name: parameters(value) if isinstance(value, dict) else leaf(str(value), "[Anything]", "")
        for name, value in values.items()
    }


def executable(binary, name, script, input_port, output_port, filename):
    # The executable profile uses a parameter tree with named argument and File declarations.
    return {
        "target": "local",
        "binary": binary,
        "node_id": name,
        "inputs": {input_port: {"type": "file"}},
        "outputs": {output_port: {"type": "file", "path": filename}},
        "argv": {"0": script, "1": "{inputs." + input_port + "}", "2": "{outputs." + output_port + "}"},
    }


def fixture_scope(native):
    """Use the declared endpoints of CORAL's graph-no-name fixture."""
    nodes, edges = native["nodes"], native["edges"]
    signatures = {node["type"]: {side: named_ports(node, side) for side in ("inputs", "outputs")}
                  for node in nodes.values()}
    canonical = {
        key: {"kind": "registered", **{field: node[field] for field in ("type", "position", "name", "value")
                                       if field in node}}
        for key, node in nodes.items()
    }

    def endpoint(edge, side, index, direction):
        key = str(edge[side])
        ports = signatures[nodes[key]["type"]][direction]
        return {"node": key, "port": list(ports)[edge[index]]}

    return signatures, {"nodes": canonical, "edges": {
        key: {"source": endpoint(edge, "source", "source_output", "outputs"),
              "target": endpoint(edge, "target", "target_input", "inputs")}
        for key, edge in edges.items()
    }}


def file_signature(inputs=(), outputs=()):
    return {direction: {name: {"name": name, "type": FILE_PORT} for name in ports}
            for direction, ports in (("inputs", inputs), ("outputs", outputs))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("output", "coral", "plugin", "mesh-graph", "python", "pvpython"):
        parser.add_argument("--" + name, type=Path, required=True)
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    for name in ("backend.config.json", "network.json"):
        if (output / name).exists():
            parser.error(f"{output / name} already exists")

    child = read(args.mesh_graph)
    nodes = child["workflow"]["nodes"]
    filename = nodes.get("9", {})
    if filename.get("type") != "std::string" or filename.get("value") != "grid-1.vtk":
        parser.error("--mesh-graph must be CORAL's test_files/graph-no-name.json")
    filename["value"] = "{output:mesh}"
    child_signatures, child_workflow = fixture_scope(child["workflow"])
    write(output / "backend.config.json", {
        "backend": IDENTITY,
        "configuration": parameters({
            "runs_directory": output / "records",
            "Hosts": {"local": {
                "workdir": output / "work", "rundir": output / "runs",
                "visualizer_root": output / "runs",
            }},
            "Executables": {
                "Mesh": {
                    "target": "local", "node_id": "Mesh", "binary": args.coral.absolute(),
                    "plugin": args.plugin.absolute(), "plugin_id": "dealii",
                    "display_name": "Create mesh",
                },
                "Field": executable(args.python.absolute(), "Field", HERE / "populate_field.py",
                                    "mesh", "field", "field.vtk"),
                "Scene": executable(args.pvpython.absolute(), "Scene", HERE / "save_scene.py",
                                    "field", "scene", "scene.pvsm"),
            },
        }),
    })

    def file(name, consumed):
        return {
            "kind": "registered", "type": "orchestrator::LocalFile", "name": name,
            "configuration": {
                "path": name, "location": "rundir", "output_file": True, "input_file": consumed,
            },
        }

    links = [
        ("0", "mesh", "1", "Produced by"), ("1", "Read by", "2", "mesh"),
        ("2", "field", "3", "Produced by"), ("3", "Read by", "4", "field"),
        ("4", "scene", "5", "Produced by"),
    ]
    workflow = {
        "version": 1,
        "registry": "root",
        "registries": {"root": {
            "orchestrator::Mesh": {**file_signature(), "dynamic_ports": {
                "inputs": {"type": FILE_PORT, "label": "Input file", "binding": "alias"},
                "outputs": {"type": FILE_PORT, "label": "Output file", "binding": "alias"},
            }},
            "orchestrator::LocalFile": file_signature(["Produced by"], ["Read by"]),
            "orchestrator::Field": file_signature(["mesh"], ["field"]),
            "orchestrator::Scene": file_signature(["field"], ["scene"]),
        }, "coral-dealii": child_signatures},
        "workflow": {
            "nodes": {
                "0": {"kind": "delegated", "type": "orchestrator::Mesh", "registry": "coral-dealii",
                      "workflow": child_workflow, "file_outputs": [{"id": "mesh", "port_id": "mesh"}]},
                "1": file("mesh.vtk", True),
                "2": {"kind": "registered", "type": "orchestrator::Field", "name": "Populate field"},
                "3": file("field.vtk", True),
                "4": {"kind": "registered", "type": "orchestrator::Scene", "name": "Save ParaView scene"},
                "5": file("scene.pvsm", False),
            },
            "edges": {
                str(i): {"source": {"node": source, "port": out}, "target": {"node": target, "port": into}}
                for i, (source, out, target, into) in enumerate(links)
            },
        },
    }
    check("workflow-v1", workflow, "invalid_network")
    write(output / "network.json", workflow)


if __name__ == "__main__":
    main()
