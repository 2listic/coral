# Thermal dashboard example

From a Coral checkout with the dashboard and the Python orchestrator, follow
the [manual chapter](https://2listic.github.io/coral/manual/backend/thermal-dashboard/).
The example creates two deterministic scans and an incomplete scan. It uses
ordinary Python executables and can run locally without a C++ plugin.

```sh
lab=$(mktemp -d)
python3 -m venv "$lab/venv"
. "$lab/venv/bin/activate"
python -m pip install -r backends/python/requirements.txt \
  -r backends/python/examples/thermal-dashboard/requirements.txt
python backends/python/examples/thermal-dashboard/prepare.py "$lab/thermal"
profile="$lab/thermal/backend.config.json"
python backends/python/src/orchestrator --configuration "$profile" validate "$lab/thermal/cli.json"
python backends/python/src/orchestrator --configuration "$profile" run "$lab/thermal/cli.json"
```

For the desktop use the same Python executable and profile. Import
`dashboard.json` for the working layout or `graph.json` to design the panels.
Choose a CSV from the generated `inputs/` directory. From a built checkout you
can start a separate desktop profile using the environment variables below.

```sh
export CORAL_CONFIGURATION="$profile"
export CORAL_BACKEND_COMMAND="$(python -c 'import json, os, sys; print(json.dumps([sys.executable, os.path.abspath("backends/python/src/orchestrator")]))')"
export ELECTRON_USERDATA="$lab/desktop"
npm start
```

Use a new workspace each time you regenerate the example. Keep the source
checkout and environment at their original paths while the profile uses them.
To replay the desktop test after building the app, run the following command
with the same virtual environment active.

```sh
CORAL_THERMAL_TEST=1 npx playwright test e2e/dashboard-file-input.spec.ts --grep 'thermal inspection'
```

## Compare a Bash replay

Keep the environment active and use the same workspace. Copy the
`run_id` from the successful `run` above. Substitute it below and read
the exported commands before executing them.

```sh
run_id='run-...'  # Replace with the ID from the run result
python backends/python/src/orchestrator --configuration "$profile" \
  export-run-bash "$run_id" > "$lab/replay.sh"
bash -n "$lab/replay.sh"
cat "$lab/replay.sh"
```

For this local example, check that the commands use the original Python
environment and scan. Then run the script.

```sh
bash "$lab/replay.sh"
```

Copy the printed replay directory ID and compare the results.

```sh
replay_id='replay-...'  # Replace with the printed ID
runs="$lab/thermal/runs"
for file in 1/delta.csv 3/profile.csv 5/zones.csv 7/map.png; do
  cmp "$runs/$run_id/$file" "$runs/$replay_id/$file" || break
done
```

Expect no output from `cmp` with the same environment and unchanged scan.
For other workflows, review the [Bash replay limits](../../README.md#export-a-bash-replay).
