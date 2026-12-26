---
title: Reuse and save workflows
description: Group nodes, expose ports, choose linked or embedded workflows and move graphs between installations.
---

## Organize a graph by responsibility

| Form              | Use it for                                                             | Check after editing                                                                                  |
| ----------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Group             | Separate a set of connected nodes into a child canvas.                 | Every value needed by a consumer outside the group crosses an exposed port.                          |
| Embedded workflow | Store a reusable workflow with its enclosing document.                 | Reopening the exported document preserves the child definition and settings.                         |
| Linked workflow   | Reuse a workflow saved in a separate file.                             | The linked file resolves from the parent and its profile is available on the receiving installation. |
| Delegated stage   | Ask the service to run a child graph or runtime with its own registry. | The target can resolve the child types and the declared input and output bindings.                   |

Select nodes and use the context menu to group them. Enter the child canvas. Expose a port that the parent should control and return to the parent to connect it. An exposed port can be unwired on the parent. Wire it before validation when the underlying input is required. Existing internal and external wires share the connection limits of the underlying endpoint. When exploding a group, review the restored edges and published interfaces before running.

Use **Linked workflows → Link from file** to reference a reusable workflow. **Embed a copy** creates an editable embedded definition. **New linked workflow** creates a child document directly when the action is available. If a separate editor updated linked files, reload them and review the parent connections. Linked paths, profiles and run artifacts have different lifetimes.

For external and embedded backend settings, see [configuration and profiles](/manual/platform/configuration/#reopen-and-move-a-workflow).

## Test and reuse a group from one file

In Coral Desktop, put the group and its test inputs on the root canvas. Select the embedded group and choose **Linked workflows → Save with selected subnetwork as linked interface**. Opening the file directly restores the entire graph, including the test inputs. Using **Link from file** in a parent workflow exposes only the selected group and its ports.

Use **Clear linked interface and save** to return to automatic selection. A file containing just one group exposes that group automatically. Use **Export selected subnetwork** when you want a separate file containing only the group.

## Choose a save or export action

| Action                                         | Use                                                                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Save**                                       | Update the current writable workflow.                                                                                                             |
| **Download Graph**                             | Export a copy for another user or a different installation.                                                                                       |
| **Export with backend configuration**          | Send the graph and its backend configuration when the recipient needs the same setup. Review machine-specific paths and connection details first. |
| **Import Remote Graph**, **Save Remote Graph** | Work with a collection provided by the active workflow service.                                                                                   |
| **Save Project**, **Load Projects**            | Store or open a project through Coral Remote Server.                                                                                              |

An imported graph carries the definitions it used to describe its interface. A live registry determines whether those operations can run on this installation. When a named type is unavailable, install the matching plugin or update the graph and verify its saved interface.

Before handing off a workflow, include its linked files, required data, compatible versions and a start command. Reopen it from a different directory and validate it with the receiving profile. If a shared save reports a revision conflict, retain the draft, reload the current version and reconcile the edits before saving again.
