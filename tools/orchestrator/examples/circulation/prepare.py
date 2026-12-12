#!/usr/bin/env python3
"""Write a backend profile and saved network for the MOX circulation examples."""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from parameter_files import entry, parse_prm  # noqa: E402
from protocol import IDENTITY, leaf, read, write  # noqa: E402


def parameters(values):
    return {
        key: parameters(value) if isinstance(value, dict) else leaf(str(value), "[Anything]", "")
        for key, value in values.items()
    }


def target(name, binary, argv=None, parameter_file="", host="compute"):
    result = {
        "binary": binary,
        "target": host,
        "node_id": name,
        "parameter_file": parameter_file,
    }
    if argv is not None:
        result["argv"] = {str(index): value for index, value in enumerate(argv)}
    return result


def heart_target(args, source_directory):
    result = target("LifeXHeartSimulator", args.python, [
        str(source_directory / "lifex_heart.py"), "{parameters_file}",
        "{output:inputs/electromechanics.csv}",
    ], parameter_file="heart.json", host="data")
    result["parameter_template"] = str(source_directory / "lifex_heart.parameters.json")
    result["display_name"] = "life-X heart simulator (mock)"
    return result


def host_profile(args, *, scheduler="none", time_limit="00:10:00"):
    profile = {
        "address": args.host or "",
        "workdir": args.workspace,
        "rundir": str(Path(args.workspace) / "runs"),
        "scheduler": scheduler,
    }
    if args.mpi_launcher:
        profile["mpi"] = {"launcher": args.mpi_launcher}
    if scheduler == "slurm":
        profile["slurm"] = {"partition": args.partition, "time_limit": time_limit}
    return profile


class Workflow:
    def __init__(self, remote):
        self.file_kind = "RemoteFile" if remote else "LocalFile"
        self.nodes = {}
        self.edges = {}

    def add(self, kind, name, configuration):
        key = len(self.nodes)
        self.nodes[str(key)] = {
            "type": f"orchestrator::{kind}",
            "node_type": "void_function",
            "name": name,
            "configuration": configuration,
        }
        return key

    def connect(self, source, target, source_port, target_port):
        self.edges[str(len(self.edges))] = {
            "source": source, "target": target,
            "source_output": source_port, "target_input": target_port,
        }

    def file(self, path, producer=None, consumer=None):
        key = self.add(self.file_kind, path, parameters({
            "path": path,
            "input_file": "true" if consumer is not None else "false",
            "output_file": "true" if producer is not None else "false",
            "location": "rundir" if producer is not None else "workdir",
        }))
        if producer is not None:
            self.connect(producer, key, 1, 0)
        if consumer is not None:
            self.connect(key, consumer, 0, 1)


def metric_parameters(source, model, smoke=False):
    tree = parse_prm(source.read_text())
    section = ("MetricFlowSystem<1, 3>",)
    mesh = "adan56.vtk"
    replacements = {
        ("Vtk file path for mesh input",): f"{{input:inputs/{mesh}}}",
        ("Inflow CSV file",): "{input:inflow.csv}",
        ("Output directory",): "output",
        ("Output terminal CSV file",): "terminals.csv",
    }
    if smoke:
        replacements.update({
            ("Number of global refinement",): "0",
            ("Tolerance ramp enabled",): "false",
            ("IDA parameters", "Final time"): "0.002",
            ("IDA parameters", "Time interval between each output"): "0.001",
        })
    for path, value in replacements.items():
        entry(tree, [*section, *path], model)["value"] = value
    return tree


