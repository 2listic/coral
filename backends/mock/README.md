# JavaScript protocol mock

The browser demo and Node use one JavaScript backend. The modules under
`backends/mock/src/mock*.mjs` dispatch requests, validate the graph, plan dependencies
and advance node states. The default CLI profile includes extra fixture
operations for exercising the contract. Select the demo profile to reproduce
the browser's sample analysis and prepared Board A files in Node.

```sh
echo '{"version":1,"operation":"describe"}' | node backends/mock/src/backend.cjs --demo exchange
```

The mock implements both sides of discovery in `backends/mock/src/mockRegistry.mjs`.
Its decoder in `backends/mock/src/mockDecode.mjs` resolves named endpoints directly to
task slots and checks signatures against live definitions. Groups route to
the underlying tasks, while delegated stages have their own scope.
`independence.test.cjs` exercises the CLI with only the mock and public
schemas installed, so a client change cannot silently change its decoder.

The browser keeps runs in memory. Node stores demo runs under
`$XDG_CONFIG_HOME/coral/demo.json.runs` (default `~/.config/coral/demo.json.runs`).
Run `npx vitest run src/lib/demo/mockParity.test.ts` to compare the same
saved workflow, simulated time points, scalar values, CSV and PNG in both hosts.

See [Backend conformance](../conformance/README.md) for shared scenarios. Run the mock-specific tests after installing the npm dependencies.

```sh
node --test backends/mock/tests/*.test.cjs
```

To use this checkout in the Linux or macOS desktop editor, run `npm ci` at the repository root with Node.js 24 on your path. Open **Settings → Frontend Settings → Select backend…**, choose `backends/mock`, and click **Save**. Look for **Model controls** in the palette. The launcher uses the mock modules and the published schemas. The desktop MCP endpoint discovers the mock's capabilities through `describe`.

The tests invoke `backend.cjs --configuration CONFIG_FILE exchange` and validate
its JSON messages against the [protocol schemas](../../schemas/README.md).
The suite requires a successful exchange for every operation in the schema
and checks error cases including stale revisions and incompatible identities.

The fixture uses a profile with `backend.id` set to `mock` and a parameter tree
containing a `Greeting` leaf. The mock advertises `configure` and support for
a configuration file. A first discovery with `backend.cjs exchange` uses
the mock’s default configuration. The mock stores run snapshots beside the fixture profile
and advances the run deterministically when queried. It exercises typed
literal bindings during preparation, checked and produced files, nested CORAL registries, pause and resume,
cancellation, replay and chunked artifact responses without external solvers.

Discovery publishes a schema for the backend profile and a separate schema
for the `mock::Stage` template. A nonempty `Greeting` supplies the stage's
default `message`. An empty `Greeting` is valid for the backend profile, so
discovery keeps the other types available and reports the omitted stage in
`unavailable_targets`. The mock checks a placed stage's effective
configuration during validation and submission, including statically bound values.
Each primitive publishes a `value` input: a connected value replaces its literal.
A saved `mock::Child` stage forwards the child inputs it binds in `inputs`.

The original `backend.cjs -p REGISTRY register` mode copies the registry to
`node_types.json` for the legacy CORAL probe exercised by the editor tests.

## Try function discovery

