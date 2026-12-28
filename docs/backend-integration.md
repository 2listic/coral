# Integrating a backend with the desktop

Start with `describe` to populate the editor. Add `validate`, `submit` and `status` for a backend that runs workflows. The backend owns placement, scheduling, MPI, storage and execution policy. The desktop builds its UI from the registry and advertised operations.

## Select a backend in Coral

1. Unpack a trusted backend on the machine running the desktop editor. Keep the directory after setup. Coral uses it in place.
2. Open **Settings → Frontend Settings → Select backend…** and choose the directory containing `bin/`. The picker fills in **Backend command**. Switching directories clears the previous configuration file in the draft. Set a new file if needed.
3. Choose **Save**. Coral runs the launcher with your permissions, checks its `describe` reply and populates the palette. If discovery fails, the previous saved settings remain active. **Cancel** discards the draft.
4. Open **Settings → Backend Settings** if the backend advertises `configure`. A workflow names operations. The active backend, its profile and its environment determine which programs actually run.

For a first test on Linux or macOS, use Node.js 24 and run `npm ci` at the repository root. Select `backends/mock` and look for **Model controls**. Use the [mock workflow](../backends/mock/README.md) to try a run without external solvers.

For the [Python orchestrator](../backends/python/README.md), select the extracted `coral-backend` directory. From a checkout, select `backends/python`. The launcher handles its own dependencies.

## Distribute a backend directory

Give users a directory containing **one predictable launcher**. This optional desktop convention works with any implementation. An existing command can also be entered directly as a JSON array such as `["/opt/acme/bin/solver", "--batch"]`. Coral appends the exchange arguments and starts the executable directly.

```text
acme/
  bin/
    coral-backend           executable launcher
  schemas/                  schemas used by this implementation
```

- Ship `bin/coral-backend` with execute permission on Linux and macOS, or `bin/coral-backend.exe` on Windows. The picker checks only this entry point. Use a native binary or a launcher that forwards arguments and standard streams. Resolve resources relative to the installation so it works from any working directory.
- Include the runtime, libraries and schema files your implementation needs, or document the prerequisites. The launcher owns any setup. Send setup output to stderr and keep stdin and stdout available for the exchange. Store mutable profiles, caches and run files in writable user locations.
- Supply a working default for discovery without a profile. Support `--configuration FILE exchange` if you advertise `configuration_file`. For remote execution, install the runtime on the host that runs it and provide a local launcher that forwards the exchange or dispatches work there. The picker selects a local path and transfers no files.

### Expose backend features to MCP

Coral starts one desktop MCP endpoint by default on a fresh install. An existing settings file must explicitly enable MCP. The editor and MCP use the same selected backend. A launcher that implements the workflow protocol needs no MCP server or descriptor. The backend decides which operations to publish in `describe` for the current connection and profile.

- Advertise `discover_nodes` and `inspect_discovered_nodes` to let a client request candidates and review a complete settings draft. The backend decides how and where to look for candidates.
- Advertise `configure_validation` in `features` if `configure` accepts `validate_only: true` without writing settings.
- Advertise `import_workflow_source` and the supported `source_language:<name>` features to translate source into a workflow draft on the backend.

