---
title: Use MCP and the workflow assistant
description: Connect a local client, inspect the active workflow and review proposed edits.
---

## Connect a client to Coral Platform MCP

In the desktop app, open **Frontend Settings**, enable MCP servers and save.
Use the generated configuration for the client you trust to inspect or edit
workflows. The platform endpoint can describe the active service and operate
on workflows exposed by the current desktop session. On a configured
installation, a separate backend MCP can expose backend administration.
Check which endpoints are running before relying on a particular tool.

Start with reading or validating a representative saved graph. In a live
session, a tool that replaces the current canvas uses the current workflow
revision. If it reports a conflict, read the current canvas again and check
which changes to reapply. Use the editor history to review the resulting
edit. Keep generated credentials in the client configuration and share only
non-secret settings in issue reports or examples.

For unattended local work with a selected backend, install the standalone
stdio MCP from the [MCP guide](https://github.com/2listic/coral/tree/main/tools/workflow-mcp).
The guide covers starting a separate administration service and registering
an executable for a configurable backend.

## Discover available actions

A listed tool is usable in the editor state at the time of the read once you
meet its prerequisites. With `"coverage": "partial"`, an omitted tool may
still be available. With `"coverage": "complete"`, the catalog lists every
tool available in that context. The desktop checks the current editor state
and revision again when you invoke a save.

Read `coral://actions/v1` on the Coral endpoint you are using. The standalone,
desktop, assistant and administration endpoints each publish their own catalog.
Refresh it when the backend or editor state changes. Third-party companion
servers manage their own discovery.

Call `describe_service` for backend capabilities and use `tools/list` for
argument schemas. When an entry lists `operations`, choose one of those
values. For instance, `control_workflow_run` offers `pause` only if the
backend advertises it.

Follow each prerequisite's `from.tool` and `from.path` to obtain the named
argument. For `save_active_workflow`, read `revision` from `get_active_workflow`.
For `step_active_history`, use the prerequisite whose `when.scope` matches
the graph or dashboard history you want to change. Call the named tool
with the resulting arguments.

Pi reads the resource for each request and receives only entries for its
enabled tools. The [action reference](../action-reference/) lists the contract
operations, discovered tool descriptions, and server modes.

## Use the AI Assistant in the editor

Check the **Pi profile** shown by the desktop and use **Reload Pi profile**
after changing the local Pi configuration. Provider credentials and model
configuration are read from Pi. The app shows profile status and exposes an
assistant inside the Nodes panel. A dashboard displays an assistant only
when its author places an **AI Assistant** item there.

Ask the assistant to make a bounded change to a representative workflow.
Review the proposed graph or dashboard edits before applying them. Check
the new nodes and bindings, validate, and run a small case. Some service
configuration operations can save an executable registration before a
canvas proposal is reviewed. Inspect the backend settings when the request
includes an installation change.

The current embedded UI provides chat and proposal review. Session and model
management commands from the Pi terminal interface are outside this edition
of the desktop interface. Consult the profile status, the service diagnostics
and the chosen provider when investigating a failed prompt.
