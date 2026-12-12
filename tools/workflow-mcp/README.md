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

## Register executables with the optional administration MCP

Start `tools/workflow-mcp/src/orchestrator-admin.ts` as a second server in the MCP host. Give it the same standalone backend command and profile as the Platform session. Pass `--backend-docs FILE` to expose the selected backend's Markdown documentation.

Use `discover_executables` to resolve a local command, then `inspect_executable` with the selected path and either `-h` or `--help`. Use the backend documentation to prepare the entry as a [v1 parameter tree](../../schemas/parameters.schema.json). Get the destination section and digest with the administration server's `describe_service`. Submit the entry with `register_executable`, then refresh the Platform service's registry with `describe_service` and `refresh: true`. The [Python orchestrator guide](../orchestrator/README.md#executable-inputs-outputs-and-arguments) documents its entry format. Native CORAL plugin development belongs in [2listic/coral](https://github.com/2listic/coral).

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
