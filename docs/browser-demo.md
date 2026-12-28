# Coral browser demo

For a local simulation, open the link from the [Docker backend](#run-the-python-backend-in-docker).
GitHub Pages serves the editor and its static assets. After pairing, the
browser sends workflow requests directly to the selected loopback port and
reads status and results from that same port. No local frontend server or
Electron installation is required. The selected backend may itself use
other machines for computation. An external viewer or a remote backend
uses its own configured address.

To serve any local v1 command, see [Serve a local backend over HTTP](backend-integration.md#serve-a-local-backend-over-http).
The client gets all capabilities of that command. The Docker demo starts
`coral-serve` with the Python orchestrator in `--service-mode demo`.

Use a self-contained workflow whose node types are available on the selected
backend. Embed linked workflows on the desktop before importing them.
By default the Python demo requires fixed solver commands in its machine
profile. For trusted workflows that declare their own executables, use the
[Docker quickstart for directory permissions](../backends/python/README.md#run-workflow-programs-under-directory-permissions).
For a backend running with the execution account's normal permissions,
replace `--permissions FILE` with `--service-mode workflow`. Only pair a trusted
page and activate trusted workflows. In this mode a program has the same
access to files and services as the account running it.

### Inspect and activate a workflow

**Import Graph** opens a saved workflow with an embedded profile offline.
**Inspect offline** also works for a saved v1 graph without a profile.
The editor checks the document and uses its saved port signatures.
Opening a file from a backend collection requires a read request. No
program discovery follows until you select **Activate workflow**.
Review the profile before confirming. Even discovery can execute registration
commands. While inspecting, **Save** downloads a local copy. To update the
original backend file, activate the workflow first.

### Add a program to the workflow

1. On either workflow bridge, open **Settings → Workflow programs**.
2. Under **Programs**, select **+ → Program** and add a section named
   `Echo`. Choose **General executable**, set `target` to `local` and
   **Executable** (`binary`) to `/bin/echo` for the Docker example.
   The section name supplies the default node ID.
3. Choose **Apply to workflow** to discover the program and update the palette.
   Save or download the workflow to keep it. The machine configuration stays
   unchanged.

A workflow refers to node names just as a shell script can refer to commands
by name. A different backend configuration may resolve a name to a different
program. Portable profiles use the destination's paths and stay portable.
The workflow program editor is for self-contained program definitions.

With either workflow bridge, **File → Open backend workflow** lists workflows
from readable backend directories. **Save to backend** offers writable
directories. After opening or saving there, **Save** updates the same file
and checks its revision. **Download Graph** always makes a browser copy.
In these modes the files retain the embedded program definitions,
including program paths and environment values. Keep secrets out of the
workflow. **Download Graph without backend configuration** omits the profile.
Backend Settings stays hidden and the page cannot grant itself access.

## Build the editor for development

Build the Svelte app into the `demo/` directory of the Pages artifact. Run this
after the documentation build if assembling the whole site.

```sh
npm ci
npx vite build --outDir site/dist/demo
python3 -m http.server 4173 --bind 127.0.0.1 --directory site/dist
```

Open the [local demo](http://127.0.0.1:4173/demo/), then select **Dashboard**.
Move the **Threshold** slider (0 to 1) and select **Start run** to compare the raw mean,
filtered mean, and sample count. **Dashboard editor** lists the exposed input
and outputs in its palette. To run from the graph editor, use **Validate
graph**, then **Run**. The run table updates automatically. When no samples meet the threshold, the
count is zero and the filtered mean has no value.

Run `npx playwright install chromium` and install `backends/python/requirements.txt`
before running `npm run test:web` against the built site. This checks the
mock with browser storage disabled and connects to an isolated local Python
bridge. The mock keeps its runs in memory. Real submissions require browser
storage to retain the retry key if the connection drops. The key and any
partial-run consent are scoped to the endpoint and the submitted workflow.
After an interrupted submission, reconnect to the same endpoint and retry
the unchanged workflow. Each running job retries temporary status failures
independently, with delays increasing to 30 seconds. If the connector rejects
your credentials, reconnect with its current token.

## Browser examples

Select **Examples → Generate samples** to start with a single node. Drag
**Sample mean** (`double`) and **Sample count** (`int`) to empty space on the
graph canvas to create connected **Double** and **Integer** nodes. In
**Dashboard editor**, add their exposed outputs to the **Sample statistics**
panel. Select **Start run** in the dashboard to see the mean (0.5) and count
(5). Deleting an output node from the graph hides its readout from the
dashboard.

The default **Sample analysis (simulated)** example branches a
fixed sample stream, compares its raw and filtered means, and counts the samples
at or above the threshold. Open the **Filter
and summarize** subnetwork to edit its nodes, or change **Threshold** in the
outer graph. The mock checks connections and reports synthetic per-node run
states in dependency order.

After **Start run**, the two lower panels show the temperature map and CSV
profile from the [thermal dashboard example](../backends/python/examples/thermal-dashboard/).
Select **Preview file** to inspect either output. These prepared Board A files
use an 8 K threshold, a 6 mm² minimum area and visible contours. Changing the
sample threshold updates the statistics above and leaves this reference scan
unchanged.

**ImmersX Coupled Poisson (validation only)** uses the [coupled Poisson example
distributed with ImmersX](https://github.com/luca-heltai/immersx/blob/df42fa98b3afff8b1eb7f903c2ebdea3c3323003/coral/examples/coupled_poisson_2d.json).
The definitions were exported by `coral -p libcoral_backend_immersx_2.so register`
from `ghcr.io/luca-heltai/immersx@sha256:0eccf835b7560a014d43b5798fd3efb47e63381340e621c187b665b4ff1bf3b1`,
whose revision matches the example. The browser fixture adapts the
native port indices to Coral v1 named endpoints and resolves compiler-specific
type spellings against the exported registry. Its 61 nodes and 81 connections
are arranged in seven subnetworks with named boundary ports:

- **Parameter initialization** supplies both problems, the multiplier space,
  the linear adapter, and VTK output.
- **Bulk Poisson (2D)** and **Embedded Poisson (1D in 2D)** each assemble their
  problem and expose its finite-element space.
- **Multiplier space and field** builds the space and scalar field for continuity.
- **Coupling and continuity constraint** registers the two problems and attaches
  the constraint to the shared linear adapter.
- **Coupled solve and residual check** solves the shared state and checks the residual.
- **VTK output** connects the bulk, embedded, and multiplier fields to their writers.

**Validate** checks port types, required inputs, and cycles across the
subnetwork boundaries. Loading the parameter file, checking numerical settings,
and solving require the native plugin. The fixture is distributed under the
[ImmersX license](../public/third-party/ImmersX-LICENSE.md).

## Run the Python backend in Docker

Use the bundled example to generate a parameter file and count its lines.
For your own executables, [download compose.yaml](https://github.com/2listic/coral/raw/main/public/manual/examples/compose.yaml)
and follow the [three-directory quickstart](../site/src/content/docs/manual/backend/profiles.md#run-the-python-backend-with-docker-compose).

```sh
docker run --rm -p 127.0.0.1:8765:8765 ghcr.io/2listic/coral-backend:latest
```

The **Backend container** workflow publishes Linux amd64 and arm64 under
`latest` on each push to `main` and under `vX.Y.Z` for stable release tags on
that branch. A VTK visualizer needs a separate service.

For a pull request, download the matching `coral-backend-pr<number>-<arch>`
artifact from the reviewed workflow run. Unzip it, run `docker load -i coral-backend.tar`
and use the printed image name in the command above. It points to the live
preview, which changes with each push. Connect only to a preview you trust.

Open the **Open demo** link printed by the container. It opens the selected
preview or the [production demo](https://2listic.github.io/coral/demo/).
Select **Connect**, confirm **Switch backend** and allow loopback access if
the browser asks. Select **Dashboard → Start run** or use
**Validate** and **Run**. The bundled profile
generates a parameter file and runs `wc -l` inside the container.

Use current Chrome for pairing (Chrome 142+ can prompt for local network
access). The automated tests use Chromium. Other browsers may block
loopback requests without prompting. In that case the demo reports that
Local HTTP backend is unreachable and keeps the mock active.

Open the link in a new tab. Pairing reads the fragment only at startup.
The link carries the session token in its fragment. The demo removes it on
startup and sends it only to `http://127.0.0.1:8765/exchange` after you select
**Connect**. A denied permission or an unavailable connector leaves the mock
active. Check the Docker port mapping and the browser's site permissions and
try again. If the connector rejects the token, reopen the link from the current
container. See [Chrome's Local Network Access guide](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access).

Without the link, open **Settings → Frontend Settings → Connect local backend**
on Pages, paste the token printed by Docker or the native bridge, and select
**Connect**. The regular backend dropdown on Pages still offers mock and
remote HTTPS.

`docker run ghcr.io/2listic/coral-backend` starts the same backend. The browser
needs the `-p 127.0.0.1:8765:8765` mapping to reach it from the host.

To build the image from this checkout and use it with the local demo:

```sh
docker build -f docker/backend.Dockerfile -t ghcr.io/2listic/coral-backend .
docker run --rm -p 127.0.0.1:8765:8765 ghcr.io/2listic/coral-backend \
  --demo-url http://127.0.0.1:4173/demo/
```

The bridge accepts requests from the origin of the demo URL. With the local
override, the link opens **Frontend Settings** with **Local HTTP backend** selected.

If the default port is occupied, publish the container on another loopback port
and pass that same port to the bridge. The container still listens on 8765.

```sh
docker run --rm -p 127.0.0.1:18765:8765 ghcr.io/2listic/coral-backend \
  --demo-url https://2listic.github.io/coral/demo/ --port 18765
```

The link fills in the port as well as the token. For manual pairing, enter
the port in **Frontend Settings**. Changing the port clears the token field.
For a native bridge, `--port` also changes the listening port.

## Connect to a remote backend

Open **Settings → Frontend Settings**, select **Remote HTTPS backend**, and enter the
full HTTPS exchange URL and its session token. The browser sends the token in
the Authorization header and rejects redirects. The regular Pages selector
offers mock and remote HTTPS. The **Local HTTP backend** option is available in the
selector when the web editor runs on a loopback origin.

In Electron, **Settings → Frontend Settings → Backend** offers four choices.
**Local command** uses the saved command and configuration file. **Browser
mock** opens the simulated sample graph. **Local HTTP backend** connects over HTTP
to the specified loopback port. **Remote HTTPS backend** requires HTTPS. For either
network option, set **Bridge origin** to the origin accepted by the bridge
and enter its session token. Electron starts with the local command on the
next launch. HTTP credentials stay in memory.

The bridge can stay on loopback behind an HTTPS reverse proxy. Start it with the
exact editor origin, for example `--origin https://2listic.github.io` for the
Pages demo, and use a profile intended for the demo. Configure your existing
proxy to pass through the editor's Origin and session Authorization headers,
and set the upstream Host expected by the loopback bridge. An nginx location
inside an existing TLS virtual host can use:

```nginx
location = /exchange {
    proxy_pass http://127.0.0.1:8765;
    proxy_set_header Host 127.0.0.1:8765;
}
```

## Run the Python backend directly

Start the bridge in a second terminal from the repository root.
The example profile uses the Python parameter generator and `/usr/bin/wc -l`.

```sh
python3 -m venv .venv.local
.venv.local/bin/python -m pip install -r backends/python/requirements.txt
.venv.local/bin/python backends/python/src/orchestrator compile-profile \
  backends/python/examples/browser-demo.profile.json > browser-demo.backend.local
tools/coral-serve/coral-serve --origin http://127.0.0.1:4173 \
  --configuration browser-demo.backend.local \
  -- .venv.local/bin/python backends/python/src/orchestrator --service-mode fixed
```

Open **Settings → Frontend Settings**, select **Local HTTP backend**, paste the
printed session token, and select **Connect**. Confirm **Switch backend**
if prompted. Switching closes the current graph and clears its run list.
The app loads the Python example. Validate
and submit it through **Run**. The backend writes the run records under
`/tmp/coral-browser-demo/runs`.

## Use the same backend from MCP

In Electron, desktop MCP and the in-process Pi assistant use the active
editor session. With **Browser mock** selected, both report `browser-demo`
for the sample graphs through `describe_service`. The [desktop integration
test](../e2e/workflow-assistant.spec.ts) switches from a local command and
checks both replies. The browser-only demo has no embedded assistant.

Start the standalone MCP over stdio with the URL printed by the connector.
Set `CORAL_BACKEND_TOKEN` in the MCP client's environment to the connector's
session token. The origin must match the one configured on the connector.

```sh
npm run build:mcp
node dist-electron/tools/workflow-mcp/server.mjs \
  --backend-url http://127.0.0.1:8765/exchange \
  --backend-origin http://127.0.0.1:4173
```

Call `describe_service` to see which operations are available on this
connection. The demo supports validation, submission, status and published
results. It exposes configuration editing when the connector enables it.
Desktop canvas, native file selection and assistant proposal review belong to
the desktop session. [Coral MCP guide](../tools/workflow-mcp/README.md)

| Connection                                                  | Available scope                                                                                                        | Integration check                                                                                                         |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Standalone MCP over stdio with a local backend command      | Saved workflow editing, execution and configuration through the supported backend operations                           | [Standalone mock demo](../tools/workflow-mcp/demo.mjs) and [configuration test](../e2e/mcp-backend-configuration.spec.ts) |
| Standalone MCP over stdio with the browser's HTTP connector | Saved workflow editing and the execution operations published by the backend                                           | [Browser connector test](../e2e/mcp-browser-backend.spec.ts)                                                              |
| Desktop MCP over Streamable HTTP                            | Live canvas, linked workflows, dashboard inputs, native file chooser and operations advertised by the selected backend | [Managed MCP test](../e2e/mcp-settings.spec.ts) and [dashboard run test](../e2e/dashboard-file-input.spec.ts)             |
| Embedded AI Assistant                                       | Reads, previews, approved workflow proposals and backend configuration proposals                                       | [Pi assistant test](../e2e/workflow-assistant.spec.ts)                                                                    |

With the demo connector, run logs and scheduling controls are available only
if the selected endpoint advertises them. The desktop MCP endpoint follows the selected
backend. The Python orchestrator running with `--service-mode workflow` or `--permissions FILE`
accepts embedded profiles and keeps machine configuration, node discovery
and source import unavailable. The orchestrator exposes these operations
in `--service-mode editable` to a trusted local page on a native server.

## Executables and frontend preferences

**Settings → Backend Settings** appears only when the active backend advertises
`configure`. It opens the backend configuration editor directly. The mock
offers synthetic runs and has no backend settings. With the bundled Docker profile, edit
**Programs → CountLines → Command arguments → 0**. Its choices are `-l` for lines, `-w`
for words, and `-c` for bytes. The orchestrator validates the other fields against
its trusted profile before applying any changes.

Select **Save to workflow** to attach the configuration to the network and
save the JSON. When a save picker is available, cancellation or a failed
write leaves the previous profile and runs active. With a browser-managed
download, Coral can only confirm that the download was requested. Reimport it and select **Activate workflow** with a compatible Python backend to restore the settings and registry. With an editable bridge, **Download Graph** includes a portable profile when supported. It uses
the backend machine profile for host resources and executable paths.
Choose **Download Graph without backend configuration** to omit the profile. The endpoint and token are session data
and are omitted from both downloads.

In the [native command](#run-the-python-backend-directly), replace
`--service-mode fixed` with `--service-mode demo` to enable the same editor
with the bundled profile. To edit a full profile, use `--service-mode editable`
with a trusted local page. The orchestrator checks the server scope on each
exchange and rejects editable mode in a container or with a remote page.
It continues to reject workflow-selected scripts and unrestricted instance
argument lists in this mode. A remote HTTPS backend can offer its own authenticated
configuration and workflow-profile capabilities.

**Settings → Frontend Settings** saves browser preferences for theme, preview
refresh, notification durations, activity animation, and the optional VTK
visualizer URL on the current origin.

## Reopen run results

Connect to the backend with the same run storage and reopen the workflow.
Use **Latest run → Reconnect to run** with the run ID, then **Latest run → View latest
outputs**. The orchestrator validates the workflow for reconnecting and checks
the producer, filename, and revision when reading artifacts. Run storage can
persist across bridge restarts.

Text previews show the first 128 KiB. When the browser supports the File
System Access save picker, **Download** streams each chunk to the chosen
file. Cancelling the picker stops the download. Other browsers buffer the
download in memory and limit it to 32 MiB. Image and video previews have
the same memory limit. For VTK/PVD
results, open the viewer link advertised by the backend, or set a visualizer
URL when the backend lists a path under the viewer's shared data directory.
With `coral-visualizer:v0.3.0`, the link can open the viewer while leaving its
default dataset selected. Check the pipeline for the requested filename.
