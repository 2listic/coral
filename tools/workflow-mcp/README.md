# dealiiX-platform workflow MCP

Local prototype for [#283](https://github.com/2listic/dealiiX-platform/issues/283). The proposed design review is 17 December 2026.

## Design

TypeScript and MCP over local `stdio` are the choices for this increment. The package uses the official MCP SDK and runs with Node.js 22.18 or newer. It is independent of Electron and uses the Platform's [workflow codec](../../protocol/workflow.mjs) and [v1 schemas](../../schemas/workflow-contract-v1.md). [MCP TypeScript SDK](https://ts.sdk.modelcontextprotocol.io/v2/)

MCP launches the execution service as `PROGRAM [ARGS] exchange`. It discovers the service once per session and, if advertised, uses the selected configuration file in a second `describe` call. `describe_service` with `refresh: true` reloads the snapshot. Preflight sends the same canonical JSON document the client can save, with the configuration and registry digests from that snapshot. The backend decides whether the graph is valid and MCP returns its complete reply.

| Tool                     | Purpose                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `describe_service`       | Read service capabilities and digests. Pass `configuration_path` to read a section of the editable parameter tree.                                |
| `discover_executables`   | Look up a local command on `PATH` or check an absolute executable path.                                                                           |
| `inspect_executable`     | Run the chosen local program with exactly `-h` or `--help`. Return stdout, stderr and the exit code.                                              |
| `register_executable`    | Add an executable entry to a configuration section using revision-checked `configure`.                                                            |
| `search_nodes`           | Find a registered type by name or other registry metadata. Pass delegated type IDs in `scope` to search a child registry.                         |
| `describe_node`          | Read typed input and output maps, parameter templates, and any resource or instance-port declarations.                                            |
| `read_node_parameters`   | Read a declared parameter resource if the service advertises `read_parameters`.                                                                   |
| `add_workflow_node`      | Add a registered leaf at the root. Omit `document` to start a graph. Optional `settings` takes canonical instance fields such as `configuration`. |
| `connect_workflow_ports` | Connect root-level nodes by stable node ID and named output/input ID.                                                                             |
| `validate_workflow`      | Preflight the document and return the service's result or diagnostic with `node_path` when available.                                             |

The client holds the JSON document and saves it where needed. Editing covers registered leaves and root-level edges, including connections to an existing delegated stage. CORAL plugin development belongs in [2listic/coral](https://github.com/2listic/coral). The prototype uses the contract in [#277](https://github.com/2listic/dealiiX-platform/pull/277) at `c6562bac`. Shared changes to exposed ports, metadata or capabilities belong in [#279](https://github.com/2listic/dealiiX-platform/issues/279). [#289](https://github.com/2listic/dealiiX-platform/pull/289) is under review.

## Connect Codex or another MCP client

Install the MCP package from the repository root. For the Python backend, install [its requirements](../orchestrator/requirements.txt) into the environment you will launch.

```sh
npm --prefix tools/workflow-mcp ci
```

With a backend profile selected, pass absolute paths from the repository root. Omit `--configuration` to use the service defaults.

```sh
codex mcp add dealiix-workflow -- "$(command -v node)" \
  "$PWD/tools/workflow-mcp/src/server.ts" \
  --backend /absolute/path/to/venv/bin/python \
  --backend-arg "$PWD/tools/orchestrator/orchestrator" \
  --configuration /absolute/path/to/backend.config.json \
  --backend-docs "$PWD/tools/orchestrator/README.md"
```

For another local MCP client, use the same command and arguments over `stdio`. If the service is directly executable, pass it to `--backend`. Repeat `--backend-arg` for any fixed interpreter or service arguments. Use `--backend-arg=--flag` when a value begins with a dash. Start with `describe_service` to see the capabilities of the selected service. For Codex, `codex mcp list` shows the configured server. [Codex MCP configuration](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)

## Discover, inspect and register an executable

1. Call `discover_executables` with a command name or an absolute path on the MCP host. The results preserve `PATH` order.
2. Call `inspect_executable` with the selected path and the user's exact flag, for example `{"executable":"/absolute/path/to/solver","help_flag":"-h"}`. The client uses usage text to determine arguments and combines it with the backend guide or program documentation for file names, output formats and port types.
3. Read the selected backend's documentation. If configured with `--backend-docs`, `describe_service` returns the URI of its Markdown resource. Request the documented `configuration_path` and use the returned `configuration_digest`.
4. Call `register_executable` with `section_path`, a new `entry` key, its `definition` in [v1 parameter tree form](../../schemas/parameters.schema.json), and that digest. The backend validates and persists the resulting whole tree. A stale digest or a duplicate key requires a new request. The reply reports newly visible registry types and any unavailable targets. Use `describe_node` to check the published ports.

Each backend defines its configuration keys and executable interface. A service must advertise `configure` to accept a registration. For the Python service, use the [documented executable profile](../orchestrator/README.md#executable-inputs-outputs-and-arguments). The `binary` path there is on the selected execution host. For remote targets, use the path and help obtained on that host and supply the entry as documented by the backend.

## Reproduce the mesh preflight

Use an existing CORAL installation with the deal.II plugin and the orchestrator's Python environment. The demo uses the CORAL mesh and `populate_field.py` from [mesh_scene](../orchestrator/examples/mesh_scene/README.md). It exercises preflight, so VTK and ParaView are only needed if you run the corresponding workflow stages.

```sh
# From the repository root
npm --prefix tools/workflow-mcp run demo -- \
  --python /absolute/path/to/venv/bin/python \
  --coral /absolute/path/to/coral \
  --plugin /absolute/path/to/libcoral_backend_dealii.so \
  --mesh-graph "$PWD/coral/test_files/graph-no-name.json" \
  --help-flag=-h
```

The example runs as an external MCP client, starts the server over stdio, and goes through `tools/list` and `tools/call`. It validates [the portable fixture](../../schemas/examples/portable-workflow.json), inspects Python with the selected help flag (default `--help`), registers Field in a temporary backend profile, finds `orchestrator::Field`, inspects its `mesh` input, `field` output and inline stage parameters, and inspects the CORAL child registry under `orchestrator::Mesh`. It saves a seed for the existing mesh stage through the shared codec, adds Field and connects the ports below through MCP. The File nodes bind the backend's file artifact and carry its path and lifetime.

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

The JavaScript reference service also advertises an example parameter resource. To repeat the portable check and read that resource through MCP, install the repository root dependencies and run `npm --prefix tools/workflow-mcp run demo -- --mock`. In the concrete mesh profile, Field advertises inline configuration.

```sh
npm --prefix tools/workflow-mcp run check
```
