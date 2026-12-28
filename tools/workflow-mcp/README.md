# Coral workflow MCP

The workflow MCP exposes Coral’s editor and execution operations through the same workflow format.

## Design

Coral MCP uses the same canonical workflow document and [codec](../../protocol/workflow.mjs) as the graphical editor. It discovers node descriptions, ports and parameters through `describe` and uses only the [execution-service v1 contract](../../schemas/workflow-contract-v1.md) to work with the selected service.

The arrows show who initiates each request. The desktop and standalone paths are alternative ways to use the same server implementation.

<!-- diagram: How desktop and standalone MCP clients reach the editor and backend -->

```mermaid
flowchart LR
  Client[MCP client] -->|Desktop HTTP /mcp| MCP[Coral MCP]
  Client -->|Standalone stdio| MCP
  Assistant[Pi assistant] -->|In process, restricted tools| MCP
  MCP -->|Desktop session or explicit socket| FE[Editor and active workflow]
  FE -->|v1 exchange| BE[Selected backend]
  MCP -->|Standalone process or HTTP exchange| BE
  BE -->|Backend configuration| Nodes[Hosts, functions and plugins]
```

The editor can use the backend with the listener disabled. A standalone client can work directly with the backend while the editor is closed. Live canvas, dashboard and save actions need the editor session. The backend implements v1 and has no MCP startup step.

Read `coral://actions/v1` for current availability and prerequisite sources on the connected Coral endpoint. Refresh it after switching backends or editor views. Use `tools/list` for argument schemas and call the named tool. If the entry lists `operations`, select one of those values.

| Task                                                 | Tools                                                                                                                           |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Discover capabilities, nodes and parameter resources | `describe_service`, `search_nodes`, `describe_node`, `read_node_parameters`                                                     |
| Find candidates and prepare a draft                  | `discover_nodes`, `inspect_discovered_nodes`                                                                                    |
| Review and apply a profile                           | `describe_backend_configuration`, `preview_backend_configuration`, `check_backend_configuration`, `apply_backend_configuration` |
| Build and position the graph                         | `add_workflow_node`, `move_workflow_node`, `connect_workflow_ports`, `disconnect_workflow_ports`                                |
| Manage nested graphs                                 | `add_workflow_group`, `set_group_ports`, and the editing tools' optional `path` of ancestor node IDs                            |
| Preflight and run                                    | `validate_workflow`, `submit_workflow`, `inspect_workflow_run`, `control_workflow_run`                                          |
| Apply a live edit                                    | `get_active_workflow`, `apply_active_workflow`                                                                                  |
| Find and open a saved workflow                       | `search_saved_workflows`, `open_saved_workflow`                                                                                 |

The client holds the workflow JSON between calls and can save the returned document directly. Adding a delegated stage starts with an empty child graph. Populate it using the child registry and a workflow `path` that identifies the stage instance. Validation and submission pass both digests from discovery. Supply a stable `request_key` to submit and reuse it when retrying the same request. Run controls depend on the operations advertised by the selected service.

## Connect a standalone client

Use Node.js 22.18 or newer. Build the MCP server at the repository root and supply the command that launches any v1 service. This example uses the JavaScript mock. Run `npm ci` at the repository root. The standalone server, desktop bundle and mock share the root manifest and lockfile. The package under `tools/workflow-mcp` only provides the commands below.

```sh
npm ci
npm run build:mcp
codex mcp add coral-workflow -- "$(command -v node)" \
  "$PWD/dist-electron/tools/workflow-mcp/server.mjs" \
  --backend "$(command -v node)" \
  --backend-arg "$PWD/backends/mock/src/backend.cjs"
```

For a configurable service, pass `--configuration` with its profile path. Repeat `--backend-arg` for fixed launcher arguments and use `--backend-arg=--flag` when a value begins with a dash. Other local MCP clients can start the same command over stdio. [Codex MCP configuration](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)

For an HTTP execution service, use `--backend-url URL` and supply the token through `CORAL_BACKEND_TOKEN`. Use `--backend-origin ORIGIN` for the local browser demo when its connector requires the configured origin. MCP negotiates operations from the same v1 endpoint used by the browser.

Both protocol failures and tool failures set the MCP `isError` flag. The structured response retains the backend diagnostic, including the partial-execution offer when present.

## Import workflow source