Use the [single MCP client](../../tools/workflow-mcp/README.md#discover-and-register-nodes) with a disposable profile. Search for `Gain` in scope `math` using `discover_nodes`. Pass its opaque ID to `inspect_discovered_nodes` to prepare a `Functions.Gain` entry for `math::gain`. The mock implements this function internally.

The mock advertises `configure_validation`. Check the draft with `validate_only: true` to obtain diagnostics without writing a profile or creating a lock. Apply the reviewed draft to publish `mock::Gain` in the registry.

## Translate mock source

Call `import_workflow_source` with `language: "mock"`, `source: "value @0"` and `arguments: ["42"]`. The result is a saved workflow with an integer literal. The mock accepts one `value INTEGER` or `value @INDEX` instruction per line. Indices start at zero. Other languages return `unsupported_language`. Importing source never submits the workflow.

## Mock executable

Open [example-workflow.json](examples/example-workflow.json) with this mock as the workflow service.
The first instance writes `42\n` to `signal.csv`. The second checks those exact bytes and
writes `receipt.txt`. Edit the gear on either instance and submit again.
Each setting lives in that node's `configuration`. The backend profile supplies the initial greeting.

| Setting              | Behavior                                                                                                                                             |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wait_ms`            | Minimum time running, 0 to 600000 ms. Status polls advance the fixture. Cancel remains available while waiting.                                      |
| `log_message`        | Text with optional placeholders such as `{start}`, `{end}`, `{label}`, `{iterations}`, `{tolerance}`, `{enabled}`, `{exclusive}` and `{mode}`.       |
| `exit_status`        | 0 succeeds. Values from 1 to 255 fail this instance and block dependent stages.                                                                      |
| `expected_inputs`    | Map input IDs to exact UTF-8 text or `null` to check presence. Unknown IDs fail preflight. Byte mismatches fail at execution.                        |
| `output_ports`       | Map output IDs to UTF-8 text. Set a value to `null` to simulate one missing file. Unspecified outputs get the rendered log line and a newline.       |
| `outcome`            | Choose `success`, `missing_output` or `unavailable` to exercise failure propagation or partial execution.                                            |
| `start`, `end`       | Increasing time window in seconds. The runtime output `Duration` feeds the configurable `mock::Scale` consumer, which applies `factor` and `offset`. |
| `mode`, `run_policy` | Selection fields for `run_when` and simulated reuse on replay.                                                                                       |

The editor uses ordinary text fields for JSON maps. A saved workflow can also carry them as objects.
For example, the reader uses `{"expected_inputs":{"source":"42\n"},"output_ports":{"receipt":"ok\n"}}`.
Declare named File endpoints with `file_inputs` and `file_outputs`. Use the stable `port_id` as the map key.
Aggregate ports use the connected file path. Separate input ports can read the same File
through their own declarations. Each port retains its own byte expectation.
Set `available` and `contents` on a source File to simulate external data.
The shared backend suite uses `mock::Stage`, which uses the same executable engine and
adds named scalar inputs and File aliases. It retains the `message` control used by saved Stage workflows. `mock::Scale` is a fixture utility for consuming
a runtime scalar. The File and Transfer nodes model storage and copying.

## CI acceptance

The same command as above runs these checks without a worker, external data or network access.

| Boundary    | Regression check                                                                                                                                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exchange    | A successful subprocess exchange per operation, then invalid requests and replies derived from each exchange.                                                                                                                    |
| Schemas     | Classify every JSON example in `schemas/examples` and reject a malformed document for every schema, including the shared port definition.                                                                                        |
| Graph       | Compare preflight and submission diagnostics for schema-valid graphs. A refusal must leave no run. Exercise child scopes, logical paths, port families, static file feedback and cycles within each phase and selection domains. |
| Persistence | Race two submissions, competing saves and controls. Reconnect using the original graph. Check terminal snapshots, paged Unicode logs and revision-bound artifact chunks.                                                         |

### Registry compatibility

Run `node --test backends/mock/tests/registry-compatibility.test.cjs` to
check the bundled CORAL registry and the ImmersX browser example. The editor
saves and reopens a disconnected child input, first offline and then with
each registry. The child supplies the type even when the parent advertises
a different one. A separate mock run connects an integer and a named input
File to a group, then checks the bytes of its named output after reopening.

To compare native builds, point the following variables at JSON registry
dumps. Separate multiple paths with the system path delimiter.

```sh
CORAL_DEALII_REGISTRIES=dealii-Debug.json \
CORAL_IMMERSX_REGISTRIES=immersx-Debug.json:immersx-Release.json \
node --test backends/mock/tests/registry-compatibility.test.cjs
```

The test prints each dump's SHA-256 and compares port IDs and declared types
for shared type IDs after conversion with `publicRegistry`. The two Poisson
examples log any explicit mapping of the grid generator or parameter
initializer during native import. The ImmersX dumps also exercise the
disconnected unsigned boundary ID on the Dirichlet overloads.
These checks cover serialization and mock execution. Running the C++ solvers
and editing a remote backend profile require separate integration tests.

### Virtual Human scenarios

[Virtual Human](https://github.com/dealii-X/dealii-X/pull/53) motivates the reduced graph in `stress.test.cjs`. Two time controls feed circulation and lung stages. One systemic trace feeds brain and liver. Lung deformation feeds alveoli. Three producers deliberately publish the same PVD name. Reads select a producer by snapshot path.

The fixture switches between solve and replay using a connected selection. A missing systemic result blocks its consumers while the independent branch completes. An offline solver requires fresh consent after a time edit. The mock reports excluded nodes individually. A separate replay test follows a typed runtime measurement into a consumer.

The mock uses synthetic bytes and advances on status requests. Its solver labels, duration arithmetic, failure switches, scheduling order and file store are fixture choices. Real solver numerics, checksums of scientific data, Slurm reconnect and multi-file viewer resolution require integration tests.