def add_pressure_smoke(workflow, args, circulation, executables):
    coral, plugin, graph_path = args.pressure_smoke
    validator = workflow.add("PreparePressure", "Sample ADAN56 terminal pressure", {})
    workflow.file("output/terminals.csv", producer=circulation, consumer=validator)
    workflow.file("inputs/pressure_to_poisson.py", consumer=validator)
    executables["PreparePressure"] = target("PreparePressure", args.python, [
        "{input:inputs/pressure_to_poisson.py}", "{input:output/terminals.csv}",
        "{output:boundary_pressure.prm}",
    ])
    graph = read(Path(graph_path))
    nodes = graph["workflow"]["nodes"]
    if nodes.get("2", {}).get("value") != "poisson_2d.prm":
        raise ValueError("Use ImmersX's coral/examples/poisson_2d.json for --pressure-smoke")
    for node in nodes.values():
        node.pop("qualified_id", None)
    nodes["2"]["value"] = "{input:boundary_pressure.prm}"
    receiver = workflow.add("PressurePoisson", "ImmersX terminal pressure transfer test", {})
    workflow.nodes[str(receiver)].update(node_type="network", value=graph)
    workflow.file("boundary_pressure.prm", producer=validator, consumer=receiver)
    workflow.file("output/boundary_pressure_0.vtu", producer=receiver)
    executables["PressurePoisson"] = {
        "target": "compute", "node_id": "PressurePoisson", "binary": coral,
        "plugin": plugin, "plugin_id": "immersx",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True, help="Local directory for the profile and network")
    parser.add_argument("--workspace", required=True, help="Absolute workspace on the execution target")
    parser.add_argument("--host", help="SSH host or alias for the Slurm submission server")
    parser.add_argument("--partition", default="")
    parser.add_argument("--python", default="/usr/bin/python3")
    parser.add_argument("--blood-flow", required=True, help="Absolute MetricFlowX executable on the target")
    parser.add_argument("--parameters", type=Path, required=True, help="Prepared normal-case MetricFlowX PRM")
    parser.add_argument("--mpi-launcher", help="MPI launcher on the target")
    parser.add_argument("--ranks", type=int, help="MetricFlowX ranks, 1 for serial")
    parser.add_argument("--full-adan56", action="store_true", help="Keep the prepared ADAN56 end time and numerics")
    parser.add_argument("--pressure-smoke", nargs=3, metavar=("CORAL", "IMMERSX_PLUGIN", "GRAPH"),
                        help="Add the CORAL–ImmersX scalar-pressure transfer test to ADAN56")
    parser.add_argument("--lifex-example-directory", type=Path,
                        help="Absolute path on the target to lifex_heart.py and its parameter template")
    args = parser.parse_args()
    if args.lifex_example_directory and not args.lifex_example_directory.is_absolute():
        parser.error("--lifex-example-directory must be absolute on the target")
    if args.ranks is not None and args.ranks < 1:
        parser.error("--ranks must be positive")
    args.output = args.output.resolve()
    args.output.mkdir(parents=True, exist_ok=True)
    workflow = Workflow(args.host)
    scheduler = "slurm" if args.host else "none"
    mox = workflow.add("FilterMOX", "Filter MOX QAV", {})
    model = "ADAN56"
    ranks = args.ranks if args.ranks is not None else 1
    choices = {
        "mpi_enabled": "true" if ranks > 1 else "false",
        "mpi_processes": str(ranks),
    }
    circulation = workflow.add(model, f"MetricFlowX {model}", {
        **parameters(choices),
        "parameters": metric_parameters(args.parameters, model, smoke=not args.full_adan56),
    })
    heart = None
    if args.lifex_example_directory:
        heart = workflow.add("LifeXHeartSimulator", "life-X heart simulator (mock)", {})
    workflow.file("inputs/electromechanics.csv", producer=heart, consumer=mox)
    workflow.file("inputs/filter_mox.py", consumer=mox)
    workflow.file("inflow.csv", producer=mox, consumer=circulation)
    workflow.file("inputs/adan56.vtk", consumer=circulation)
    hosts = {"compute": host_profile(args, scheduler=scheduler)}
    executables = {
        "FilterMOX": target("FilterMOX", args.python, [
            "{input:inputs/filter_mox.py}", "{input:inputs/electromechanics.csv}",
            "{output:inflow.csv}",
        ]),
        model: target(model, args.blood_flow, parameter_file="parameters.prm"),
    }
    if args.lifex_example_directory:
        hosts["data"] = host_profile(args)
        executables["LifeXHeartSimulator"] = heart_target(args, args.lifex_example_directory)
    if args.pressure_smoke:
        add_pressure_smoke(workflow, args, circulation, executables)
    else:
        workflow.file("output/terminals.csv", producer=circulation)
    write(args.output / "backend.config.json", {
        "backend": IDENTITY, "configuration": parameters({
            "runs_directory": args.output / "records", "Hosts": hosts, "Executables": executables,
        }),
    })
    write(args.output / "network.json", {
        "version": 1, "backend": {"id": "orchestrator"},
        "workflow": {"nodes": workflow.nodes, "edges": workflow.edges},
    })


if __name__ == "__main__":
    main()