To test the integration, check **Enable MCP** in **Frontend Settings**, connect a client to the displayed `/mcp` endpoint and call `describe_service`. Compare its operations with the active backend. See the [MCP guide](../tools/workflow-mcp/README.md#discover-and-register-nodes) for a complete example.

## Serve a local backend over HTTP

Run `tools/coral-serve/coral-serve` from the checkout or the standalone archive.
The server is a single Python 3.10+ script that uses only the standard library.
The selected backend needs its own runtime. For example, with the Node dependencies
installed, start the mock from the repository root.

```sh
tools/coral-serve/coral-serve --backend backends/mock
```

Open the printed **Open demo** link in a new tab. Confirm the local port,
select **Connect** and confirm the switch. The web editor sends `describe`
to the local server and shows the mock's node types, including **Model controls**.
The server starts a fresh exchange process per request. The backend owns run
storage, so a later process can reconnect using the run ID.

**Trust the page as you would a local client of this command.** The paired
client can use every operation the backend allows, including configuration
changes, program execution and file access. A configuration file selects
settings and does not by itself limit these permissions. For restricted
access, start a backend that enforces the desired policy.

For a second backend, use another terminal and port. The following alternatives
show how to select a directory with a configuration or supply a command with
its own arguments. Use a compiled settings document for the Python orchestrator.

```sh
tools/coral-serve/coral-serve --port 8766 --backend backends/python --configuration machine.json
tools/coral-serve/coral-serve --port 8766 --configuration machine.json -- backends/python/bin/coral-backend --service-mode fixed
```

- `--backend DIR` selects `DIR/bin/coral-backend`. Alternatively, pass a program and arguments after `--`. The server appends the optional `--configuration FILE` and then `exchange`. It never invokes a shell or takes the command from a request.
- Each process binds to `127.0.0.1` on port 8765 by default. Use `--port 0` for a free port. Stop the server with Ctrl+C to invalidate its token. Stopping the server does not cancel submitted jobs.
- The default page is `https://2listic.github.io/coral/demo/`. For a local build, pass `--demo-url http://127.0.0.1:4173/demo/`. The URL fragment carries the port and token. Keep the link and terminal output private. The server checks the exact origin, which includes the scheme, host and port and excludes the path.
- For manual pairing in Electron or MCP, `--origin ORIGIN` alone prints the endpoint and token without a page link. Supply the same origin and token to the client.
- Use `--container` only inside a container. It listens on all container interfaces on 8765. Publish only to host loopback, for example `-p 127.0.0.1:8766:8765` with `--port 8766`. The server does not terminate TLS.

The server sets `CORAL_HTTP_LOCAL=1` for exchanges when both the native
listener and the configured page origin use loopback. It sets the variable
to `0` for container listeners or remote origins. A backend can use this
information to restrict access. It never comes from the request body.

### HTTP exchange

Send one UTF-8 JSON object to `POST /exchange` with `Content-Type: application/json`,
`Origin` and `Authorization: Bearer TOKEN`. The server accepts CORS preflight
requests for this endpoint. It forwards the request bytes unchanged, including
an optional `backend_profile` envelope. HTTP 200 carries the original JSON
reply, including any v1 diagnostic. The server never retries a submission.

| HTTP status | Meaning                                                                                 |
| ----------- | --------------------------------------------------------------------------------------- |
| 400, 413    | Invalid JSON object, content type or framing, or body outside the 1 byte to 9 MiB range |
| 401, 403    | Wrong or missing token, or disallowed host, origin or path                              |
| 502         | The command failed or did not return a JSON object                                      |
| 503         | All 16 exchange slots are busy                                                          |
| 504         | The exchange exceeded 180 seconds. Check run state before retrying.                     |

## Build a backend

Start with a command that accepts `exchange`. Test the installed directory from an unrelated working directory, including a path with spaces.

```sh
printf '%s\n' '{"version":1,"operation":"describe"}' | "/opt/Acme Solver/bin/coral-backend" exchange
```

Expect a single JSON reply with `version` equal to `1`, `operation` equal to `describe` and a registry in `result` containing `__backend`. Check requests and replies against the [wire schemas](../schemas/README.md). Publish editable configuration and its schema through the registry. The editor learns capabilities from this reply and never scans the backend's schema directory.

### Implement the integration in four steps

| Step                        | What the backend must provide                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Exchange messages**    | For the desktop's subprocess transport, read one JSON request from stdin and write one final reply to stdout. Use numeric `version: 1` and echo `operation`. Return either `result` or a structured `error` with `code` and `message`. Send process logs to stderr. Start the command as `backend exchange` and send `{"version":1,"operation":"describe"}`.                                                                                                                                                                                                                                                    |
| **2. Publish the registry** | Return `__backend` with the service identity, supported `operations` and `registry_digest`. Publish `configuration_digest` as an empty string when the service omits `configure`. A configurable service publishes its editable tree and digest. Advertise `configuration_file: true` only if you accept `--configuration CONFIG_FILE`. Give each node type a stable ID within its scope and declare its ports, directions, types and connection limits. A `configuration` template enables the node editor. A delegated node exposes its child registry in `value.registry` so the desktop can open its graph. |
| **3. Validate and submit**  | Accept the canonical workflow with the digests from discovery. Resolve named endpoints against the live scoped registry and check features, types, directions, connection limits and cycles at every depth, including delegated graphs. `validate` starts no execution. `submit` retains the accepted snapshot and returns a run ID. A repeated `request_key` for the same request returns the same run ID. Reusing the key for different inputs yields a conflict.                                                                                                                                             |
| **4. Report execution**     | Let a new exchange process read `status` with the run ID. Number snapshots with a monotonic run-scoped revision. Report each node’s phase, outcome and snapshot path. Attach diagnostics to the affected node when possible. Keep terminal outcomes stable so the desktop can reopen a known run.                                                                                                                                                                                                                                                                                                               |

### One operation from discovery to execution

Suppose a child scope publishes an operation under `mesh.refine`. Give its
input a stable ID such as `mesh` and a user-facing name such as “Domain”.
An instance stores `"type": "mesh.refine"`. An edge refers to the instance
ID and port ID. A label change has no effect on existing edges.

- Publish each definition once under its registry key. Supply explicit
  maps for both directions, including empty maps. Put the result type on
  its output and declare accepted base classes in `bases`.
- A mutable reference can publish an output with `passthrough_input` set
  to `mesh`. A consumer may use that output to order two mutations.
  Requiring the incoming object does not require an outgoing connection.
- Offer configuration defaults and dynamic port families through discovery.
  The editor and MCP tools write scoped signatures for offline use. On a
  live run, resolve IDs against the current installation before launching.
- Return scalar results in `port_values` using exactly the advertised IDs.
  Keep scientific objects inside the runtime. No special port identifies
  a large object, a constructor or a primary return value.

## Work with backend profiles

### Check a draft and choose where to save it

Suppose you want to increase the initial refinement from 1 to 2 for one
workflow. Follow the [mesh discovery reply](../schemas/examples/mesh-discovery.json)
and the [Check request](../schemas/examples/configure-check.json) side by side.
These files describe a fictional service. Use your own service's settings
and digest when you repeat the steps.

1. Call `describe` for the active profile. Look for `configure` in
   `result.__backend.operations` and `configure_validation` in
   `result.__backend.features`. Offer **Check** only when both are present.
   Check again after switching profiles. For example, the Python Orchestrator
   omits `configure_validation` when you supply a `backend_profile` overlay.
2. Copy the complete `__backend.configuration` tree into the request.
   Change `Mesh → Initial refinement → value` to the string `"2"`. Keep
   `default_value` at `"1"`. Use the same reply's `configuration_digest`
   and send `configure` with `validate_only: true`.
3. A [successful check](../schemas/examples/configure-check-reply.json)
   leaves the active setting at 1. Try `"-1"` to see how a
   [field error](../schemas/examples/configure-check-problem.json) identifies
   the leaf. Its path ends at `Initial refinement`. Keep the draft open
   so the user can correct it. If the digest is stale, refresh discovery
   and review the edit against the new settings before retrying.

For this workflow alone, choose **Save to workflow**. The mesh service
advertises `workflow_configuration`. Coral activates the profile for the
workflow and embeds it in [the saved document](../schemas/examples/mesh-workflow.json)
under `backend_configuration`. Subsequent exchanges carry the settings in
`backend_profile`. The backend's own settings stay at 1.

For a service that advertises `configuration_file`, select a settings file
in **Frontend Settings**. To update that file, choose **Save to backend
settings**. Send the reviewed tree and current
digest without `validate_only`. The backend validates the draft again.
Use the discovery data returned on success. See the
[Check and Save diagram](../schemas/workflow-contract-v1.md#operations-and-configuration).

### Move a portable profile to another installation

Consider a workflow that writes `settings.json` from a template named by
`Default node settings.Parameters.LinkedParameters.template`. On the destination machine the
template lives in a different directory. For the Python Orchestrator,
mark the embedded settings document `portable: true` and configure
`LinkedParameters` in the destination profile under the same entry name.

| What the workflow needs          | Where the Orchestrator gets it                                                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Run storage and host definitions | The destination supplies `General`, `Hosts` and its configured `workflow_locations`.                                                                                            |
| A program and its environment    | For each embedded `Executables` entry, the destination entry of the same name supplies `binary`, `environment`, `environments`, `endpoint` and `script_directory` when present. |
| A parameter template             | For each embedded `Default node settings.Parameters` entry, the destination entry of the same name supplies `template`.                                                         |
| Other entry fields               | The embedded entry keeps fields such as `target` and `filename`. Its target must resolve against the destination hosts.                                                         |

The Orchestrator removes those machine-specific entry fields before copying
the destination values. If a matching entry or field is missing, the old
path cannot serve as a fallback. Check the destination configuration for
any required field. Without a machine profile, resolution fails with
`missing_machine_profile`.

To verify the handoff, set `steps` to 4 in the original template and 9 in
the destination template. The portable child should produce `settings.json`
with `steps` equal to 9, even when the parent supplies its own profile.
The [Orchestrator test](../backends/python/tests/test_orchestrator.py) exercises both
cases. With the backend dependencies installed, run it from `backends/python/tests/`.

```sh
PYTHONPATH=../src python3 -m unittest test_orchestrator.OrchestratorTest.test_linked_parameters_use_the_child_profile_for_validation_and_execution
```

See [profile resolution on open](../schemas/workflow-contract-v1.md#backend-configuration-association)
for the choices available when Coral cannot resolve a saved profile.

### Trace a result through linked groups

In the [expanded workflow](../schemas/examples/linked-profiles.json), both
groups contain a node named `generate`. To find which settings produced
`flow.vtu`, start from the [output listing](../schemas/examples/output-list.json).

1. Look up the listing key `stage-1` in `result.node_paths`. The path
   `["fine", "generate"]` selects the producer in the run snapshot.
2. Follow that path outwards to the nearest enclosing group with a profile.
   In `extensions.linked_workflow_profiles`, the entry at `["fine"]` sets
   the initial refinement to 3. The entry at `["coarse"]` sets it to 1
   for the other node.
3. Read the file using the run ID, producer path, name and the listed
   `artifact_revision` of `"v1"`. If the service reports `artifact_changed`,
   discard any partial download and refresh the listing before starting over.

The [root profile](../schemas/workflow-contract-v1.md#root-profile) still
owns the run store and run-wide limits. See the
[linked group diagram](../schemas/workflow-contract-v1.md#linked-subnetworks)
for the case where a group inherits its parent's profile.

## Publish a selection input

These two entries belong to the same registry. Dropping the solver’s Method input on the canvas creates a literal with `choices: ["CG", "GMRES"]`. The user edits the instance’s `value` from the dropdown.

```json
{
  "solve": {
    "type": "solve",
    "inputs": {
      "method": {
        "name": "Method",
        "type": "selection",
        "choices": ["CG", "GMRES"]
      }
    },
    "outputs": {}
  },
  "choose": {
    "type": "choose",
    "selection_source": true,
    "value": "CG",
    "inputs": {},
    "outputs": {
      "result": { "name": "Choice", "type": "selection", "choices": ["CG"] }
    }
  }
}
```

Check the output domain against the input domain in both `validate` and `submit`. An instance offering just `["CG"]` is compatible. One offering `["CG", "LU"]` fails even if the user selected `CG`.

In the editor, drag a selection input onto the canvas to create a selector
with the same choices. To start from the palette, add **Selection**, open
its gear, edit the choices and selected value, and save. The dropdown on
the canvas then changes the selected value within that list.

For a node with an open configuration section, add a parameter in its gear,
choose **Selection input…** beside the parameter, enter the accepted choices
and default value, then apply and save. The workflow records the domain in
the `choices` of that entry in `instance_ports.inputs`. Values such as `"4"` and `"5"`
remain strings. Every choice offered by a connected selector must be
accepted by each consumer.

## Expose node configuration

Publish a `configuration` template whenever a node has editable fields. The
same gear opens that JSON parameter tree on every node type. Declare both the owner (`target_type`) and opaque ID (`resource_id`) in
`parameter_resource`. Offer `read_parameters` and `write_parameters` when the values are
stored in a backend-owned file. Keep file parsing and serialization in the
backend.

Set `configuration_exposable` to offer configuration fields as ports. The backend interprets instance values and owns any files they produce.

For partial discovery, include each omitted type and its diagnostic in
`__backend.unavailable_targets`. The desktop keeps the available palette
entries and displays each diagnostic.

Advertise `resolve_files` to preview connected resources on an incomplete
graph. The desktop follows group connections and sends the stage type, stable
port IDs, instance declarations and each peer's opaque configuration. For nodes with
`configuration_preview: true`, return optional `inherited_configuration` fields
and a human-readable `message` for the gear. For a
delegated stage, return ready-to-insert `{token, label}` choices and the
complete list of valid tokens. The optional registry `file_references`
delimiters let the editor flag unknown references. Clients store the chosen
token verbatim. See the [request and response contract](../schemas/workflow-contract-v1.md).

## Advertise the operations you support

| Desktop feature                | What to expose                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Results and logs**           | `outputs` and `artifact` let the desktop list and open results by run and producer. Return `artifact_revision` in the listing and keep it stable across chunk reads. Provide `viewer_url` for direct access to a complete dataset on a viewer host. Return paginated `logs` with `next_cursor`. Associate each canonical log or output listing with the producer’s `node_path`.                                                                                |
| **Bash export**                | Advertise `export_run_bash` only when the client may read recorded commands. Accept a successful run's `run_id` and return the same ID and a nonempty `script`. Report a diagnostic for an unavailable recording. Export must leave run state unchanged and submit no jobs.                                                                                                                                                                                    |
| **Run controls**               | Advertise `cancel`, `pause`, `resume` and `replay` individually. Report the resulting state through `status`. Replay creates a new run from the recorded inputs and binding rules.                                                                                                                                                                                                                                                                             |
| **Editing and shared storage** | Advertise `configure` to enable the root settings editor. Apply saves against the expected configuration revision and return the updated registry. Advertise workflow collection and parameter resource operations independently. Use opaque resource IDs and enforce the expected revision on writes. Publish workflow writes atomically and return the committed revision for subsequent saves. The backend chooses the storage and transfer implementation. |
| **Partial execution**          | If supported, return `partial_execution_available` with the unavailable node paths and a consent token. The desktop offers Proceed or Abort. Start partial work only after receiving that token for the same submission.                                                                                                                                                                                                                                       |

## Verify in the desktop

- Load the registry and check that the palette, configuration editor and ports reflect its declarations.
- Save, reopen, validate and submit the same graph. Retry the submission with the same key and reconnect with the returned run ID.
- Exercise every advertised optional operation, including stale revisions and unavailable results where applicable.

### Test a packaged desktop against a standalone backend

The **Coral packages** workflow runs `linux-smoke` on Ubuntu before release
publication. It installs the Debian package with its sandbox helper, unpacks
the matching Python backend outside the checkout and runs the probe twice
under Xvfb. The first pass uses the bundled Node.js backend and the second
selects Python explicitly. Both passes require the sandbox. A startup failure fails
the job without retrying with the sandbox disabled.

To repeat the check on Linux, use the `coral-linux-x64.deb` and `coral-backend.tar.gz` artifacts
from the same **Coral packages** workflow run. The acceptance probe does not
use the Electron binary or Python service from the source checkout. It
requires an x86-64 Linux environment with the Electron runtime libraries,
Node.js 24, Python 3.10+ with venv and pip, and a working display. The commands
below use Xvfb and xauth. Allow access to the Python package index for the
first launch with the fresh dependency cache.

Run the desktop as a regular user with a working Chromium sandbox. Extracting
a Debian package as a regular user does not install its privileged sandbox
helper. If Electron reports a misconfigured SUID sandbox helper, use a
normally installed desktop on a supported host. Use its executable path
for `desktop` in place of the extracted binary below.

```sh
test_install=$(mktemp -d)
mkdir -p "$test_install/desktop" "$test_install/backend"
dpkg-deb --extract /path/to/coral-linux-x64.deb "$test_install/desktop"
tar -xzf /path/to/coral-backend.tar.gz -C "$test_install/backend"
desktop=$(find "$test_install/desktop" -type f -name Coral -print -quit)
```

With a working sandbox, run both checks from the source checkout.

```sh
xvfb-run --auto-servernum node scripts/check-packaged-local.mjs "$desktop"
xvfb-run --auto-servernum node scripts/check-packaged-local.mjs \
  "$desktop" "$test_install/backend/coral-backend"
```

For a **disposable CI container** where Chromium cannot start its sandbox,
use a non-root account and mount only the trusted artifacts and probe script
read-only. Keep the host home directory, credentials and Docker socket outside
the container. After unpacking the artifacts there, run this single command
inside the container. It disables the Electron sandbox for the two test
launches. Keep sandboxing enabled for normal desktop use.

```sh
ELECTRON_DISABLE_SANDBOX=1 xvfb-run --auto-servernum \
  node scripts/check-packaged-local.mjs \
  "$desktop" "$test_install/backend/coral-backend"
```

A successful run prints JSON with a single `run_id`, a `completed` revision
greater than `before`, and a `pages` count greater than one. The container
test covers workflow behavior. Verify sandboxed startup separately on a
supported desktop host.

Each pass starts the packaged app with a disposable user profile. It discovers, validates and submits a one-stage local workflow through
the desktop. The stage writes a start marker to its log and waits; the probe
restarts the desktop, follows the same run ID, releases the stage and verifies
a successful status update and complete bounded log reads. It prints the run
ID, observed revisions and page count. It does not modify desktop preferences
or enable a network debugging endpoint.

[Contract and behavior](../schemas/workflow-contract-v1.md) · [Wire schemas and examples](../schemas/README.md)
