# Mesh, field and ParaView scene

Use the Node.js orchestrator to create a unit disk, add a scalar field and open
the result in Coral Visualizer. The dashboard controls the number of global
refinements inside the delegated coral-cpp graph.

| Stage                   | Operation                                                                 | File output |
| ----------------------- | ------------------------------------------------------------------------- | ----------- |
| Create mesh (coral-cpp) | The deal.II plugin generates and refines a disk with `hyper_ball`.        | `mesh.vtk`  |
| Populate field (Python) | A Python script reads that mesh and adds `sample = x + 2y` at each point. | `field.vtu` |

The first file node passes the mesh from the current run to Python. The
second exposes the populated grid as a result. The Python stage runs
[populate_field.py](populate_field.py) with the interpreter you specify.

## Generate the workflow

From the repository root, activate the [orchestrator environment](../../README.md#run-from-a-checkout).
Initialize the coral-cpp submodule and use a coral-cpp installation with
the deal.II plugin and v1 `exchange` support. The generator writes a
CLI backend entry with the plugin path in `environment.CORAL_PLUGIN`.
Set the paths below to your local installations. The
field interpreter needs the VTK Python modules.

```sh
example=backends/python/examples/mesh_scene
workspace=$(mktemp -d)
vtk_python=/path/to/python-with-vtk
coral=/path/to/coral-cpp/bin/coral-cpp
plugin=/path/to/libcoral_backend_dealii.so
python "$example/prepare.py" --output "$workspace" --disk \
  --coral "$coral" --plugin "$plugin" \
  --mesh-graph coral-cpp/test_files/graph-no-name.json \
  --python "$vtk_python" --viewer-url http://127.0.0.1:8123
echo "$workspace/network.json"
```

The generated `network.json` embeds the local backend profile. The CLI
can also read the same profile from `backend.config.json`. Both files
contain absolute paths. Regenerate them in a fresh directory when moving
to another machine. Omit `--disk` to keep the fixture's square mesh.

## Run from the dashboard

Start Coral Visualizer with its own Python environment and the same runs
directory as the orchestrator. Keep this process running.

```sh
mkdir -p "$workspace/runs"
/path/to/visualizer-python coral-visualizer/app.py --server \
  --host 127.0.0.1 --port 8123 --data-directory "$workspace/runs"
```

1. In Coral Desktop, select `builtin:node` in Frontend
   Settings and import the generated `network.json` with its embedded profile.
2. Open **Dashboard**, choose **N refinements** and select **Start run**.
3. Once the run succeeds, select **Open field in Visualizer**. Choose
   **sample** in **Color by** to see the point field.

The slider edits the `value` of the `unsigned int` node inside **Create mesh**.
The fixture feeds the filename to `std::ofstream` for `GridOut::write_vtk<2>`.
The generator binds that filename to the delegated stage's `mesh` output.

## Verify from the command line

In the shell used to generate the workflow, run the following commands
to check the point coordinates, cell types, connectivity and scalar values.
This check only needs VTK and runs independently of the visualizer.

```sh
backends/node/bin/coral-backend --configuration "$workspace/backend.config.json" \
  validate "$workspace/network.json"
backends/node/bin/coral-backend --configuration "$workspace/backend.config.json" \
  run "$workspace/network.json" > "$workspace/run.json"
run_id=$(python -c 'import json, sys; print(json.load(sys.stdin)["run_id"])' < "$workspace/run.json")
"$vtk_python" "$example/verify_scene.py" --vtu "$workspace/runs/$run_id"
```

## Save a ParaView scene

To add a third stage, repeat the generation command in a fresh workspace
with `--pvpython /path/to/pvpython`. Python writes `field.vtk` and ParaView
saves `scene.pvsm` with coloring by `sample`. Run the workflow and open
either file in **View latest outputs**.

For the relocation check, copy `mesh.vtk`, `field.vtk` and `scene.pvsm`
from the run into one new directory. Run
`pvpython "$example/verify_scene.py" /path/to/new-directory` to check the
mesh, field, restored coloring and path of the dataset loaded by the scene.

## Virtual Human acceptance case

The reduced [circulation example](../circulation/README.md) runs MOX,
ADAN56 and a nested CORAL–ImmersX scalar pressure test. It checks the
transfer from the ADAN56 terminal trace through a parameter file to the
ImmersX field.

The full integration run also exercises the other Virtual Human application
branches available in the selected dealii-X deployment.
See the [integration tracker](https://github.com/dealii-X/dealii-X/issues/35).
