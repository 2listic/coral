# Workflow schemas

The [v1 contract](workflow-contract-v1.md) defines the editor–service boundary. Editors save and submit the [canonical workflow](workflow-v1.schema.json). Its [example](examples/workflow-v1.json) shows named ports in two registry scopes. Execution services translate this document to their own representation.

The public registry uses its map keys as node type IDs. Store the key in
the workflow instance's `type` and connect named ports. Only the native
registry used between an executable and its adapter includes a per-entry
`type` and directional arrays indexing `arguments`. For installed plugin
definitions the adapter checks that the key matches that native type.
Native group libraries can name their templates separately.

A result always has an explicit port. The native index must be nonnegative
and the native argument must declare `port_id`. Scalar run results are
available through `port_values[port_id]`. The editor and MCP generate saved
signatures for offline inspection. The live registry controls execution.

The following reference formats also cover native CORAL interchange and the reference services’ optional operations.

| Schema                                                                         | Document                                                                 | Examples                                                                                                        | Reference                                             |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| [common.schema.json](common.schema.json)                                       | Definitions the other schemas share                                      |                                                                                                                 | [page](reference/common.schema.md)                    |
| [parameters.schema.json](parameters.schema.json)                               | A parameter tree: a backend's configuration, or a node's `configuration` | [examples/parameters/](../examples/parameters)                                                                  | [page](reference/parameters.schema.md)                |
| [registry.schema.json](registry.schema.json)                                   | Public node definitions with named input and output ports                | [registry](examples/registry.json), [executables with file ports](examples/registry-executables.json)           | [page](reference/registry.schema.md)                  |
| [native-registry.schema.json](native-registry.schema.json)                     | CORAL's registry format, including a library of stored network nodes     | [stored network node](examples/registry-coral-network.json)                                                     | [page](reference/native-registry.schema.md)           |
| [workflow-v1.schema.json](workflow-v1.schema.json)                             | Canonical saved workflow, also accepted by validate and submit           | [two registry scopes](examples/workflow-v1.json), [portable one-node workflow](examples/portable-workflow.json) | [page](reference/workflow-v1.schema.md)               |
| [network.schema.json](network.schema.json)                                     | Native network interchange for adapters and imports                      | [network of executables](examples/network-executables.json), [examples/graphs/](../examples/graphs)             | [page](reference/network.schema.md)                   |
| [network-execution.schema.json](network-execution.schema.json)                 | A workflow as a backend validates and runs it                            | [example](examples/network-execution.json)                                                                      | [page](reference/network-execution.schema.md)         |
| [execution-service.schema.json](execution-service.schema.json)                 | Requests, results and diagnostics for the workflow service               | [`describe` reply of a configurable service](examples/describe-reply.json)                                      | [page](reference/execution-service.schema.md)         |
| [backend-settings.schema.json](backend-settings.schema.json)                   | A portable backend profile with its target identity                      | [Python backend profile](../backends/python/examples/backend.config.json)                                               | [page](reference/backend-settings.schema.md)          |
| [desktop/frontend-settings.schema.json](desktop/frontend-settings.schema.json) | Local desktop preferences                                                | [Desktop profile](../public/manual/examples/frontend.config.json)                                               | [page](reference/desktop/frontend-settings.schema.md) |

CI checks each example against its schema. The [JavaScript protocol mock](../backends/mock/README.md) exercises the service operations. The two-scope example illustrates the document format and requires a backend offering `example.coral`.

## Execution service

The desktop starts discovery with `backend exchange`. It passes
`--configuration CONFIG_FILE` only when a file is selected and discovery
advertises `configuration_file: true`. Each
invocation reads a versioned request from stdin and writes a single JSON
response to stdout. The response contains either a result or a structured
diagnostic. Canonical clients locate errors by `node_path`. A `qualified_id` is local to the service.

`describe` returns the registry with its `__backend` header, described in [Operations and configuration](workflow-contract-v1.md#operations-and-configuration).
`migrate` returns a saved workflow and a summary of changes.

`submit` returns a run ID. Use that ID to read `status`, `logs`, `outputs`
and chunks of an `artifact`, or to `cancel`, `pause` or `resume` the run.
`status` also accepts a saved `network` when attaching a canvas. A different
execution graph yields `run_workflow_mismatch`. Node labels and layout are
ignored in that comparison. The editor may fill in an omitted stage option
with the same value the run recorded.

`outputs` lists each producer's artifacts with a name and a media type.
The name selects the artifact for a read. If a viewer can access the data
through shared storage, the backend can include `view_path`, a path relative
to the configured viewer's data root.
`export_run_bash`, when advertised, returns a successful run's ID and a Bash
script for review. Export starts no jobs.
`replay` starts a new run from the recorded workflow. Pause and resume keep
the same run ID; scheduling state and its revision are separate from stage states.

## Responsibilities

- **Backend:** owns its configuration, discovery, invocation, MPI, scheduling and file placement. It publishes a registry, validates a workflow against its current registry and configuration, runs it, and reports run and node states.
- **Registry:** describes node types, ports, parameter defaults, editor capabilities, palette sections and scoped child registries.
- **Network:** holds node instances with their values and configuration, and edges between ports.
- **Editor:** builds a network from the registry, checks graph structure and port compatibility, and sends the saved form to the root workflow service.

## Portability

A [portable one-node workflow](examples/portable-workflow.json) is a complete input to both reference services. It has a stable instance ID and one named output. The [nested example](examples/workflow-v1.json) shows separate scopes for a delegated stage and its parent. Examples of native CORAL networks use the network adapter schemas.

A saved scope is a logical identifier. Adapters resolve the types and connected ports in each scope against the selected installation. A refresh can add types, add optional ports or reorder a registry without invalidating those connections.

A backend settings document carries backend identity and a full parameter
tree. The [Python orchestrator schema](../backends/python/configuration.schema.json)
applies to the configuration inside that wrapper. Node instances in a saved
workflow store explicit overrides instead of the full tree. Check the
effective tree against the schema advertised by discovery.

## Dashboard presentation

The [dashboard schema](dashboard-v1.schema.json) validates the optional dashboard extension under `workflow.extensions`. See its [generated reference](reference/dashboard-v1.schema.md). Its [example](examples/dashboard-v1.json) saves two named views, the default view, and ordered panels with optional grid positions. An image or CSV plot refers to a run artifact by producer path and artifact name. A CSV plot also names its X and Y columns.

## Reference pages

[reference/](reference) holds one page per schema, generated from the schemas by [generate-reference.sh](generate-reference.sh): edit the schemas, never the pages. A shared definition is shown in full on every page that uses it, so the page of [common.schema.json](common.schema.json) lists only the schema's title and description.

Nested fields sit in collapsible blocks. A link to a field works in a local Markdown preview, such as VS Code's, once the blocks around the field are expanded; on GitHub, expand the blocks and use the link icon GitHub shows beside each heading.

The pre-commit hook regenerates the pages when a commit changes a schema, and CI fails when they do not match the schemas. The hook skips regeneration, with a warning, when the generator is not installed. To install it and regenerate by hand:

```sh
python3 -m venv .ai/orchestrator-venv
.ai/orchestrator-venv/bin/pip install -r schemas/requirements.txt
schemas/generate-reference.sh
```

The script uses `generate-schema-doc` from `PATH` when available, else the one in `.ai/orchestrator-venv`.
