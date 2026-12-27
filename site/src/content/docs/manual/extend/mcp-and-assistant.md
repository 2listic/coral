---
title: Connect MCP clients to Coral
description: Configure standalone and desktop clients, discover actions and review writes.
---

## Choose the connection

| Mode                    | Transport                                                                | Use                                                                                               |
| ----------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Standalone Platform     | stdio                                                                    | Compose or validate a saved document using an explicit service command or HTTP backend            |
| Desktop Platform        | Streamable HTTP on loopback                                              | Inspect or edit the open canvas and use eligible desktop actions                                  |
| Integrated AI Assistant | In-process                                                               | Ask for a proposal with the selected Pi profile. See [AI Assistant](/manual/platform/assistant/). |

### Current connections

![Desktop and standalone routes to the editor and backend.](../../../../assets/mcp-current.svg)

For the open canvas, use the desktop `/mcp` endpoint. The editor supplies
the active session and backend profile. The integrated assistant uses the
same editor session in process and works with the HTTP listener turned off.

A client that launches `server.mjs` over stdio chooses one destination.
Use `--backend` or `--backend-url` to work without the frontend. To attach to
a running desktop instead, start Coral with `CORAL_MCP_SOCKET` set to a
private socket path and pass that path to `--desktop-socket`.

## Desktop settings

1. In **Settings → Frontend Settings**, check **Enable MCP**. Coral enables
   MCP by default when there is no settings file. If an existing file omits
   **Enable MCP**, the listener stays off until you enable it and save.
2. Check **MCP port** (38123 by default) and save. Use a free port if needed.
   Workflow and backend configuration tools share the authenticated endpoint
   at `http://127.0.0.1:38123/mcp`.
3. Use **Copy Codex configuration** for your local client. The generated
   configuration contains a bearer credential. Keep it private. After a
   port change, copy the configuration again. Switch to a free port if the
   desktop reports that the existing port is in use.

Coral shows a notice when the endpoint first starts. Anyone with the token
on your machine can modify settings and run workflows with your backend
permissions. Use the numeric address `127.0.0.1` and the displayed port.
Requests using `localhost` or sending an Origin header receive HTTP 403.

Stop the listener by turning off **Enable MCP** and saving. The
[frontend reference](/manual/reference/frontend-settings/) lists defaults and
accepted values.

## Standalone with the protocol mock

From the same Coral checkout, install Node.js 22.18 or newer, run `npm ci`
and `npm run build:mcp`, then register it with a local MCP client. For Codex
CLI, run this from the repository root.

```sh
codex mcp add coral-workflow -- "$(command -v node)" \
  "$PWD/dist-electron/tools/workflow-mcp/server.mjs" \
  --backend "$(command -v node)" \
  --backend-arg "$PWD/backends/mock/src/backend.cjs"
```

For another configurable service pass `--configuration` with the profile
path. For HTTP set `--backend-url` and supply the token through
`CORAL_BACKEND_TOKEN`. For [coral-serve](/manual/platform/coral-serve/#connect-another-client), pass the printed allowed origin with `--backend-origin`.
See the [workflow MCP procedures](/platform/reference/workflow-mcp/) for
client migration, administration and runnable workflows.

## Inspect, preview and check a revision

Read the `coral://actions/v1` resource to find currently available actions.
Use `tools/list` for argument schemas and `describe_service` for backend
capabilities. With `coverage: "partial"`, an omitted tool may still be
available. With `coverage: "complete"`, the catalog lists available actions
in the current context. Use the advertised operations and obtain each
prerequisite from its named tool and result path. Refresh after changing
editor or backend state.

On a disposable open graph, call `get_active_workflow` and keep its revision.
Open the root canvas and close any parameter editor. Pass that revision and
a small batch of edits to `preview_active_workflow_graph`. Review the changes
and the optional preflight before using `apply_active_workflow` with the
returned candidate and revision. The apply is one undo step. Modify the
canvas from the UI and try to apply the original preview. A stale revision
must be rejected. Read and preview again with the current document.

For configuration administration, read the current `configuration_digest`
and, on desktop, the `configuration_revision`. Preview before applying and
inspect the destination. If the reply has `save_required: true`, save the
workflow to retain the change. Use [the action reference](/manual/extend/action-reference/)
and [configuration guide](/manual/platform/configuration/) for operations
and persistence.

## Export a recorded run

Select the Python orchestrator. Check `tools/list` for `export_run_bash`
and `describe_service` for the matching operation. The backend decides
whether a recorded run can be exported.

Copy the ID of a successful run from the job table or submission result.
Replace the example ID and call `export_run_bash` with these arguments.

```json
{ "run_id": "run-0123456789abcdef0123456789abcdef" }
```

Check that `structuredContent.run_id` matches the request. Save the decoded
`structuredContent.script` string as `replay.sh`. Export leaves the canvas
and run history unchanged. [Review the script](/manual/backend/execution/#export-a-replay-script)
before sharing it or running it.

## Import a workflow from source

Check `describe_service` for `import_workflow_source` and the matching
`source_language:<id>` feature. Send the original text as `source` with
the advertised `language`. The backend translates the source into a draft.
Review the draft before applying it. The Python orchestrator accepts a
subset of Bash and supports Python with the appropriate coral-python plugin.
A replay script may contain shell constructs outside the supported subset.
See the [source examples](/platform/reference/workflow-mcp/#import-workflow-source)
and the [desktop MCP tutorial](/platform/tutorials/?scope=all#connect-desktop-mcp).

## From a candidate to a registered node

1. Call `describe_service` to read the operations, features and configuration
   digest from the backend's `describe` response. Try `search_nodes` first
   to reuse a registered type.
2. If the backend advertises candidate discovery, call `discover_nodes`
   with that digest. Pass the returned scope, selected candidate IDs and
   original digest to `inspect_discovered_nodes`. Review the instructions
   and compare the complete draft with the active configuration.
3. When the backend advertises `configure_validation`, use
   `check_backend_configuration` with `validate_only: true`. This asks the
   backend to check the draft without saving it. The protocol mock also supports this check.
4. After approval, pass the draft, original digest and any desktop
   configuration revision to `apply_backend_configuration`. This calls
   `configure`. Use the type IDs in the refreshed registry to add nodes.
   If the profile changed during review, start again with `describe_service`.
