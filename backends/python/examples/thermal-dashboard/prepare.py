"""Create a local Coral backend profile and two workflows in a new directory."""

import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys
import jsonschema

from samples import generate

here = Path(__file__).resolve().parent
repo = here.parents[3]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument(
    "workspace", type=Path, help="new directory for the profile, graphs and inputs"
)
root = parser.parse_args().workspace.resolve()
backend = here.parents[1] / "src/orchestrator"
root.mkdir(parents=True, exist_ok=False)
for sub in ["work", "runs", "records"]:
    (root / sub).mkdir()
generate(root / "inputs")
shutil.copy(root / "inputs/board-a.csv", root / "work/board-a.csv")


def save(name, value):
    (root / name).write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


files = ["scan.csv", "delta.csv", "profile.csv", "zones.csv", "map.png"]
# producer ID, executable, ordered input indices, output index
stages = [
    ("1", "Prepare", [0], 1),
    ("3", "Profile", [1], 2),
    ("5", "Segment", [1], 3),
    ("7", "Render", [1, 3], 4),
]
names = ["Scan", "Rise", "Profile", "Regions", "Map"]
targets = ["Prepare", "Prepare", "Profile", "Segment", "Render"]
ft = "orchestrator::LocalFile"
file_type = "orchestrator::file"
nodes, links, programs = {}, {}, {}
signatures = {
    ft: {
        "inputs": {"Produced by": {"name": "Produced by", "type": file_type}},
        "outputs": {"Read by": {"name": "Read by", "type": file_type}},
    }
}
for i, path in enumerate(files):
    key = str(2 * i)
    nodes[key] = dict(
        id=key,
        kind="registered",
        type=ft,
        name=names[i],
        configuration=dict(
            path=path if i else "",
            target=targets[i],
            location="rundir" if i else "workdir",
            input_file=i in (0, 1, 3),
            output_file=bool(i),
        ),
    )


def connect(source, out, target, into):
    links[str(len(links))] = dict(
        source=dict(node=source, port=out), target=dict(node=target, port=into)
    )


for key, name, inputs, output in stages:
    node_type = "orchestrator::" + name
    signatures[node_type] = dict(
        inputs={},
        outputs={},
        dynamic_ports={
            side + "s": dict(type=file_type, label=label + " file", binding="alias")
            for side, label in [("input", "Input"), ("output", "Output")]
        },
    )
    argv = [str(here / "process.py"), name.lower()]
    ports = []
    for i in inputs:
        port = names[i].lower()
        argv.append("{input:" + port + "}")
        ports.append(dict(id=port, port_id=port))
        connect(str(2 * i), "Read by", key, port)
    argv.append("{output:result}")
    connect(key, "result", str(2 * output), "Produced by")
    programs[name] = dict(
        kind="General executable", target="local",
        binary=sys.executable,
        node_id=name,
        instance_file_ports=True,
        argv=argv,
    )
    nodes[key] = dict(
        id=key,
        kind="registered",
        type=node_type,
        file_inputs=ports,
        file_outputs=[dict(id="result", port_id="result")],
    )

for key, name, defaults in [
    ("5", "Segment", {"threshold_K": 8, "min_area_mm2": 6}),
    ("7", "Render", {"contours": True}),
]:
    programs[name]["config"] = defaults
    programs[name]["argv"] += ["{config." + k + "}" for k in defaults]
    nodes[key]["configuration"] = {k: str(v).lower() for k, v in defaults.items()}
    nodes[key]["instance_ports"] = {
        "inputs": [
            dict(
                port_id=k.lower(),
                name=k,
                configuration_path=[k],
                type="bool" if isinstance(v, bool) else "int",
            )
            for k, v in defaults.items()
        ]
    }

save(
    "source.json",
    dict(
        General=dict(runs_directory=str(root / "records")),
        Hosts=dict(
            local=dict(
                connection="Local", root=str(root)
            )
        ),
        Executables=programs,
    ),
)
profile = subprocess.check_output(
    [sys.executable, str(backend), "compile-profile", str(root / "source.json")]
)
save("backend.config.json", json.loads(profile))


def panel(key, label, coords, *items):
    return dict(
        id=key,
        label=label,
        grid=dict(zip(["x", "y", "w", "h"], coords)),
        items=list(items),
    )


def artifact(stage, filename):
    return dict(node_path=[stage], name=filename)


panels = [
    panel(
        "settings",
        "Detection settings",
        [6, 0, 6, 4],
        dict(
            id="limit",
            kind="slider",
            label="Temperature rise (K)",
            start=3,
            end=16,
            destination=dict(node_path=["5"], configuration_path=["threshold_K"]),
        ),
        dict(
            id="area",
            kind="slider",
            label="Minimum area (mm²)",
            start=1,
            end=100,
            destination=dict(node_path=["5"], configuration_path=["min_area_mm2"]),
        ),
        dict(
            id="isolines",
            kind="toggle",
            label="Show threshold contours",
            destination=dict(node_path=["7"], configuration_path=["contours"]),
        ),
    ),
    panel(
        "control",
        "Thermal scan",
        [0, 0, 6, 4],
        dict(
            id="pick",
            kind="file_input",
            label="Measurements (CSV)",
            source=dict(node_path=["0"]),
        ),
        dict(id="start", kind="run_controls"),
        dict(id="status", kind="run_status"),
    ),
    panel(
        "column",
        "Column mean and peak (K) vs x (mm)",
        [0, 4, 6, 7],
        dict(
            id="curve",
            kind="csv_plot",
            source=artifact("3", "profile.csv"),
            x_column="x_mm",
            y_columns=["mean_K", "peak_K"],
        ),
    ),
    panel(
        "field",
        "Temperature rise",
        [6, 4, 6, 7],
        dict(id="map", kind="image", source=artifact("7", "map.png")),
    ),
    panel(
        "data",
        "Results",
        [0, 11, 12, 3],
        dict(
            id="regions",
            kind="open_artifact",
            label="Region table",
            source=artifact("5", "zones.csv"),
        ),
        dict(
            id="series",
            kind="open_artifact",
            label="Column data",
            source=artifact("3", "profile.csv"),
        ),
    ),
]
dashboard = dict(
    version=1,
    default_view="main",
    views=dict(main=dict(name="Thermal inspection", panels=panels)),
)
jsonschema.validate(
    dashboard, json.loads((repo / "schemas/dashboard-v1.schema.json").read_text())
)
workflow = dict(
    version=1,
    registry="orchestrator",
    registries={"orchestrator": signatures},
    workflow=dict(nodes=nodes, edges=links),
    extensions={"dealiix.dashboard.v1": dashboard},
)
save("dashboard.json", workflow)
save("graph.json", {k: v for k, v in workflow.items() if k != "extensions"})
nodes["0"]["configuration"]["path"] = "board-a.csv"
save("cli.json", workflow)
