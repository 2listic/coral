#!/usr/bin/env python3
"""Generate a local profile and workflow for the CORAL mesh and ParaView scene."""
import argparse
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
from protocol import IDENTITY, leaf, read, write  # noqa: E402


def parameters(values):
    return {
        name: parameters(value) if isinstance(value, dict) else leaf(str(value), "[Anything]", "")
        for name, value in values.items()
    }


def executable(binary, name, *argv):
    return {
        "target": "local",
        "binary": binary,
        "node_id": name,
        "parameter_file": "",
        "argv": {str(i): value for i, value in enumerate(argv)},
    }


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
    filename["value"] = "{output:mesh.vtk}"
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
                "Field": executable(
                    args.python.absolute(), "Field", HERE / "populate_field.py",
                    "{input:mesh.vtk}", "{output:field.vtk}",
                ),
                "Scene": executable(
                    args.pvpython.absolute(), "Scene", HERE / "save_scene.py",
                    "{input:field.vtk}", "{output:scene.pvsm}",
                ),
            },
        }),
    })

    def file(name, consumed):
        return {
            "type": "orchestrator::LocalFile", "name": name,
            "configuration": parameters({
                "path": name, "location": "rundir", "output_file": "true",
                "input_file": str(consumed).lower(),
            }),
        }

    links = [(0, 1, 1, 0), (1, 2, 0, 1), (2, 3, 1, 0), (3, 4, 0, 1), (4, 5, 1, 0)]
    write(output / "network.json", {
        "backend": IDENTITY,
        "workflow": {
            "nodes": {
                "0": {"type": "orchestrator::Mesh", "node_type": "network", "value": child},
                "1": file("mesh.vtk", True),
                "2": {"type": "orchestrator::Field", "name": "Populate field"},
                "3": file("field.vtk", True),
                "4": {"type": "orchestrator::Scene", "name": "Save ParaView scene"},
                "5": file("scene.pvsm", False),
            },
            "edges": {
                str(i): dict(source=source, target=target, source_output=out, target_input=into)
                for i, (source, target, out, into) in enumerate(links)
            },
        },
    })


if __name__ == "__main__":
    main()
