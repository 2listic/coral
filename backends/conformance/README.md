# Workflow v1 conformance

The suite checks the [published contract](../../schemas/workflow-contract-v1.md)
through JSON documents and public exchanges. It runs the JavaScript
mock alongside the Python or Node.js orchestrator. Node and the browser exercise the same mock
dispatcher. The browser profile uses an in-memory store and a simulated clock.
The portable suite repeats the mock and orchestrator scenarios through
`tools/coral-serve/coral-serve` on ephemeral loopback ports. Each HTTP fixture
first compares the complete discovery reply with the direct command.
Each exchange starts a new process against a disposable profile.

## Run the portable checks

Use Node 22 and an active Python virtual environment from the repository root.

```sh
npm ci --ignore-scripts
python -m pip install -r backends/python/requirements.txt
npm run test:conformance
npm run test:conformance:node
```

Set `PYTHON` to choose another interpreter. No desktop or solver is required.
A skipped scenario identifies a capability absent from that profile. A declared
operation must complete a successful exchange. The runner validates requests,
responses and diagnostics against JSON Schema 2020-12 with Ajv.

| Contract area                              | Checks                                                                                                                                                                                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Published documents](schemas.test.cjs)    | Accepted and rejected instances for each root and named definition, required fields and example documents. Unassigned schemas, definitions and examples fail the inventory checks.                                                 |
| [Discovery](discovery.test.cjs)            | Default profile, selected configuration file, temporary workflow override, isolation, malformed requests and unsupported versions.                                                                                                 |
| [Operations](scenarios/capabilities.cjs)   | The operations reported by discovery, including configuration, workflow and parameter revisions, file previews, migration, controls, replay, logs, output listings and artifact continuations.                                     |
| [Graphs and runs](scenarios/scenarios.cjs) | Declared settings, validation without saving, scope, endpoint direction and capacity, missing bindings, unsupported conditions, cycles, nested paths, stale settings, consent, idempotency, connected values and status revisions. |
| [Wire format](client.cjs)                  | Required request and response members, unknown fields, mutually exclusive success and failure, and malformed variants of real exchanges.                                                                                           |

## Replay provenance

OPS-01 checks that a replay gets a new run ID and leaves the original
status and artifact unchanged. When a replay or status response includes
`source_run_id`, it must identify the original run. The Node mock and Python
fixtures set `requireReplaySource` to check that both responses include it.
The Node mock returns deterministic bytes. The Python fixture emits different
bytes with the same program and recorded inputs. The latter also rejects the
original artifact revision when used to read the replay's output.

## Run controls

The [active run scenarios](scenarios/controls.cjs) use two stages connected by a dependency.
CTRL-01 pauses during the first stage, waits for the pause to take effect,
checks that the second stage stays queued, then resumes the same run.
CTRL-02 requests cancellation during the first stage and checks that a later
resume cannot change the outcome. Both scenarios reconnect by run ID and
check revisions and terminal stability.

## Run the delegated adapter checks

The orchestrator delegates requests to each child through its own
v1 `exchange` command. Supply builds with named ports and v1 support for
coral-cpp with the deal.II plugin and coral-python with the math plugin.
The temporary profiles select these plugins through `CORAL_PLUGIN` and
`CORAL_PLUGINS` respectively.

```sh
export PYTHON="$(command -v python3)"
export CORAL_CPP_BINARY=/path/to/sdk/bin/Release/coral-cpp
export CORAL_DEALII_PLUGIN=/path/to/libcoral_backend_dealii.so
export CORAL_PYTHON_BINARY=/path/to/coral-python/.venv/bin/coral
npm run test:conformance:adapters
```

To test only the C++ installation, set the two C++ paths above and run
`CORAL_ADAPTER=coral-cpp npm run test:conformance:adapters`. Use
`CORAL_ADAPTER=coral-python` to test only Python. An unknown profile or
missing path for the selected profile fails the suite.

This command repeats the shared service scenarios on each configured profile.
Four additional [scope cases](adapters/adapters.cjs) per profile exercise the delegated
registry. SCOPE-01 builds a workflow from discovered signatures, validates it,
submits it, reconnects by run ID and checks logical paths and terminal states.
SCOPE-02 checks that both validation and submission reject incompatible child
types. SCOPE-03 checks that a primitive in the child registry exposes a typed
`value` input bound to `["value"]` and a matching `result` output. It uses
`unsigned int` for coral-cpp and `int` for coral-python.

| Scope        | Accepted connection                               | Rejected connection     |
| ------------ | ------------------------------------------------- | ----------------------- |
| coral-cpp    | `std::string` to the file name of `std::ofstream` | `int` to `double`       |
| coral-python | `int` to the `float` input of `print_number`      | `str` to the same input |

An unavailable requested adapter fails the check. The portable CI command
runs independently of these optional installations. UI behavior, solver
accuracy and visual rendering belong to separate integration tests.

## Test the current C++ SDK

The [C++ integration job](coral-cpp/README.md) runs the port, MCP and
delegated adapter checks against a separate checkout of coral-cpp. Pull
requests that change the submodule test the proposed revision. All other
runs test upstream `main`.

## Add a service profile

Register the shared scenarios with a fresh `exchange(request)` function that
returns a decoded response, required operations and fixture data. Use a
disposable workspace because the scenarios submit work and exercise writes.
The default graph requires an `int` node with a `value` input and a `result`
output. A profile can provide a clock through `advance()` and an artifact
workflow through `artifactGraph()`. Keep service-specific setup in the
profile and observable assertions in the shared scenarios.

For a service advertising run controls, the `controls` profile supplies a
`controlStage` type with `After` and `Completed` dependency ports. Keep the
first stage running until `releaseStage()` or cancellation. The stepped mock
advances on status requests and needs no release hook.
