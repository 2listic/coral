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

Call `describe_coral_actions` to see which v1 operations the active backend
advertises and which read actions the desktop publishes. MCP clients can also
read `coral://actions/v1`. When connected to the desktop, call
`read_desktop_action` with `dashboard_state` to read the current dashboard.
The [action reference](../action-reference/) lists the contract operations,
capabilities observed in the reference fixtures, and tools in each server mode.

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
