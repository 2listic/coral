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
