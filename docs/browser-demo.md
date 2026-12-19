# Coral browser demo

Build the Svelte app into the `demo/` directory of the Pages artifact. Run this
after the documentation build if assembling the whole site.

```sh
npm ci
npx vite build --outDir site/dist/demo
python3 -m http.server 4173 --bind 127.0.0.1 --directory site/dist
```

Open [the local demo](http://127.0.0.1:4173/demo/). The example loads with
the browser mock. Open **Run → Validate graph**, then **Run → Run new job**.
The run table updates automatically. Use **Refresh state of submitted jobs**
to retry after a status error.

## Browser examples

Use **Examples** to load a different graph. **Starter task** is the smallest
mock workflow. **Sample analysis (simulated)** branches a sample stream, compares
its raw and filtered means, and counts the filtered samples. Open the **Filter
and summarize** subnetwork to edit its nodes, or change **Threshold** in the
outer graph. The mock checks connections and reports synthetic per-node run
states in dependency order.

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

**Validate graph** checks port types, required inputs, and cycles across the
subnetwork boundaries. Loading the parameter file, checking numerical settings,
and solving require the native plugin. The fixture is distributed under the
[ImmersX license](../public/third-party/ImmersX-LICENSE.md).

## Run the Python backend in Docker

Once `ghcr.io/2listic/coral-backend:latest` is published, start it with:

```sh
docker run --rm -p 127.0.0.1:8765:8765 ghcr.io/2listic/coral-backend
```

Open the **Open demo** link printed by the container. It opens the
[Pages demo](https://2listic.github.io/coral/demo/) and asks you to connect to
the Python backend on your computer. Select **Connect** and allow loopback
access if the browser asks. Then use
**Run → Validate graph** and **Run → Run new job**. The bundled profile
generates a parameter file and runs `wc -l` inside the container.

The link carries the session token in its fragment. The demo removes it on
startup and sends it only to `http://127.0.0.1:8765/exchange` after you select
**Connect**. A denied permission or an unavailable connector leaves the mock
active. Check the Docker port mapping and the browser's site permissions and
try again. If the connector rejects the token, reopen the link from the current
container. See [Chrome's Local Network Access guide](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access).

Without the link, open **Settings → Backend Settings → Connect local backend**
on Pages, paste the token printed by Docker or the native bridge, and select
**Connect**. The regular backend dropdown on Pages still offers mock and
remote Python.

`docker run ghcr.io/2listic/coral-backend` starts the same backend. The browser
needs the `-p 127.0.0.1:8765:8765` mapping to reach it from the host.

To build the image from this checkout and use it with the local demo:

```sh
docker build -f docker/backend.Dockerfile -t ghcr.io/2listic/coral-backend .
docker run --rm -p 127.0.0.1:8765:8765 ghcr.io/2listic/coral-backend \
  --demo-url http://127.0.0.1:4173/demo/
```

The bridge accepts requests from the origin of the demo URL. With the local
override, the link opens **Backend Settings** with **Local Python** selected.

If the default port is occupied, publish the container on another loopback port
and pass that same port to the bridge. The container still listens on 8765.

```sh
docker run --rm -p 127.0.0.1:18765:8765 ghcr.io/2listic/coral-backend \
  --demo-url https://2listic.github.io/coral/demo/ --published-port 18765
```

The link fills in the port as well as the token. For manual pairing, enter
the port in **Backend Settings**. Changing the port clears the token field.
For a native bridge, `--published-port` also changes the listening port.

## Connect to a remote Python backend

Open **Settings → Backend Settings**, select **Remote Python**, and enter the
full HTTPS exchange URL and its session token. The browser sends the token in
the Authorization header and rejects redirects. The regular Pages selector
offers mock and remote Python. The **Local Python** option is available in the
selector when the web editor runs on a loopback origin. Electron continues to
use its desktop backend profile settings.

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
.venv.local/bin/python -m pip install -r backend/requirements.txt
.venv.local/bin/python backend/orchestrator compile-profile \
  backend/examples/browser-demo.profile.json > browser-demo.backend.local
.venv.local/bin/python backend/demo_http.py --origin http://127.0.0.1:4173 \
  --configuration browser-demo.backend.local
```

Open **Settings → Backend Settings**, select **Local Python**, paste the
printed session token, and select **Connect**.
The app loads the Python example and clears the previous run list. Validate
and submit it through **Run**. The backend writes the run records under
`/tmp/coral-browser-demo/runs`.

## Executables and frontend preferences

After connecting to a backend that advertises configuration editing, use
**Settings → Backend Settings → Configure executables**. This opens Coral's
backend configuration editor. With the bundled Docker profile, edit
**Executables → CountLines → argv → 0**. Its choices are `-l` for lines, `-w`
for words, and `-c` for bytes. The bridge validates the other fields against
its trusted profile before applying any changes.

Select **Save to workflow** to attach the configuration to the network and
download the JSON. Reimport it with the same compatible Python backend to
restore the settings and registry. **Export with backend configuration**
produces the portable version, which uses the backend machine profile for
host resources and executable paths. The endpoint and token are session data
and are omitted from both downloads.

For the native bridge, add `--edit-demo-executable` with the bundled profile
to enable the same editor. To edit a full profile, a trusted local web page
can use a native bridge started with `--edit-local-profile`. The bridge
continues to reject workflow-selected scripts and unrestricted instance
argument lists. A remote HTTPS backend can offer its own authenticated
configuration and workflow-profile capabilities.

**Settings → Frontend Settings** saves browser preferences for theme, preview
refresh, notification durations, activity animation, and the optional VTK
visualizer URL on the current origin.

## Reopen run results

Connect to the backend with the same run storage and reopen the workflow.
Use **Run → Reconnect to run** with the run ID, then **Run → View latest
outputs**. The orchestrator validates the workflow for reconnecting and checks
the producer, filename, and revision when reading artifacts. Run storage can
persist across bridge restarts.

The browser can preview text and download files up to 32 MiB. For VTK/PVD
results, open the viewer link advertised by the backend, or set a visualizer
URL when the backend lists a path under the viewer's shared data directory.
With `coral-visualizer:v0.3.0`, the link can open the viewer while leaving its
default dataset selected. Check the pipeline for the requested filename.

## Dashboard playback and authoring

Open **Dashboard** or **Configure dashboard** to edit and play a workflow dashboard.
The dashboard editor has its own Undo and Redo history. Returning to the workflow
keeps valid dashboard edits in the current document. Download the graph to keep
those edits across browser sessions.

Chrome can preview text, images and MP4 artifacts when the connected backend
provides them. To reuse a dashboard from a nested workflow in the browser, import
a workflow with the child embedded. Use Coral Desktop to link external workflows
or to choose and stage local input files. In the browser, Python validates the
configured input when you run.
