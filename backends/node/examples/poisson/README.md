# From a deal.II mesh to a Poisson solution with ImmersX

First let Coral run a complete experiment. Then change the mathematical problem yourself. You will mark one side of a square or a cube, attach a scalar field to its vertices and solve with that field. The mesh file carries the geometry, the boundary labels and the load. The solver graph supplies the equation and the boundary condition.

<!-- diagram: Two C++ stages exchange a VTK mesh through a parameter file -->

```mermaid
flowchart LR
  A["deal.II · generate and refine"] --> B["mesh.vtk"]
  B --> C["Parameters · set domain"]
  C --> D["poisson.prm"]
  D --> E["ImmersX · solve"]
  E --> F["PVD + VTU"]
```

## Prepare one profile per dimension

Use the Coral checkout with Node.js 22, a built [Coral C++ runtime](https://github.com/2listic/coral-cpp) and compatible deal.II and [ImmersX plugins](https://github.com/luca-heltai/immersx/tree/ab5f37be/coral/examples). Use a runtime with named ports and v1 `exchange` support. Build both plugins against the same SDK. ImmersX needs VTK support. Use the 2D plugin first. The paths below are local examples. The [profile builder](prepare.mjs) records your paths outside the saved networks.

```sh
npm ci
npm run build
examples=backends/node/examples
lab=$examples/poisson
backend=$PWD/backends/node/bin/coral-backend
w=$(mktemp -d)
node "$lab/prepare.mjs" "$w" /path/to/coral-cpp /path/to/libcoral_backend_dealii.so /path/to/libcoral_backend_immersx_2.so
profile=$w/backend.config.json
```

## Run the reference square

**Editor.** Start `npm start -- --backend node --configuration "$profile"`. Choose **File → Import Graph** and [network.json](network.json). Open **Generate mesh**. The first two strings select `hyper_cube` and `0: 1: false`. The unsigned integer feeds two global refinements. `GridOut::write_vtk<2>` writes to `{output:mesh}`. At the root, follow the file to **Set domain**. Its grid generator reads `{input:mesh}`. Initial refinement is zero to preserve the incoming mesh. In **Solve Poisson**, `{input:settings}` supplies that PRM. Return to the root and run. Open the PVD in the latest outputs.

**CLI.** Run each command from the checkout. The profile points at the same workspace as the editor.

```sh
"$backend" --configuration "$profile" validate "$lab/network.json"
"$backend" --configuration "$profile" run "$lab/network.json" > "$w/run.json"
id=$(node -p "require('$w/run.json').run_id")
python "$lab/check.py" "$w/runs/$id/4/output/poisson_2d_0.vtu"
```

**MCP.** Run `node "$examples/mcp.mjs" "$w" "$lab/network.json"`. The [stdio client](../mcp.mjs) starts the Coral server with this Node profile, calls `validate_workflow`, then `submit_workflow` and polls `inspect_workflow_run`. In an interactive client, inspect the two child scopes with `describe_node` before submission. Compare stage 0's mesh with the grid path in stage 2's generated PRM. Keep the PVD and VTU together.

The [check](check.py) requires Python with VTK. Expect 16 quadrilaterals, 25 distinct vertices and a maximum near 0.07767857 for unit forcing with zero Dirichlet data on the whole boundary.

## Lab 1 · Edit a square in Visualizer

[Watch the 2D edit](https://2listic.github.io/coral/platform/tutorials/?scope=all#mesh-2d). The recording starts with the VTK file produced by the generation graph and ends with the VTU file consumed by the solve graph.

Split the workflow at the file handoff so you can edit the mesh before solving. Use the same entry point for both halves.

| Interface | Generate                                                        | Resume after saving the edited VTU                                                                                                                 |
| --------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editor    | Import [mesh-2d.json](mesh-2d.json), run and open `mesh.vtk`.   | Import [solve-2d.json](solve-2d.json). Check the first File node points to `source.vtu` in the work directory. Run and open `output/solution.pvd`. |
| CLI       | `"$backend" --configuration "$profile" run "$lab/mesh-2d.json"` | `"$backend" --configuration "$profile" run "$lab/solve-2d.json"`                                                                                   |
| MCP       | `node "$examples/mcp.mjs" "$w" "$lab/mesh-2d.json"`             | `node "$examples/mcp.mjs" "$w" "$lab/solve-2d.json"`                                                                                               |

Copy the mesh into the workspace so that Visualizer saves both new files exactly where the solver expects them. Replace the run ID below with the one from the generation step. From the repository root, use the [Visualizer environment](https://github.com/2listic/coral-visualizer/tree/ffa3d74a) with ParaView support.

```sh
mesh_id='<mesh-run-id>'
cp "$w/runs/$mesh_id/0/mesh.vtk" "$w/work/mesh.vtk"
python coral-visualizer/app.py --server --backend paraview --host 127.0.0.1 \
  --data-directory "$w/work" --file "$w/work/mesh.vtk"
```

1. Open the local URL printed by Visualizer. Check that the square has four cells on each side and the x axis points to the right.
2. Enter **Edit Mode**. Under **Select field → Create new...**, create `BoundaryID` as a **Cell data array** with default 0. Choose **Surface** under **Geometry mode**. Select the four boundary edges at x = 0. A narrow box that stops short of the corners avoids picking adjacent edges. Check the selection count.
3. Enter `7` under **Value / Calculator** and choose **Assign to Selected**. Choose **Save and Add to Pipeline** and save `tagged.vtu`. This creates explicit boundary elements. The ID is a label. Its physical meaning comes from the solver.
4. Select `tagged.vtu`, add **Filter → Calculator** and open **Properties → Default**. Choose **Point Data**, name the result `rhs` and use `1 + coordsX`. Apply the filter. Color by `rhs`. The scalar must increase from 1 to 2 along x.
5. Select the Calculator output and use **Save Result** to write `source.vtu`. Place it in `$w/work`. A saved state alone contains no replacement mesh. Resume with the solver graph in the table.

In **Set domain**, inspect **Primitive domain → VTK support**. `Read fields = true` imports point values and `Boundary id field = BoundaryID` tells ImmersX which cell array identifies boundaries. Inside **Solve Poisson**, follow `static_scalar_field` with name `rhs` to `static_term` and `add_static_term`. The `dirichlet` node receives zero and boundary ID 7. The other sides have homogeneous natural conditions.

## Lab 2 · Repeat on a cube

[Watch the 3D edit](https://2listic.github.io/coral/platform/tutorials/?scope=all#mesh-3d). Stop the previous Visualizer before reusing its port.

Prepare a **new** workspace with the 3D ImmersX plugin. Reset `w` and `profile` as above. Use [mesh-3d.json](mesh-3d.json) and [solve-3d.json](solve-3d.json) in the editor or replace `2d` with `3d` in the CLI and MCP commands. The mesh uses hexahedra and the space is `FE_Q<3>(1)`.

Copy the new generation result and launch Visualizer as in Lab 1. Choose **Rotate** and drag horizontally to the right until the face at x = 0 is visible on the left. Check the orientation axes. Switch back to **Pick**, reselect **Surface** and enable **Grow selection** at 15 degrees. Click inside the face. Check that 16 quadrilaterals are selected. Assign 7 and repeat the same save and Calculator steps. After coloring by `rhs`, the face you tagged must have the minimum value 1 everywhere. If you see a gradient across that face you selected the wrong plane, even if the count was correct. Expect 125 mesh points and 64 volume cells. A face label belongs to the quadrilaterals, never to the volume cells.

## Inspect the handoff

Before submitting the solve graph, inspect the saved file with Python and VTK. This catches an incorrect selection even when another face has exactly 16 elements.

```sh
python "$lab/check.py" --source "$w/work/source.vtu"
```

| Quantity     | Where it lives                                         | How the solver uses it                                                                                               |
| ------------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `BoundaryID` | Cell data on the four left edges or sixteen left faces | The Dirichlet node selects 7 and prescribes the value 0. Changing the ID alone does not change the prescribed value. |
| `rhs`        | Point data at the 25 or 125 vertices                   | The scalar field node reads the name exactly. The static term adds the field to the residual.                        |
| `u`          | Point data in the solution VTU                         | Color by this field and compare a line along x in the square and the cube.                                           |

Reopen `source.vtu` in a fresh viewer if the Calculator properties look different after **Apply**. Check **Color by** for `rhs (Point)`. Make sure you saved the Calculator result rather than the unfiltered mesh.

## Verify the field and the sign

The primitive graph adds the static term to the residual. With this sign convention the equation is Δu = 1 + x. The solution depends only on x. It has u(0) = 0 and zero derivative at x = 1. Its nodal values follow `x²/2 + x³/6 − 3x/2`. At x = 1 expect −5/6 in both dimensions. This differs from the reference problem in both the forcing convention and the constrained boundary.

```sh
python "$lab/check.py" --source "$w/work/source.vtu" "$w/runs/<solve-run-id>/4/output/solution_0.vtu"
```

Use the solve run ID reported by the editor, CLI or MCP. The check reads back the tagged cells, point field and solution. If the boundary is wrong, inspect the cell selection. If `rhs` is missing, check the Calculator association and the active pipeline item you saved.

## Change one input at a time

Keep `BoundaryID` fixed, change the Calculator expression to `2 * (1 + coordsX)`, apply it and save the new result. Keep a copy of the original file for comparison. Run only the solve workflow again. By linearity, the value at x = 1 should double to −5/3. Restore the original field before using the check above.

To move the constraint instead, start from the original mesh and mark only the opposite side at x = 1 with ID 7. Keep the same solver graph. Inspect where the solution now vanishes. To change the label itself, change both the tag in Visualizer and the ID consumed by the Dirichlet node. A label with no matching boundary leaves this problem without its essential constraint.
