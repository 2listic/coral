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

Serve the frontend locally as above. Open the **Open demo** link printed by the
container. It opens **Settings → Backend Settings** with **Local Python**
selected and the session token filled in. Select **Connect**, then use
**Run → Validate graph** and **Run → Run new job**. The bundled profile
generates a parameter file and runs `wc -l` inside the container.

`docker run ghcr.io/2listic/coral-backend` starts the same backend. The browser
needs the `-p 127.0.0.1:8765:8765` mapping to reach it from the host.

To build the image from this checkout and use it with the local demo:

```sh
docker build -f docker/backend.Dockerfile -t ghcr.io/2listic/coral-backend .
docker run --rm -p 127.0.0.1:8765:8765 ghcr.io/2listic/coral-backend \
  --demo-url http://127.0.0.1:4173/demo/
```

The bridge accepts requests from the origin of the demo URL. The image defaults
to `http://127.0.0.1:4173/demo/`. The browser removes the token from the URL
fragment at startup and keeps credentials in memory for the current page.

## Connect to a remote Python backend

Open **Settings → Backend Settings**, select **Remote Python**, and enter the
full HTTPS exchange URL and its session token. The browser sends the token in
the Authorization header and rejects redirects. **Local Python** is available
when the web editor runs on a loopback origin. Electron continues to use its
desktop backend profile settings.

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
and submit it through **Run**. The backend writes the
run records under `/tmp/coral-browser-demo/runs`.
The bridge accepts profiles with fixed executable selection and without
workflow-defined argument lists.