Read `describe_service` for `import_workflow_source` in `operations` and language IDs such as `source_language:python` in `features`. Send the original text to that tool. MCP forwards the request with the current configuration digest. Only the backend translates source, chooses how to resolve functions and programs, and decides which diagnostics to return. A remote backend receives the source text. Select a backend you trust before sending it code.

For example, with the [Python math profile](../../backends/python/README.md#run-a-coral-python-workflow), call `import_workflow_source` with these arguments.

```json
{
  "language": "python",
  "source": "import math\na = math.sqrt(36)\nb = multiply(a, 7)\nprint_number(b)",
  "options": { "target": "orchestrator::PythonMath" }
}
```

The draft contains a delegated stage with five nodes. Two integer literals feed the registered square root and multiplication functions, and the product feeds `print_number`. Inspect the returned `document` and pass it to `validate_workflow`. Only a separate submission runs the graph. The expected output is `Print: 42.0`.

Each backend defines its languages and translation limits. The mock translates `value 42` with `language: "mock"`. A backend could accept a C++ function through the same operation. The bundled translators do not implement C++ parsing. If the operation is unavailable, the client reports that and leaves the graph untouched.

## Using a compiled coral-cpp plugin

Configure a [V1 compatible backend](../../backends/python/README.md#delegated-workflows)
with `transport` set to `CLI`, the execution environment as `target` and
the coral-cpp executable as `binary`. Set `environment.CORAL_PLUGIN`
to the library path on that machine. Build the module and executable with
the same SDK. The orchestrator discovers named ports through `exchange`.
The MCP server uses its existing tools for every registered operation.

1. Call `describe_node` for the stage type and use its `child_scope` in
   `search_nodes` and `describe_node`. Use the registry key as the type ID.
   Search by name, description, operation, category (`palette_section`),
   `overload_group` or `variant_name`. A family can yield several concrete
   IDs. Inspect each candidate with `describe_node` and match its port IDs,
   types and directions before creating a node. Family and variant labels
   are for discovery only.
   Each overload has its own key. The server includes the port signatures
   automatically when saving the edited workflow.
2. Insert the stage with `add_workflow_node`. To edit its child graph,
   pass the stage instance ID in `path`. Use the keys in `inputs` and
   `outputs` for connections. Their `name` fields are display labels.
3. Read the actual output ID (default `result`), its type and any
   declared bases. A mutable argument requires an incoming value and may
   forward that object through an unused output. Abstract and output-only
   types are hidden from search and rejected as executable nodes.
4. A connected primitive input named `value` takes precedence over its
   local fallback. An ordinary computed output can feed a function input.
   A configuration input requires a literal, a configuration output or a
   designated runtime value.
5. Call `validate_workflow` before `submit_workflow`. Keep the request
   key for retries and poll `inspect_workflow_run` with the returned ID.

The companion coral-cpp example in [mcp.cjs](../../backends/conformance/coral-cpp/mcp.cjs) builds a
workflow through stdio and checks that a connected value of 7 overrides
a fallback of 11. The graph scales the input by 3. Two branches then
multiply the result by 2 and verify that each produces 42.

## Bash on the Python orchestrator

The orchestrator uses Bash as its default source language. Use `language: "bash"` explicitly for portability. The backend accepts registered file pipelines or proposes settings for local and SSH commands. Bash export remains a separate operation for successful runs.

### Export commands from a successful run

Check `tools/list` for `export_run_bash` and
`describe_service` for the matching operation. Pass the original run ID as
the only argument. Replace this example with an ID from the same profile.

```json
{ "run_id": "run-0123456789abcdef0123456789abcdef" }
```

Check the returned `structuredContent.run_id` and save
`structuredContent.script` as plain text in a private file. The script can
contain host paths, explicit environment assignments and generated solver
inputs. Review it before sharing or running it. Export starts no jobs.

Only successful recorded runs can be exported. A draft graph has no
recording. To repeat a job with fresh scalar results and backend checks,
use the tool `control_workflow_run` with `operation` set to
`replay` when available.

### Draft a graph and a profile from SSH commands

For commands that have no registered node yet, call `import_workflow_source` with these arguments.

```json
{
  "language": "bash",
  "options": { "mode": "propose" },
  "source": "count=\"$1\"\nssh hostname \"cd /work && /path/to/executable --option arg1 arg2 --option $count\"",
  "arguments": ["3"]
}
```

The result contains a workflow `document` and two proposed profile additions in `edits`. The host `hostname` supplies the working directory `/work`. The node `executable` keeps both `--option` flags in its command template. Its settings `arg2`, `arg3` and `arg5` hold `arg1`, `arg2` and `3`. The draft leaves the profile and canvas untouched.

- Use one command per line and absolute program paths. Write `ssh [user@]host 'cd /work && /path/to/program args'` without SSH options. Supply an absolute `options.remote_home` for relative or omitted remote directories and `options.local_workdir` for local commands.
- The importer links successive commands through `Completed` and `After`. A failure stops the sequence. Review file dependencies, transfers and published outputs separately. The importer treats arguments as text. It never evaluates shell expressions or reads environment variables.
- The backend normally starts each stage in its run directory. The proposed profile uses `/usr/bin/env -C` to start the program in the requested work directory. Check support for `-C` and write access to `.coral-runs` there. Review paths and arguments before running. Programs can modify existing files.
- The backend chooses unused names for up to 100 additions and checks the combined configuration without saving it. Review the proposed names and paths. If the profile changed, import again with the current profile. Discovery of an active profile can contact hosts and run plugin registration. Pass the returned `edits` and `configuration_digest` to `preview_backend_configuration`, along with any `configuration_revision` from the original desktop configuration read. Apply the reviewed configuration with `apply_backend_configuration` only when ready. Validate the document against that profile before submission.

### Translate registered local file pipelines

The default import mode, `registered`, matches commands against an existing profile. It returns the required `inputs`, generated `outputs` (including intermediate files), registry and configuration digests and usage notes.

Try [the standalone example](bash-demo.mjs) on macOS or Linux with Node.js 22.18 or newer, Bash, `/usr/bin/sort` and `/bin/cp`. From the repository root, after `npm ci`, run the following commands.

```sh
python3 -m venv .ai/bash-venv
.ai/bash-venv/bin/python -m pip install -r backends/python/requirements.txt
npm run build:mcp
node tools/workflow-mcp/bash-demo.mjs "$PWD/.ai/bash-venv/bin/python"
```

The example creates a temporary profile with two commands. It starts with this handwritten script.

```bash
#!/usr/bin/env bash
set -euo pipefail
sort -o 'sorted list.txt' "Ada's notes.txt"
cp 'sorted list.txt' result.txt
```

1. Call `import_workflow_source` with `language` set to `bash` and the script text in `source`. The importer matches the commands to registered argument lists. The output of Sort becomes the file that Copy reads. Pass the returned `document` to `validate_workflow` before running it.
2. Submit the workflow. Once it succeeds, call `export_run_bash` with its `run_id`. The backend returns that ID and a `script` containing the recorded commands and resolved settings. Review it before sharing or running it.
3. The example runs the script and compares both output files with Coral’s results. Open `workflow.json` with the printed directory’s `backend.config.json` to inspect the graph in Coral.

The [replay script](../../backends/python/README.md#export-a-bash-replay) can include SSH transfers, Slurm jobs and embedded files. The importer accepts a smaller subset of Bash.

#### Limits for registered file pipelines

The importer translates file dependencies and command arguments for a flat graph of local executables with up to 256 nodes including files. It uses the active profile to resolve names. Review the selected profile before connecting. Discovery can invoke plugin registration. The importer parses the supplied text without running its commands. Only run workflows and scripts whose programs and arguments you trust.

- Use one command per line, with a registered executable path or an unambiguous command name. Import accepts up to 262,144 characters of Bash. Quote file names with spaces. Start variable names with a lowercase letter and double-quote references. For a script using `scan="$1"` and `"$scan"`, pass `arguments: ["board-a.csv"]` alongside `script`. Import resolves these values for one invocation.
- Declare files and settings as whole arguments in the [backend profile](../../backends/python/README.md#executable-inputs-outputs-and-arguments). Use a single local host and file names without directories or leading dashes. Each command must produce at least one file. Each output must have one producer. Select input files in the working directory and write outputs to the run directory. Express every dependency through a file. Independent stages can run concurrently in Coral. Bash replay runs them sequentially.
- Shell pipes, redirections, command substitution, loops and conditionals are outside this subset.

## Connect to a live desktop session

Open **Settings → Frontend Settings**. **Enable MCP** defaults to on only when no settings file exists. If an existing file omits that field, the listener stays off until you explicitly enable it and save. The desktop starts one Streamable HTTP endpoint at `http://127.0.0.1:38123/mcp`. Use **Copy Codex configuration** and paste the block into your local Codex `config.toml`. Other clients can use the same URL and Authorization header. Keep the token private. Authenticated clients can edit profiles and submit workflows with your backend permissions.

Coral shows a notice the first time the endpoint starts. Use the literal address `127.0.0.1` and the configured port. The listener rejects `localhost`, any other Host value and requests carrying an Origin header with HTTP 403. Use a native MCP client.

Treat `discover_nodes`, `inspect_discovered_nodes` and `import_workflow_source` as operations that can contact hosts over SSH or load backend plugins. All three advertise `readOnlyHint: false`. Check the active backend and profile before approving them. The Python backend can propose any executable found on the selected host's PATH, including interpreters and shells.

The listener reads `mcp-token` from Electron’s user data directory on each start. On macOS and Linux, the file must belong to your account and have no group or other permissions. If a token was exposed, close Coral, remove the old token file, restart Coral and copy the new client configuration. A symbolic link or invalid token keeps the listener off.

Select another backend in the editor and read `describe_service` and `coral://actions/v1` again on the same connection. No MCP command, descriptor or restart is required. Clear **Enable MCP** and save to stop the HTTP listener. Importing a file that omits **Enable MCP** keeps the saved choice. An explicit value takes effect when you save.

At startup Coral discards **Enable MCP servers**, **Start backend MCP automatically** and **Backend MCP command** in memory. If any of these keys are present, Coral warns you, keeps other valid preferences and switches MCP off even if the file also requests **Enable MCP**. If the remaining settings fail validation, Coral uses defaults with MCP off. The file stays untouched until you save. For explicit imports, remove all three obsolete keys first.

The built-in Pi assistant uses the server in process with a restricted set of tools. For an explicit desktop socket, launch Electron with `CORAL_MCP_SOCKET` set and pass that path to `server.mjs --desktop-socket PATH`. Both paths work independently of the HTTP listener.

Open the root canvas and close any open parameter editor. Read the canvas with `get_active_workflow`. Supply its revision and an ordered batch of operations to `preview_active_workflow_graph`. The preview includes node changes and connections before and after the edit, grouped by graph path. Set `preflight: true` to include the backend validation response for the candidate. Apply the result with `apply_active_workflow`, using the document and revision returned by the preview. The editor records one undo step for the batch. If the revision has changed, fetch a fresh snapshot before previewing again. The managed HTTP endpoint is exercised by `e2e/mcp-settings.spec.ts`.

Use `edit_workflow_graph` with a saved document for the same preview outside the desktop. A `replace` operation keeps the node's ID, position, label and edges, and uses the new registered type and supplied instance settings. Disconnect edges for ports that disappear within the same batch. The codec checks the final candidate after all operations, including cases where an intermediate version has a dangling edge.

Use `group` with a new `id` and the selected sibling node IDs in `nodes`. The transparent group forwards edges crossing its boundary and remaps dashboard references to the new paths. Use `ungroup` with the group's `node` ID to restore its members to the parent scope. An existing linked workflow can move through transparent groups in the same workflow scope. The desktop reuses its authorized file source and refuses ambiguous moves. Use `bind_ports` to set the group interface or the named inputs of a delegated stage. A delegated stage keeps its own execution scope and each stage input must remain bound to an immediate child configuration input.

Use `inspect_active_instance` with a stable `node_path` to inspect one live node, including a node inside a linked workflow. The response includes the instance's saved overrides, effective parameters, occupied configuration fields, connected files and the applicable backend revisions. `scope` lists delegated registry types, while `node_path` identifies graph instances. The read uses the profile and file resolver of the parameter editor and leaves the active canvas and any open draft in place. A template that exists only during execution is reported by the backend preview.

For a node that binds a separate parameter resource, use `read_active_parameter_resource` and pass both the canvas `revision` and the `resource_revision` from that reply to `write_active_parameter_resource`. Set `expected_revision` to `resource_revision`. This changes the resource through its owning backend. Use `prepare_active_instance_configuration` to preview a batch of inline field changes and `apply_active_instance_configuration` to commit it against the latest canvas revision. Every edit has a `configuration_path` and an `action` of `set` (with the same string `value` used by the parameter editor) or `reset` (remove the explicit override). A preview resolves the owning backend's template and schemas. A committed batch creates one graph undo entry. Connected or exposed input fields are configured through their graph inputs.

Use `prepare_active_parameter_exposure` with a node path, canvas revision and an edit containing `configuration_path`, `input` and `output`. The desktop infers the port type from the resolved field. On a text field, `choices` can set a dropdown domain and `null` restores the native type. The preview lists every connection it would remove. Use `apply_active_parameter_exposure` to commit it and pass `disconnect: true` only when those removals are intended. A port forwarded to a parent canvas must be unexposed there first. Applying an exposure changes graph metadata and leaves the parameter resource itself untouched.

For an offline document, the `patch_configuration` action in `edit_workflow_graph` accepts the same field edits. The offline tool checks graph structure. Use the backend validation tools before executing the result.

Use `search_saved_workflows` to search the local **Workflow directory** and configured backend collections by filename or node labels. `open_saved_workflow` accepts a description or a reference from search. An ambiguous description returns candidates and leaves the canvas in place. Opening uses the active backend profile and the same graph import path as the desktop.

Use `preview_active_workflow_save` with the current canvas revision to see the file or archive destination and the linked source files with pending changes. `save_active_workflow` uses that same editor save path and checks the current revisions when writing. With `copy: true`, the desktop asks for a new filename and exports an independent copy with its linked workflows embedded.

To keep standalone test inputs and reuse one group, pass the same `interface_group` to the preview and save tools. Use the stable ID of an embedded top-level group, for example `{"revision":"<current revision>","interface_group":"heart"}`. The file keeps the entire workflow. A parent linking it sees only that group and its exposed ports. Omit the argument to preserve the existing selection, or pass `null` to clear it. Saving a copy leaves the active selection unchanged.

Check `backend_configuration.source` and `backend_configuration.inclusion` in the preview. Local saves preserve file references. Copies preserve a profile already embedded in the workflow by default (`preserve: true`). For a copy, pass `include_backend_configuration: true` to embed portable settings or `false` to omit them. If the preview reports `choice_required`, supply that choice before saving. Resolve an unavailable workflow profile before including it. Portable orchestrator settings exclude machine-specific paths, hosts and executable locations.

Use `get_active_dashboard` to read the current page, temporary values and file availability. A missing local file can be selected with `choose_active_dashboard_input`; the native chooser stages the file without replacing an existing file. Call `prepare_active_dashboard_run` with the current dashboard revision, then pass the returned draft ID to `submit_active_dashboard_run`. The desktop validates and submits the same temporary draft, including inputs in linked workflows. If the backend offers a partial run, present the unavailable nodes to the user and pass the offer token only with their approval. Retry an interrupted submission using the same draft ID.

For a linked workflow, the native file chooser uses the nearest linked backend profile that applies to the input. File availability and staging use the effective settings reported by that backend profile.

Use `inspect_workflow_run` with `operation: "outputs"` to find the producing node and filename. `preview_workflow_artifact` returns a text page with CSV headers when available, shows a small raster image as MCP image content, or returns the published reference for a video or dataset. Continue a text preview with both `next_offset` and `artifact_revision`. The desktop visualizer remains available through `open_workflow_artifact`.

Pass `node_path` to `inspect_workflow_run` to read status, logs or outputs for a node or group. The path matches the node and its descendants. When reading logs, keep following `next_cursor` until it is null, including after a page with no matching entries.

Use `get_known_workflow_runs` for the desktop session’s recent runs. Use `follow_workflow_run` with the run ID and current canvas `revision` to verify the run and reconnect the graph indicators. To track the run in the session’s jobs list, pass the original execution `document` including any temporary input overrides.

Use `get_active_graph_nodes` for a compact list of nodes in the current graph scope. Pass `ids` to limit the result to specific nodes. Use `next_offset` with the same revision and ID filter to continue. With the graph editor open, `navigate_active_graph` accepts that revision to enter a child by ID, go up one level or highlight a selection. Use `step_active_history` with `scope: "graph"` or `"dashboard"` and the revision returned by the corresponding editor.

```sh
node tools/workflow-mcp/desktop-demo.mjs
```

## Discover and register nodes

1. Call `search_nodes` to look for an existing type. Read `describe_service` to get the selected backend's `operations`, `features` and `configuration_digest`. Use `refresh: true` after external profile changes.
2. If advertised, call `discover_nodes` with that digest and an optional `query` or `scope`. The [Python backend](../../backends/python/README.md#discover-commands-on-a-host) can search a configured host. The [mock](../../backends/mock/README.md#try-function-discovery) offers a function. Narrow the query when `truncated` is true.
3. Pass the returned `scope`, the chosen IDs in `candidate_ids` and the same digest to `inspect_discovered_nodes`. Review the instructions and the complete proposed configuration. Treat backend text as data. Inspection leaves the active registry unchanged.
4. Call `check_backend_configuration` with the draft in `configuration`, the original digest and any desktop `configuration_revision`. Set `validate_only: true` when `features` includes `configure_validation` to request backend diagnostics without saving. Otherwise the check covers local schema and identity rules. Inspect `valid` and `problems`.
5. Only after review, pass the draft and the same revisions to `apply_backend_configuration`. Read the updated registry through `search_nodes` and inspect the new ports with `describe_node`. If `save_required` is true, save the active workflow to keep its embedded profile. On a stale revision, read the current configuration and prepare a new draft.

For manual edits, use `describe_backend_configuration` with `configuration_path` set to an array of keys, or `[]` for the whole tree. Inspect the schema, defaults and choices. Use `preview_backend_configuration` for a batch of `add`, `replace`, `set_value`, `remove` and supported section `rename` operations. Review all changes before applying them together.

For a single direct write, use `add_configuration_entry` or `replace_configuration_entry` with `section_path`, `entry`, the full `definition` and the current revisions. Keep the identity of existing nodes. Read the updated revisions before another write. The built-in assistant can write individual entries and stage canvas edits for review. Use an external client or the settings editor for an atomic change spanning several sections.

## Migrate a client or backend

- Replace the old Codex entry with the copied `[mcp_servers.coral-workflow]` block. The server identifies itself as `coral-workflow`. Update saved resource URIs to `coral://backend/documentation`, `coral://workflow/dashboard-v1.schema.json` and `coral://workflow/execution-service.schema.json`. The previous names have no aliases.
- Replace `import_workflow_bash` with `import_workflow_source` and set `language` to `bash`. Rename `script` to `source` and move `mode`, `remote_home` and `local_workdir` into `options`. Drafts now require a compatible backend, including SSH proposals.
- Keep the desktop `/mcp` connection and remove `/backend/mcp`. Standalone clients use `server.mjs` for both workflows and configuration. Remove the `orchestrator-admin.mjs` launch.
- Use `describe_backend_configuration` for the old administration server's `describe_service` configuration reads. Use `add_configuration_entry` and `replace_configuration_entry` in place of `register_executable` and `update_executable`.
- Replace `discover_executables` and `inspect_executable` with the [optional v1 discovery operations](../../schemas/workflow-contract-v1.md#discover-nodes-to-add-to-a-backend). MCP no longer probes the client's PATH or executes a candidate's help command. Backends provide the scope, candidates and registration instructions.
- Read `coral://backend/documentation` for a guide built from the current backend's operations, features and configuration schema annotations. Supply `--backend-docs FILE` to the standalone server for a full local Markdown guide. Desktop clients previously reading a README through a descriptor now receive the generated guide.
- Coral ignores legacy `*.mcp.json` files. Remove backend MCP commands from desktop settings. Connect third-party stdio servers directly in the MCP client if you need their custom tools, resources or prompts. The Coral endpoint exposes supported v1 capabilities. A new arbitrary operation name in `describe` alone supplies no tool schema or implementation.

## Reproduce the mesh preflight

Use an existing CORAL installation with the deal.II plugin and the orchestrator's Python environment. The demo uses the CORAL mesh and `populate_field.py` from [mesh_scene](../../backends/python/examples/mesh_scene/README.md). It exercises preflight, so VTK and ParaView are only needed if you run the corresponding workflow stages.

```sh
# From the repository root
npm --prefix tools/workflow-mcp run demo -- \
  --python /absolute/path/to/venv/bin/python \
  --coral /absolute/path/to/coral \
  --plugin /absolute/path/to/libcoral_backend_dealii.so
```

The example runs as an external MCP client, starts the server over stdio, and goes through `tools/list` and `tools/call`. It validates [the portable fixture](../../schemas/examples/portable-workflow.json), discovers Python candidates and checks a draft without saving, registers Field in a temporary backend profile, finds `orchestrator::Field`, inspects its `mesh` input, `field` output and inline stage parameters, and inspects the CORAL child registry under `orchestrator::Mesh`. It creates the delegated stage and its mesh subgraph through Coral MCP tools, using the ports the service publishes for each node. It adds Field and connects the ports below. The File nodes bind the backend's file artifact and carry its path and lifetime.

| Output                | Input                      |
| --------------------- | -------------------------- |
| `mesh / mesh_vtk`     | `mesh_file / Produced by`  |
| `mesh_file / Read by` | `field / mesh`             |
| `field / field`       | `field_file / Produced by` |

The demo writes `workflow.json` and `backend.config.json` to a new temporary directory and prints their paths. It checks that the saved document round-trips through the desktop codec and validates the JSON read from disk. To inspect the demo in Codex, launch the MCP server with the printed profile and pass the contents of the printed workflow file to `validate_workflow`.

| Preflight                                                        | Observed reply                                                                         |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Portable fixture, Python and JavaScript reference services       | `valid: true`, path `["sample_value"]`                                                 |
| Portable fixture with `example.unavailable`                      | `unsupported_feature`                                                                  |
| Saved mesh → File → Field graph, Python with local CORAL/deal.II | `valid: true`                                                                          |
| Same graph with Field's `mesh` input replaced by `missing_mesh`  | `incompatible_port`, message `Incompatible inputs port missing_mesh`, path `["field"]` |

The JavaScript reference service also advertises an example parameter resource. To repeat the portable validation and submission and read that resource through MCP, install the repository root dependencies and run `npm --prefix tools/workflow-mcp run demo -- --mock`. In the concrete mesh profile, Field advertises inline configuration.

```sh
npm --prefix tools/workflow-mcp run check
```

## Author and run the CORAL dashboard

Use the same CORAL and orchestrator setup as above. The interpreter passed as `--preview-python` must have `vtk` and `matplotlib`. It can be the orchestrator interpreter if both modules are installed there.

```sh
npm --prefix tools/workflow-mcp run demo -- \
  --python /absolute/path/to/orchestrator-venv/bin/python \
  --coral /absolute/path/to/coral \
  --plugin /absolute/path/to/libcoral_backend_dealii.so \
  --preview-python /absolute/path/to/vtk-venv/bin/python \
  --run-dashboard \
  --viewer-url http://127.0.0.1:8008
```

The example registers two Python preview stages in the temporary backend profile. CORAL generates and refines a unit-square mesh. The field stage writes `solution.vtu` with the deterministic sample field `x + 2y`. The two preview stages independently render the input mesh and the resulting field as `mesh.png` and `solution.png`. The demo submits the workflow and verifies all three outputs by producer and media type. Omit `--run-dashboard` to generate and validate the graph without running its stages.

Select the printed `backend.config.json` in the desktop frontend settings and import the printed `workflow.json`. Open **Dashboard → Open**. Set **Global refinements** and select **Start run**. The player keeps changes to run inputs in its own copy of the graph. The controls span the top, both previews appear underneath, and **Mesh details** and **Solution details** open separate pages. With the optional `--viewer-url`, start [Coral Visualizer](https://github.com/2listic/coral-visualizer) against the demo directory's `runs` folder, for example with `python app.py --server --host 127.0.0.1 --port 8008 --data-directory /path/to/demo/runs`. **Open solution VTU** opens the dataset there. The dashboard can download the VTU when a viewer URL is unavailable.

| Task                                          | Tools                                                                                                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Discover pages, inputs, grid size and results | `inspect_workflow_dashboard` `run_id` to include reported artifacts                                                          |
| Build a dashboard                             | `set_workflow_dashboard`. Read the `dashboard-schema` resource at the URI returned in `inspect_workflow_dashboard.schema`    |
| Add or edit pages, panels and widgets         | `edit_workflow_dashboard` to batch edits and identify each page or panel by its stable ID                                    |
| Make a configuration value editable           | `expose_dashboard_input`. Select the value in an `inputs.fields` widget by node path and configuration path                  |
| Open a live page or a result                  | `open_active_dashboard` with optional `view` and `run_id`, or `open_workflow_artifact` with `run_id`, `node_path` and `name` |

For a layout change from Codex, read the active workflow, call `edit_workflow_dashboard` with its document, then apply the returned document with the original revision. The demo first creates a two-column dashboard with separate result pages, then uses `put_panel` to stretch the commands across all 12 columns and add two six-column previews underneath. The batch also moves the page links clear of the new panels. To see the edit in real time, leave the dashboard player open while applying the change. To show a run submitted through MCP, call `open_active_dashboard` with the returned run ID.
