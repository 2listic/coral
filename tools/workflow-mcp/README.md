# dealiiX-platform workflow MCP

Local prototype for [#283](https://github.com/2listic/dealiiX-platform/issues/283). The proposed design review is 17 December 2026.

## Design

The Platform MCP uses the same canonical workflow document and [codec](../../protocol/workflow.mjs) as the graphical editor. It discovers node descriptions, ports and parameters through `describe` and uses only the [execution-service v1 contract](../../schemas/workflow-contract-v1.md) to work with the selected service.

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

Use Node.js 22.18 or newer. Install the package and supply the command that launches any v1 service. This example uses the JavaScript mock. Run `npm ci` at the repository root to install the mock's dependencies.

```sh
npm --prefix tools/workflow-mcp ci
codex mcp add dealiix-workflow -- "$(command -v node)" \
  "$PWD/tools/workflow-mcp/src/server.ts" \
  --backend "$(command -v node)" \
  --backend-arg "$PWD/test_files/protocol-mock/backend.cjs"
```

For a configurable service, pass `--configuration` with its profile path. Repeat `--backend-arg` for fixed launcher arguments and use `--backend-arg=--flag` when a value begins with a dash. Other local MCP clients can start the same command over stdio. [Codex MCP configuration](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)

## Connect to a live desktop session

In the desktop app, open **Settings → Frontend Settings**, check **Enable MCP servers**, and click **Save**. The app starts the Platform MCP immediately and restores it on the next launch. Click **Copy Codex configuration** and paste the block into your local Codex `config.toml`. Other clients can use the same Streamable HTTP URLs and Authorization header. Both endpoints listen on `127.0.0.1` and share the port shown in the settings. The desktop stores the local credential in its user-data directory.

**Start backend MCP automatically** searches for a descriptor beside the selected backend's entry point or executable. If the backend publishes one, its endpoint appears in the same panel and is included in the copied configuration. Set **Backend MCP command** to a JSON array starting with an absolute executable path to choose a different stdio MCP. The Platform endpoint stays available when the backend MCP is missing or fails to start.

Open the root canvas and close any open parameter editor. Read the canvas with `get_active_workflow`. Pass its `document` through the editing tools, then call `apply_active_workflow` with the edited document and the original `revision`. The update appears immediately and can be undone in the editor. If the canvas changed in the meantime, the desktop returns `workflow_conflict`. Fetch a fresh snapshot and reapply the intended changes. The Unix socket demo exercises the same editor connection with an isolated Electron session. The managed HTTP endpoint is exercised by `e2e/mcp-settings.spec.ts`.

Use `search_saved_workflows` to search the local **Workflow directory** and configured backend collections by filename or node labels. `open_saved_workflow` accepts a description or a reference from search. An ambiguous description returns candidates and leaves the canvas in place. Opening uses the active backend profile and the same graph import path as the desktop.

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

Start `tools/workflow-mcp/src/orchestrator-admin.ts` as a second server in the MCP host. Give it the same standalone backend command and profile as the Platform session. Pass `--backend-docs FILE` to expose the selected backend's Markdown documentation.

Use `discover_executables` to resolve a local command, then `inspect_executable` with the selected path and either `-h` or `--help`. Use the backend documentation to prepare the entry as a [v1 parameter tree](../../schemas/parameters.schema.json). Get the destination section and digest with the administration server's `describe_service`. After `register_executable` saves the entry, it discovers the updated registry and reports the added types. The desktop palette shares that registry. If the Platform MCP runs in a separate standalone process, call its `describe_service` with `refresh: true` to reload its registry. The [Python orchestrator guide](../orchestrator/README.md#executable-inputs-outputs-and-arguments) documents its entry format. Native CORAL plugin development belongs in [2listic/coral](https://github.com/2listic/coral).

To edit an existing executable, use `describe_service` with `configuration_path: ["Executables"]`, then send `update_executable` the existing `entry`, its `section_path`, the full replacement `definition` and the current `configuration_digest`. Keep the orchestrator's `node_id` and effective `file_target_id`. The update reports which registry types were added, updated, or removed after discovery. If you changed the ports, validate the workflows that use the type.

The desktop AI Assistant uses `describe_backend_configuration`, `register_executable` and `update_executable` when you ask it to create or edit a node type on a configurable backend. It saves the backend change before staging canvas edits. Apply the workflow proposal to place a node on the canvas.

## Reproduce the mesh preflight

Use an existing CORAL installation with the deal.II plugin and the orchestrator's Python environment. The demo uses the CORAL mesh and `populate_field.py` from [mesh_scene](../orchestrator/examples/mesh_scene/README.md). It exercises preflight, so VTK and ParaView are only needed if you run the corresponding workflow stages.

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
