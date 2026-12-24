# Coral workflow MCP

The workflow MCP exposes Coral’s editor and execution operations through the same workflow format.

## Design

The Platform MCP uses the same canonical workflow document and [codec](../../protocol/workflow.mjs) as the graphical editor. It discovers node descriptions, ports and parameters through `describe` and uses only the [execution-service v1 contract](../../schemas/workflow-contract-v1.md) to work with the selected service.

Read `coral://actions/v1` for current availability and prerequisite sources on the connected Coral endpoint. Refresh it after switching backends or editor views. Use `tools/list` for argument schemas and call the named tool. If the entry lists `operations`, select one of those values.

| Task                                                 | Tools                                                                                                |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Discover capabilities, nodes and parameter resources | `describe_service`, `search_nodes`, `describe_node`, `read_node_parameters`                          |
| Build and position the graph                         | `add_workflow_node`, `move_workflow_node`, `connect_workflow_ports`, `disconnect_workflow_ports`     |
| Manage nested graphs                                 | `add_workflow_group`, `set_group_ports`, and the editing tools' optional `path` of ancestor node IDs |
| Preflight and run                                    | `validate_workflow`, `submit_workflow`, `inspect_workflow_run`, `control_workflow_run`               |
| Apply a live edit                                    | `get_active_workflow`, `apply_active_workflow`                                                       |
| Find and open a saved workflow                       | `search_saved_workflows`, `open_saved_workflow`                                                      |

The client holds the workflow JSON between calls and can save the returned document directly. Adding a delegated stage starts with an empty child graph. Populate it using the child registry and a workflow `path` that identifies the stage instance. Validation and submission pass both digests from discovery. Supply a stable `request_key` to submit and reuse it when retrying the same request. Run controls depend on the operations advertised by the selected service.

## Connect a standalone client

Use Node.js 22.18 or newer. Build the shared MCP entry points at the repository root and supply the command that launches any v1 service. This example uses the JavaScript mock. Run `npm ci` at the repository root. The standalone server, desktop bundle and mock share the root manifest and lockfile. The package under `tools/workflow-mcp` only provides the commands below.

```sh
npm ci
npm run build:mcp
codex mcp add dealiix-workflow -- "$(command -v node)" \
  "$PWD/dist-electron/tools/workflow-mcp/server.mjs" \
  --backend "$(command -v node)" \
  --backend-arg "$PWD/test_files/protocol-mock/backend.cjs"
```

For a configurable service, pass `--configuration` with its profile path. Repeat `--backend-arg` for fixed launcher arguments and use `--backend-arg=--flag` when a value begins with a dash. Other local MCP clients can start the same command over stdio. [Codex MCP configuration](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)

For an HTTP execution service, use `--backend-url URL` and supply the token through `CORAL_BACKEND_TOKEN`. Use `--backend-origin ORIGIN` for the local browser demo when its connector requires the configured origin. MCP negotiates operations from the same v1 endpoint used by the browser.

Both protocol failures and tool failures set the MCP `isError` flag. The structured response retains the backend diagnostic, including the partial-execution offer when present.

## Connect to a live desktop session

In the desktop app, open **Settings → Frontend Settings**, check **Enable MCP servers**, and click **Save**. The app starts the Platform MCP immediately and restores it on the next launch. Click **Copy Codex configuration** and paste the block into your local Codex `config.toml`. Other clients can use the same Streamable HTTP URLs and Authorization header. Both endpoints listen on `127.0.0.1` and share the port shown in the settings. The desktop stores the local credential in its user-data directory.

**Start backend MCP automatically** searches for a descriptor beside the selected backend's entry point or executable. If the backend publishes one, its endpoint appears in the same panel and is included in the copied configuration. Set **Backend MCP command** to a JSON array starting with an absolute executable path to choose a different stdio MCP. The Platform endpoint stays available when the backend MCP is missing or fails to start.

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

### Publish an MCP descriptor for a backend

Place `PROGRAM.mcp.json` beside the entry point, where `PROGRAM` is the complete filename including any extension. A descriptor can name a companion stdio server. The process starts in the descriptor's directory and receives the selected `DEALIIX_BACKEND_COMMAND` and `DEALIIX_CONFIGURATION`.

```json
{
  "kind": "stdio",
  "command": ["./backend-mcp"]
}
```

A backend that supports the v1 `configure` operation can use `{"kind":"configuration-admin","documentation":"README.md"}` to expose the bundled administration server. The Python orchestrator ships with this descriptor. The Platform MCP always uses the execution-service contract.

## Manage executables with the optional administration MCP

