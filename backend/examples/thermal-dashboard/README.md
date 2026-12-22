# Thermal dashboard example

From a Coral checkout with the dashboard and the Python orchestrator, follow
the [manual chapter](https://2listic.github.io/coral/manual/backend/thermal-dashboard/).
The example creates two deterministic scans and an incomplete scan. It uses
ordinary Python executables and can run locally without a C++ plugin.

```sh
lab=$(mktemp -d)
python3 -m venv "$lab/venv"
. "$lab/venv/bin/activate"
python -m pip install -r backend/requirements.txt \
  -r backend/examples/thermal-dashboard/requirements.txt
python backend/examples/thermal-dashboard/prepare.py "$lab/thermal"
profile="$lab/thermal/backend.config.json"
python backend/orchestrator --configuration "$profile" validate "$lab/thermal/cli.json"
python backend/orchestrator --configuration "$profile" run "$lab/thermal/cli.json"
```

For the desktop use the same Python executable and profile. Import
`dashboard.json` for the working layout or `graph.json` to design the panels.
Choose a CSV from the generated `inputs/` directory. From a built checkout you
can start a separate desktop profile using the environment variables below.

```sh
export DEALIIX_CONFIGURATION="$profile"
export DEALIIX_BACKEND_COMMAND="$(python -c 'import json, os, sys; print(json.dumps([sys.executable, os.path.abspath("backend/orchestrator")]))')"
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
