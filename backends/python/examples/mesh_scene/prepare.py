#!/usr/bin/env python3
"""Generate a local profile and canonical CORAL mesh and Python field workflow."""

import argparse
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "src"))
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
        "node_id": name, "kind": "General executable",
        "inputs": {input_port: {"type": "file"}},
        "outputs": {output_port: {"type": "file", "path": filename}},
        "argv": {"0": script, "1": "{inputs." + input_port + "}", "2": "{outputs." + output_port + "}"},
    }


def fixture_scope(native, registry):
    """Resolve native indices against the installed plugin, even for a graph without signatures."""
    nodes, edges = native["nodes"], native["edges"]
    signatures = {node["type"]: {side: named_ports(registry[node["type"]], side) for side in ("inputs", "outputs")}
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
    parser.add_argument("--pvpython", type=Path, help="Also save a ParaView scene for the legacy VTK dataset")
    parser.add_argument("--viewer-url", help="Base URL of Coral Visualizer serving OUTPUT/runs")
    parser.add_argument("--disk", action="store_true", help="Generate a unit disk instead of a square")
    for name in ("output", "coral", "plugin", "mesh-graph", "python"):
        parser.add_argument("--" + name, type=Path, required=True)
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    for name in ("backend.config.json", "network.json"):
        if (output / name).exists():
            parser.error(f"{output / name} already exists")

    child = read(args.mesh_graph)
    nodes = child["workflow"]["nodes"]
    expected = {"1": "std::string", "2": "std::string", "6": "unsigned int", "9": "std::string"}
    if (any(nodes.get(key, {}).get("type") != kind for key, kind in expected.items())
            or nodes["9"].get("value") != "grid-1.vtk" or "value" not in nodes["6"]):
        parser.error("--mesh-graph must be CORAL's test_files/graph-no-name.json")
    nodes["9"]["value"] = "{output:mesh}"
    if args.disk:
        nodes["1"]["value"] = "hyper_ball"
        nodes["2"]["value"] = "0,0 : 1 : false"
    with tempfile.TemporaryDirectory() as directory:
        subprocess.run([args.coral.absolute(), "-p", args.plugin.absolute(), "register"],
                       cwd=directory, check=True)
        child_signatures, child_workflow = fixture_scope(
            child["workflow"], read(Path(directory) / "node_types.json"))
    refinement = child_workflow["nodes"]["6"]
    refinement.update(name="N refinements", configuration={"value": refinement["value"]})
    dataset = "field.vtk" if args.pvpython else "field.vtu"
    executables = {
        "Mesh": {
            "target": "local", "node_id": "Mesh", "binary": args.coral.absolute(),
            "kind": "V1 compatible backend", "transport": "CLI",
            "environment": {"CORAL_PLUGIN": args.plugin.absolute()},
            "display_name": "Create mesh",
        },
        "Field": executable(args.python.absolute(), "Field", HERE / "populate_field.py",
                            "mesh", "field", dataset),
    }
    if args.pvpython:
        executables["Scene"] = executable(args.pvpython.absolute(), "Scene", HERE / "save_scene.py",
                                          "field", "scene", "scene.pvsm")
    profile = {
        "backend": IDENTITY,
        "configuration": parameters({
            "General": {"runs_directory": output / "records"},
            "Hosts": {"local": {
                "connection": "Local", "root": output,
                "directories": {"visualizer_root": output / "runs"},
                **({"visualizer_url": args.viewer_url} if args.viewer_url else {}),
            }},
            "Executables": executables,
        }),
    }

    def file(name, consumed):
        return {
            "kind": "registered", "type": "orchestrator::LocalFile", "name": name,
            "configuration": {
                "path": name, "location": "rundir", "output_file": "true", "input_file": str(consumed).lower(),
            },
        }

    links = [
        ("0", "mesh", "1", "Produced by"), ("1", "Read by", "2", "mesh"),
        ("2", "field", "3", "Produced by"),
    ]
    if args.pvpython:
        links.extend([("3", "Read by", "4", "field"), ("4", "scene", "5", "Produced by")])
    workflow = {
        "version": 1,
        "registry": "root",
        "backend_configuration": profile,
        "registries": {"root": {
            "orchestrator::Mesh": {**file_signature(), "dynamic_ports": {
                "inputs": {"type": FILE_PORT, "label": "Input file", "binding": "alias"},
                "outputs": {"type": FILE_PORT, "label": "Output file", "binding": "alias"},
            }},
            "orchestrator::LocalFile": file_signature(["Produced by"], ["Read by"]),
            "orchestrator::Field": file_signature(["mesh"], ["field"]),
        }, "coral-dealii": child_signatures},
        "workflow": {
            "nodes": {
                "0": {"kind": "delegated", "type": "orchestrator::Mesh", "registry": "coral-dealii",
                      "name": "Create mesh (coral-cpp)", "workflow": child_workflow,
                      "file_outputs": [{"id": "mesh", "port_id": "mesh"}]},
                "1": file("mesh.vtk", True),
                "2": {"kind": "registered", "type": "orchestrator::Field", "name": "Populate field (Python)"},
                "3": file(dataset, bool(args.pvpython)),
            },
            "edges": {
                str(i): {"source": {"node": source, "port": out}, "target": {"node": target, "port": into}}
                for i, (source, out, target, into) in enumerate(links)
            },
        },
    }
    graph = workflow["workflow"]
    if args.pvpython:
        workflow["registries"]["root"]["orchestrator::Scene"] = file_signature(["field"], ["scene"])
        graph["nodes"]["4"] = {"kind": "registered", "type": "orchestrator::Scene", "name": "Save ParaView scene"}
        graph["nodes"]["5"] = file("scene.pvsm", False)
    for index, node in enumerate(graph["nodes"].values()):
        node["position"] = {"x": 500 * index, "y": 0}
    dashboard = {
        "version": 1, "default_view": "mesh",
        "views": {"mesh": {"name": "Mesh and field", "panels": [{
            "id": "field", "label": "Point field · sample = x + 2y",
            "grid": {"x": 0, "y": 0, "w": 8, "h": 8},
            "items": [
                {"id": "refine", "kind": "slider", "label": "N refinements", "start": 0, "end": 6,
                 "destination": {"node_path": ["0", "6"], "configuration_path": ["value"]}},
                {"id": "run", "kind": "run_controls"},
                {"id": "status", "kind": "run_status"},
                {"id": "open", "kind": "open_artifact", "label": "Open field in Visualizer",
                 "source": {"node_path": ["2"], "name": dataset}},
            ],
        }]}},
    }
    check("dashboard-v1", dashboard, "invalid_dashboard")
    workflow["extensions"] = {"dealiix.dashboard.v1": dashboard}
    check("workflow-v1", workflow, "invalid_network")
    write(output / "backend.config.json", profile)
    write(output / "network.json", workflow)


if __name__ == "__main__":
    main()
