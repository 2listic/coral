---
title: Integrate a workflow service
description: Publish capabilities, validate workflow documents and connect an independent backend to Coral.
---

## Decide what your service provides

The editor consumes registry data and optional operations published by the
active service. Your backend owns execution, data access, configuration
persistence and scheduling. Register stable scoped types, named ports and
compatible schemas. Publish only supported operations. A minimal service
can start with discovery and stop there until execution is implemented.

| Phase               | Implement                                                                                                                           | Acceptance check                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Discover            | `describe` reports backend identity, operation names, registry and applicable revisions.                                            | The palette shows defined types and explains unavailable targets.         |
| Configure           | Publish editable settings and require the current configuration revision when changing them.                                        | A valid update refreshes discovery. A stale revision yields a diagnostic. |
| Validate            | Resolve the named endpoints and resources against the active registry without starting the run.                                     | A bad connection or required input fails cleanly.                         |
| Submit and observe  | Store the validated workflow snapshot, return a run ID and expose stage states. Support duplicate-request recovery where specified. | A second client can reconnect without launching another run.              |
| Provide results     | List artifacts and log pages. Serve artifact bytes with the declared run, producer, name and revision.                              | Open or download both outputs from a run with multiple stages.            |
| Support collections | Resolve workflow locations, support read and write as advertised and enforce expected revisions.                                    | A conflicting write preserves the user's draft in the editor.             |

For a desktop subprocess service, `backend exchange` reads one JSON request from stdin
and writes one structured response to stdout. Send diagnostics from the process itself
to stderr. Use the [workflow contract](/platform/reference/workflow-contract/)
and [installation integration guide](/platform/reference/backend-integration/)
for envelope, registry and request details. The [schemas](/platform/reference/schemas/)
are the machine-readable source for these fields.

## Check compatibility before shipping

Test discovery with a small independent registry. Save and reopen a graph
that uses only those types. Include a complete run and a rejected run, then
reconnect with a fresh process. Test dropped or unknown types, optional
operations, per-resource limits, conflicting revisions and linked data
availability where your service supports them. Run the protocol fixtures
with `node --test test_files/protocol-mock/*.test.cjs` as a reference check
for the mock.

Treat reusable and typed child graphs as part of the scope model. Connect
across a boundary through its declared ports and preserve the identities
of nodes and ports already used by saved graphs. A backend can publish a
native format adapter provided the editor receives the canonical documents
and discovery data it expects.

## Connect a discovery-only service

From the repository root, try the [minimal service](https://github.com/2listic/coral/tree/main/examples/manual/discovery).
It publishes one node type and leaves run controls unavailable.

```sh
printf '%s\n' '{"version":1,"operation":"describe"}' |
  node examples/manual/discovery/backend.cjs exchange
printf '%s\n' '{"version":1,"operation":"validate"}' |
  node examples/manual/discovery/backend.cjs exchange
```

The first reply echoes `version: 1` and `operation: "describe"`. The result
contains a `__backend` header with `operations: ["describe"]`, the registry
digest and an empty configuration digest, plus the `sample::Inspect` type.
The second reply echoes `operation: "validate"` and contains an
`unsupported_operation` diagnostic. Set **Backend command** to the absolute
Node command followed by the example script in a JSON array, leave the file
field empty and check the palette.

For execution, use the [JavaScript protocol mock](/platform/reference/protocol-mock/)
and its two-stage graph as a runnable reference. Follow a discovery with
`validate` and `submit` for the same graph and digests, then use the returned
run ID to read status and results. Add capabilities only when the backend
handles each advertised request.
