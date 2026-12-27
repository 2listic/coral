# Run a Lethe cavity with Docker

Use the [Lethe Docker instructions](https://chaos-polymtl.github.io/lethe/documentation/installation/docker.html) with the [2D lid-driven cavity](https://github.com/chaos-polymtl/lethe/blob/b4d6bc2b070ed52727e8b8b0fd9bda82e874f558/examples/incompressible-flow/2d-lid-driven-cavity/cavity.prm). The top wall moves at unit speed. The other walls are stationary. Start with viscosity 0.0025 and a unit square. This gives a Reynolds number of 400. Compare the recirculation pattern as you change the viscosity.

## Prepare the template

Use Node.js 22 on the host, curl and a local Docker engine with Linux amd64 support. On Apple silicon enable amd64 emulation. From the Coral checkout run

```sh
npm ci
npm run build
examples=backends/node/examples
case_dir=$examples/lethe
w=$(mktemp -d)
node "$case_dir/prepare.mjs" "$w"
profile=$w/backend.config.json
```

The [preparation script](prepare.mjs) pins the Lethe image by digest. It runs `navier_stokes_parameter_template` in Docker once and downloads the matching upstream PRM with a checksum. Compare `work/template-2d.prm` with `work/upstream.prm`. The generated template describes one sample boundary. The cavity needs two groups of boundaries. The script keeps the upstream groups and takes the output name from the generated defaults to make `work/cavity-template.prm`. The template is an input to the graph, so moving a slider never overwrites it.

## Editor

Start `npm start -- --backend node --configuration "$profile"`. Import [network.json](network.json) from **File → Import Graph**. Follow the connection from the template to **Configure cavity**. The parameter node writes `cavity.prm`. Its two dashboard inputs are **physical properties → fluid 0 → kinematic viscosity** and **mesh → initial refinement**. Select **Dashboard** and start a run at refinement 3. Change it to 4, rerun and compare the number of cells. To use the original tutorial settings choose 6 and reset viscosity to 0.0025.

## CLI

```sh
backend=$PWD/backends/node/bin/coral-backend
"$backend" --configuration "$profile" validate "$case_dir/network.json"
"$backend" --configuration "$profile" run "$case_dir/network.json" > "$w/run.json"
id=$(node -p "require('$w/run.json').run_id")
grep -E 'kinematic viscosity|initial refinement' "$w/runs/$id/3/cavity.prm"
```

The [launcher](run.mjs) copies the generated PRM into the stage directory, mounts just that directory at `/case` and runs `lethe-fluid cavity.prm` with container networking disabled. The host Node backend tracks the run and its outputs. The container has no Docker socket mount.

## MCP

Run `node "$examples/mcp.mjs" "$w" "$case_dir/network.json"`. The [example client](../mcp.mjs) validates, submits and follows the run using the generated profile. To compare cases in a client, read the JSON as a document. In node `1` change `configuration.parameters.mesh["initial refinement"]` from `"3"` to `"4"`. Pass the new document to `validate_workflow`, then `submit_workflow` with a fresh request key. Use `inspect_workflow_run` with its run ID.

## Check the result

Open `runs/<run-id>/3/out.pvd` in Visualizer and select the final frame. Color by **velocity** magnitude and inspect **pressure**. Keep the PVTU and VTU pieces beside the collection. Expect 64 quadrilaterals at refinement 3 and 256 at refinement 4. Set `VISUALIZER_URL` before preparing the profile for a viewer serving the workspace's `runs` directory.
