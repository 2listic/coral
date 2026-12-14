# Mesh, field and ParaView scene

| Producer                      | Output                                               | Consumer            | Input                                   |
| ----------------------------- | ---------------------------------------------------- | ------------------- | --------------------------------------- |
| CORAL with the deal.II plugin | `mesh.vtk`, an unstructured grid                     | Populate field      | Grid geometry and connectivity          |
| Populate field                | `field.vtk`, the same grid with point field `sample` | Save ParaView scene | Dataset and `sample` point array        |
| Save ParaView scene           | `scene.pvsm`, a ParaView state                       | ParaView            | State and the corresponding `field.vtk` |

The CORAL submodule's `test_files/graph-no-name.json` uses
`GridOut::write_vtk<2>` and supplies its filename through a string literal
connected to `std::ofstream`. The workflow binds that literal to the delegated stage's named File output
`mesh`. The two executable profiles declare their own named File inputs and
outputs. Each downstream stage consumes the file from the same run.

## Generate and run

Activate the orchestrator Python environment. The field step needs a Python
interpreter with the VTK modules. The scene and its verification need
ParaView's `pvpython`.

```sh
example=tools/orchestrator/examples/mesh_scene
workspace=$(mktemp -d)
python "$example/prepare.py" --output "$workspace" \
  --coral /path/to/coral --plugin /path/to/libcoral_backend_dealii.so \
  --mesh-graph coral/test_files/graph-no-name.json \
  --python /path/to/python-with-vtk --pvpython /path/to/pvpython
tools/orchestrator/orchestrator --configuration "$workspace/backend.config.json" \
  validate "$workspace/network.json"
tools/orchestrator/orchestrator --configuration "$workspace/backend.config.json" \
  run "$workspace/network.json" > "$workspace/run.json"
```

The preparation script writes a canonical v1 document in `network.json`.
The run result reports the paths of `mesh.vtk`, `field.vtk` and `scene.pvsm`.
Copy the three files to a new directory and move the original run directory
out of the way. Run `pvpython "$example/verify_scene.py" /path/to/new-directory`
to check the geometry, cell connectivity, point values and restored coloring.
ParaView uses the new directory to resolve the scene's dataset.

For the desktop example, point the visualizer at `$workspace/runs` and set
its URL in Frontend Settings. Open `network.json` through the Python service
and run it or reconnect using the CLI run ID. In **View latest outputs**,
open `field.vtk` as a dataset or restore `scene.pvsm` as a scene. This uses
the visualizer's single-dataset PVSM importer.

## Virtual Human acceptance case

The reduced [circulation example](../circulation/README.md) runs MOX,
ADAN56 and a nested CORAL–ImmersX scalar pressure test. It checks the
transfer from the ADAN56 terminal trace through a parameter file to the
ImmersX field.

The full integration run also exercises the other Virtual Human application
branches available in the selected dealii-X deployment.
See the [integration tracker](https://github.com/dealii-X/dealii-X/issues/35).