Start `dist-electron/tools/workflow-mcp/orchestrator-admin.mjs` as a second server in the MCP host. Give it the same standalone backend command and profile as the Platform session. Pass `--backend-docs FILE` to expose the selected backend's Markdown documentation.

Use `discover_executables` to resolve a local command, then `inspect_executable` with the selected path and either `-h` or `--help`. Use the backend documentation to prepare the entry as a [v1 parameter tree](../../schemas/parameters.schema.json). Get the destination section and digest with the administration server's `describe_service`. After `register_executable` saves the entry, it discovers the updated registry and reports the added types. The desktop palette shares that registry. If the Platform MCP runs in a separate standalone process, call its `describe_service` with `refresh: true` to reload its registry. The [Python orchestrator guide](../../backend/README.md#executable-inputs-outputs-and-arguments) documents its entry format. Native plugin development belongs in [Coral C++](https://github.com/2listic/coral-cpp).

To edit an existing executable, use `describe_service` with `configuration_path: ["Executables"]`, then send `update_executable` the existing `entry`, its `section_path`, the full replacement `definition` and the current `configuration_digest`. Keep the orchestrator's `node_id` and effective `file_target_id`. The update reports which registry types were added, updated, or removed after discovery. If you changed the ports, validate the workflows that use the type.

For other settings, read the section to see the schema, defaults, draft entries and choices from the current configuration. Use `preview_backend_configuration` to validate a batch of `add`, `replace`, `set_value`, `remove` and supported section `rename` operations. Each operation takes the full entry path. Renaming a host also updates its declared references. Pass the returned configuration and digest to `apply_backend_configuration`.

Use `check_backend_configuration` with the full draft in `configuration` for a local schema and identity check. If `describe_service` advertises `configure_validation` in `features`, set `validate_only` to `true` to also check backend rules without saving. Pass the original `configuration_digest` and any desktop `configuration_revision` to detect stale drafts. After local checks pass, the backend returns `valid` and a list of `problems` with field paths and messages. An unsupported backend check reports `unsupported_operation` and leaves the profile unchanged.

The desktop administration endpoint also returns a `configuration_revision`. Include it when applying settings or registering or updating an executable. Read the settings again after switching workflows or editing the current one. The response identifies the destination. When `save_required` is true, save the active workflow to keep the updated profile. Executable discovery and help inspection describe programs on the MCP host. Remote availability comes from the selected backend's registry and target diagnostics.

## Reproduce the mesh preflight

Use an existing CORAL installation with the deal.II plugin and the orchestrator's Python environment. The demo uses the CORAL mesh and `populate_field.py` from [mesh_scene](../../backend/examples/mesh_scene/README.md). It exercises preflight, so VTK and ParaView are only needed if you run the corresponding workflow stages.

```sh
# From the repository root
npm --prefix tools/workflow-mcp run demo -- \
  --python /absolute/path/to/venv/bin/python \
  --coral /absolute/path/to/coral \
  --plugin /absolute/path/to/libcoral_backend_dealii.so \
  --help-flag=-h
```

The example runs as an external MCP client, starts the server over stdio, and goes through `tools/list` and `tools/call`. It validates [the portable fixture](../../schemas/examples/portable-workflow.json), inspects Python with the selected help flag (default `--help`), registers Field in a temporary backend profile, finds `orchestrator::Field`, inspects its `mesh` input, `field` output and inline stage parameters, and inspects the CORAL child registry under `orchestrator::Mesh`. It creates the delegated stage and its mesh subgraph through Platform MCP tools, using the ports the service publishes for each node. It adds Field and connects the ports below. The File nodes bind the backend's file artifact and carry its path and lifetime.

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
| Build a dashboard                             | `set_workflow_dashboard`. The MCP resource `dealiix://workflow/dashboard-v1.schema.json` describes widgets                   |
| Add or edit pages, panels and widgets         | `edit_workflow_dashboard` to batch edits and identify each page or panel by its stable ID                                    |
| Make a configuration value editable           | `expose_dashboard_input`. Select the value in an `inputs.fields` widget by node path and configuration path                  |
| Open a live page or a result                  | `open_active_dashboard` with optional `view` and `run_id`, or `open_workflow_artifact` with `run_id`, `node_path` and `name` |

For a layout change from Codex, read the active workflow, call `edit_workflow_dashboard` with its document, then apply the returned document with the original revision. The demo first creates a two-column dashboard with separate result pages, then uses `put_panel` to stretch the commands across all 12 columns and add two six-column previews underneath. The batch also moves the page links clear of the new panels. To see the edit in real time, leave the dashboard player open while applying the change. To show a run submitted through MCP, call `open_active_dashboard` with the returned run ID.
