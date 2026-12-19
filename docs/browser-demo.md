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

## Run the Python backend in Docker

Once `ghcr.io/2listic/coral-backend:latest` is published, start it with:

```sh
docker run --rm -p 127.0.0.1:8765:8765 ghcr.io/2listic/coral-backend
```

Open the **Open demo** link printed by the container, expand the left node
panel, and select **Connect to Python** above the palette. The browser removes
the token from the address bar and keeps it for the current page. Chrome may
ask for local network access. Use **Run → Validate graph** and **Run → Run new
job**. The bundled profile generates a parameter file and runs `wc -l` inside
the container.

`docker run ghcr.io/2listic/coral-backend` starts the same backend. The browser
needs the `-p 127.0.0.1:8765:8765` mapping to reach it from the host.

To build the image from this checkout and use it with the local demo:

```sh
docker build -f docker/backend.Dockerfile -t ghcr.io/2listic/coral-backend .
docker run --rm -p 127.0.0.1:8765:8765 ghcr.io/2listic/coral-backend \
  --demo-url http://127.0.0.1:4173/demo/
```

The bridge accepts requests from the origin of the demo URL. The built-in
default is `https://2listic.github.io`.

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

Expand the left node panel, paste the printed session token, and select
**Connect to Python**.
The app loads the Python example and clears the previous run list. Validate
and submit it through **Run**. The backend writes the
run records under `/tmp/coral-browser-demo/runs`.
The bridge accepts profiles with fixed executable selection and without
workflow-defined argument lists.

For the Pages version at [`/coral/demo/`](https://2listic.github.io/coral/demo/),
start the bridge with `--origin https://2listic.github.io`. Chrome may ask for
local network access when you select **Connect to Python**.
