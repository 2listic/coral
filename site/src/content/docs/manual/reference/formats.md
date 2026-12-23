---
title: File formats and validation
description: Find the schema for a workflow, a registry, settings or a service request.
---

| Document                     | Schema or source                                                                                      | What else to verify                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Electron preferences         | [Frontend settings](/manual/reference/frontend-settings/)                                             | Launch arrays, paths, URLs, ranges and keyboard conflicts in the desktop                              |
| Profile wrapper              | [Backend settings](https://github.com/2listic/coral/blob/main/schemas/backend-settings.schema.json)   | Backend and plugin identity, association and destination                                              |
| Coral profile contents       | [Orchestrator settings](/manual/reference/orchestrator-settings/)                                     | Host references, argument placeholders, available programs and directories                            |
| Effective tree               | [ParameterTree](https://github.com/2listic/coral/blob/main/schemas/parameters.schema.json)            | Template plus defaults, overrides and connected values. Apply the schema advertised by discovery.     |
| Saved workflow               | [Workflow v1](https://github.com/2listic/coral/blob/main/schemas/workflow-v1.schema.json)             | Named endpoints, scope, linked profiles and the active registry. A node saves its explicit overrides. |
| Discovery registry           | [Registry](https://github.com/2listic/coral/blob/main/schemas/registry.schema.json)                   | Availability on the current service, stable scope and port identities                                 |
| Dashboard extension          | [Dashboard v1](https://github.com/2listic/coral/blob/main/schemas/dashboard-v1.schema.json)           | Bindings in the open workflow and artifact availability for the selected run                          |
| Service requests and replies | [Execution service](https://github.com/2listic/coral/blob/main/schemas/execution-service.schema.json) | Negotiated operations, digests, revision checks and runtime outcomes                                  |
| Native Coral interchange     | [Native registry, network and execution schemas](/platform/reference/schemas/)                        | Runtime and plugin compatibility before conversion to or from the editor format                       |
| MCP calls and actions        | `tools/list` and `coral://actions/v1`                                                                 | Endpoint, tool arguments, prerequisites and current capabilities                                      |

Read the [schema index with reference pages and examples](/platform/reference/schemas/)
and the [contract](/platform/reference/workflow-contract/) for wire semantics.
Schema validation establishes the shape of the document. Backend preflight
also resolves the graph and checks inputs. Some checks, including successful
execution and the content of generated data, require a run.

The dashboard extension stores the AI Assistant widget’s ID, kind and optional
label. Provider, model and credentials stay in the [Pi profile](/manual/platform/assistant/).
