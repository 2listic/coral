---
title: Serve a local backend with coral-serve
description: Connect the web editor, Coral Desktop or an MCP client to a local workflow command over HTTP.
---

Use `coral-serve` when you have a Coral v1 backend on your computer and want
to open the editor in a browser. GitHub Pages supplies the editor. Your browser
sends the workflow directly to the local server and retrieves results there.
The backend decides where the calculation runs.

**Choose a backend and a page you trust.** The paired page can use every
operation the selected command allows. That may include changing settings,
reading files or launching programs. Keep the printed link and token private.
To limit access, choose a backend policy before you connect.

## Try the connection with the Node mock

From a Coral checkout on Linux or macOS, use Python 3.10 or later for the
server. The server uses only the standard library. The mock needs Node.js
and the project dependencies. With Node.js 24, run `npm ci` once at the
repository root, then start the server there.

```sh
tools/coral-serve/coral-serve --backend backends/mock
```

1. Leave the terminal open. Check that the endpoint is
   `http://127.0.0.1:8765/exchange` and the allowed origin is
   `https://2listic.github.io`.
2. Save any work in the editor. Open the **Open demo** link in a new tab.
   The page reads the port and token from the URL fragment and removes it
   from the address bar.
3. Check the port, choose **Connect**, then **Switch backend** if prompted.
   Allow local network access in the browser if asked.
4. Look for **Model controls** in the Nodes panel. An empty canvas is expected.
   The editor has requested the registry with `describe`. Connecting alone
   does not submit a run.

The **Browser mock** runs inside the tab. In this exercise the mock runs as
a separate Node command on your computer. To try a real calculation next,
[run CountLines with the Python orchestrator](/manual/backend/profiles/#serve-a-fixed-program-with-coral-serve).

## Select another backend

Start one server per backend. To keep the first one running, use a second
terminal and a different port. Each server prints its own pairing link.
Replace the paths below with an installed backend directory and a settings
file it accepts.

```sh
tools/coral-serve/coral-serve --port 8766 \
  --backend /opt/solver --configuration /work/machine.json
```

The server starts `/opt/solver/bin/coral-backend --configuration /work/machine.json exchange`
for each request. Omit `--configuration` to use the backend's defaults. If
your backend needs its own arguments, supply the command after `--` instead.

```sh
tools/coral-serve/coral-serve --port 0 -- /opt/solver/bin/solver --batch
```

Here `--port 0` asks the operating system for a free port. Leave off the final
`exchange` argument. The server adds it, writes one JSON request to stdin
and returns the command's stdout unchanged. The backend keeps run records
between exchanges. See [Integrate a workflow service](/manual/extend/backend-contract/)
for the command contract.

## Connect another client

- **Local web build.** Add `--demo-url http://127.0.0.1:4173/demo/`
  before `--` if you serve the editor at that address. The server accepts
  the page's origin, including its port. The path identifies the page to open.
- **Coral Desktop.** In **Settings → Frontend Settings**, choose **Local HTTP
  backend**. Copy the port, **Bridge origin** and **Session token** from the
  terminal. For the default web editor the origin is `https://2listic.github.io`.
  Choose **Connect** and confirm the switch.
- **Standalone MCP.** Give the [MCP server](/manual/extend/mcp-and-assistant/#standalone-with-the-protocol-mock)
  the printed endpoint as `--backend-url`, the allowed origin as
  `--backend-origin` and the token through `CORAL_BACKEND_TOKEN`.

For manual pairing, use `--origin` with an exact origin and no path in place
of `--demo-url`. The server prints the endpoint and token without a page link.
For Docker, follow the [Compose instructions](/manual/backend/profiles/#run-the-python-backend-with-docker-compose).
Use `--container` only inside a container. Publish its port 8765 on host
loopback and pass the published port to `--port`.

## Stop or reconnect

Keep the workflow and run ID. Press **Ctrl+C** in the server terminal to
invalidate the token. Submitted jobs can continue. To [reconnect to a run](/manual/platform/runs/#recover-or-compare),
restart the server with the same backend and run storage, then use the new link.

| Symptom                    | What to check                                                                                                           |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| The browser cannot connect | Check the terminal, the loopback port and the browser's local network permission.                                       |
| HTTP 401                   | Open the link printed by the current server instance. Each restart generates a new token.                               |
| HTTP 403                   | Use the printed numeric host and `/exchange` path. Match the allowed origin exactly, including the scheme and any port. |
| HTTP 502                   | Check the command's stderr. Run `describe` directly and check that stdout contains one JSON reply.                      |
| HTTP 504                   | The exchange exceeded 180 seconds. Check whether the backend accepted the run before submitting again.                  |

A successful HTTP exchange can still carry a v1 error. Read the backend
diagnostic in the editor. The [HTTP exchange reference](/platform/reference/backend-integration/#http-exchange)
lists request limits and status codes.
