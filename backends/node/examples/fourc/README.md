# Drive a 4C solid from YAML with Docker

Start from the [4C VTU tutorial](https://4c-multiphysics.github.io/4C/documentation/tutorials/tutorial_vtu.html). The VTU file supplies the geometry and fiber directions. The YAML describes materials, loads, supports, solver and output. You will adjust one signed pressure while leaving all the other load components intact.

## Prepare a local image and case

Use Node.js 22, curl and a local Docker engine. Use a Linux 4C image with `4C` as its entry point. The tested solver revision is `85375f44a6016ed39516ba1d3c9f501e6ae02888`. To build a local image from the [pinned recipe](https://github.com/dealii-X/dealii-X/tree/bb78cbc2b9e29b53f54ed4b9cc80de308a2ef5de/containers/4c), run the following in a dealii-X checkout containing that recipe. Building the solver takes substantially longer than running the example.

```sh
docker build -t local/fourc:85375f4 containers/4c
```

From the Coral checkout run

```sh
npm ci
npm run build
examples=backends/node/examples
case_dir=$examples/fourc
w=$(mktemp -d)
node "$case_dir/prepare.mjs" "$w" local/fourc:85375f4
profile=$w/backend.config.json
```

The [preparation script](prepare.mjs) downloads the matching tutorial YAML and mesh, checks both digests and extracts the first component of the surface load into `work/load.yaml`. It reads `DESIGN SURF NEUMANN CONDITIONS[0].VAL[0]`. The original signed value is −40. Keeping this scalar separate lets Coral expose it directly while 4C continues to read the full sequence.

## Editor

Start `npm start -- --backend node --configuration "$profile"`. Select **File → Import Graph** and [network.json](network.json). Follow **Set pressure** to `pressure.yaml`. **Solve structure** also takes the original YAML and `tutorial_vtu.vtu`. Run from **Dashboard** at −40. Move **Surface pressure** to −39 and start a second run. Inspect `solid.4C.yaml` in both stage directories. Return to −40 to reproduce the five original time steps and reference checks.

## CLI

```sh
backend=$PWD/backends/node/bin/coral-backend
"$backend" --configuration "$profile" validate "$case_dir/network.json"
"$backend" --configuration "$profile" run "$case_dir/network.json" > "$w/run.json"
id=$(node -p "require('$w/run.json').run_id")
cat "$w/runs/$id/1/pressure.yaml"
grep -A 12 'DESIGN SURF NEUMANN CONDITIONS' "$w/runs/$id/3/solid.4C.yaml"
```

The [launcher](run.mjs) parses the YAML, substitutes only the signed pressure and stages the mesh with its original basename. If the pressure changes, it removes the upstream `RESULT DESCRIPTION` checks tied to −40 from that run's copy. The altered case demonstrates sensitivity and does not verify the original reference values. Docker mounts only the solver stage directory at `/case` and runs `4C solid.4C.yaml result` with networking disabled. Node stays on the host.

## MCP

Run `node "$examples/mcp.mjs" "$w" "$case_dir/network.json"`. The [client](../mcp.mjs) sends the same document over stdio. For a second case, set node `1`'s `configuration.parameters.pressure` to `"-39"` in a copy. Use `validate_workflow`, `submit_workflow` with a new request key and `inspect_workflow_run`. Check stage 3's declared output and compare the two effective YAML files.

## Inspect deformation

Open `runs/<run-id>/3/result-structure.pvd` in Visualizer. Keep the sibling `result-vtk-files` directory in place. Select **displacement** and compare the same time step in both runs. The collection contains five frames at times 10 through 50. To launch the viewer from the dashboard, set `VISUALIZER_URL` before preparing the profile and serve the workspace's `runs` directory.

For a quantitative comparison, inspect the magnitude of the displacement at time 50. With the pinned solver and the 369-cell tutorial mesh, the largest nodal magnitude was about 0.08545 at −40 and 0.07867 at −39. These values illustrate the parameter change. Use the original 4C checks at −40 for verification.

## Compare the original and deformed solid

[Download the final 4C frame](../../../../public/manual/examples/visualizer/fourc-solid.vtu) to try this exercise without Docker or a solver installation. This standalone VTU contains 369 cells and 2,952 points from the run at pressure −40 and time 50. You can also use the last frame of your own collection. [Watch the Warp by Vector recording](https://2listic.github.io/coral/platform/tutorials/?scope=all#warp-by-vector).

1. Open `fourc-solid.vtu` in Coral Visualizer. From the default view, drag from the center slightly up and to the left until you can see the inner arc and both end faces. Leave the camera there for the comparison.
2. In **Display**, set **Color by** to **displacement (Point)**. Inspect the magnitude scale. The points are still in their original positions.

<!-- figure: fourc-displacement | The original 4C solid at time 50. Color shows the displacement magnitude. -->

3. Select the reader, choose **Filter → Warp by Vector** and open **Properties → Default**. The frame has one three-component point vector, `displacement`. The filter moves each point from `x` to `x + s × displacement`.
4. Set **Scale Factor** to 0 and click **Apply** to recover the original outline. Repeat with 1 for the physical shape, then 10 to make the radial motion visible. The color scale still measures the original field.

<!-- figure: fourc-warp | Warp by Vector at scale 10. Compare the outer radius with the original mesh from the same camera. -->

5. With **Warp by Vector** selected, use **Save Result** to write `warped.vtu`. This file has exaggerated coordinates. Return the factor to 1 and apply it before interpreting physical dimensions. Always start a new comparison from the original frame.

For the supplied frame, [check the export](check-warp.py) with Python and VTK. Run `python "$case_dir/check-warp.py" fourc-solid.vtu warped.vtu` with the paths to the two files. The check compares every exported point with the original coordinates plus ten times its displacement.
