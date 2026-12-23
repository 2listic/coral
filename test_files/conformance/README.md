# Workflow v1 conformance

The suite checks the [published contract](../../schemas/workflow-contract-v1.md)
through JSON documents and public exchanges. The JavaScript mock runs in a fresh Node process
for each CLI request against a disposable profile.

## Run the portable checks

Use Node 22 from the repository root.

```sh
npm ci --ignore-scripts
npm run test:conformance
```

A skipped scenario identifies a capability absent from that profile. A declared
operation must complete a successful exchange. The runner validates requests,
responses and diagnostics against JSON Schema 2020-12 with Ajv.

| Contract area                           | Checks                                                                                                                                                                                                                             |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Published documents](schemas.test.cjs) | Accepted and rejected instances for each root and named definition, required fields and example documents. Unassigned schemas, definitions and examples fail the inventory checks.                                                 |
| [Discovery](discovery.test.cjs)         | Default profile, selected configuration file, temporary workflow override, isolation, malformed requests and unsupported versions.                                                                                                 |
| [Operations](capabilities.cjs)          | The operations reported by discovery, including configuration, workflow and parameter revisions, file previews, migration, controls, replay, logs, output listings and artifact continuations.                                     |
| [Graphs and runs](scenarios.cjs)        | Declared settings, validation without saving, scope, endpoint direction and capacity, missing bindings, unsupported conditions, cycles, nested paths, stale settings, consent, idempotency, connected values and status revisions. |
| [Wire format](client.cjs)               | Required request and response members, unknown fields, mutually exclusive success and failure, and malformed variants of real exchanges.                                                                                           |

## Run controls

The [active run scenarios](controls.cjs) use two stages connected by a dependency.
CTRL-01 pauses during the first stage, waits for the pause to take effect,
checks that the second stage stays queued, then resumes the same run.
CTRL-02 requests cancellation during the first stage and checks that a later
resume cannot change the outcome. Both scenarios reconnect by run ID and
check revisions and terminal stability.

## Add a service profile

Register the shared scenarios with a fresh `exchange(request)` function that
returns a decoded response, required operations and fixture data. Use a
disposable workspace because the scenarios submit work and exercise writes.
The default graph requires an `int` node with a `value` input and a `self`
output. A profile can provide a clock through `advance()` and an artifact
workflow through `artifactGraph()`. Keep service-specific setup in the
profile and observable assertions in the shared scenarios.

For a service advertising run controls, the `controls` profile supplies a
`controlStage` type with `After` and `Completed` dependency ports. Keep the
first stage running until `releaseStage()` or cancellation. The stepped mock
advances on status requests and needs no release hook.
