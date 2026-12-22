---
title: Find and connect nodes
description: Use the Nodes panel to add operations and connect compatible ports.
---

## Keep the Nodes panel open

Move the pointer over the rail on the left of the workflow editor to open the
Nodes panel. Use the menu button at the top to pin the panel while you work on
the canvas. Click the button again and move away to collapse the panel.

![The pinned Nodes panel displays a search field and the available node types.](snapshot:nodes-panel-pinned)

## Connect two nodes

Drag two nodes from the palette onto the canvas. Drag from an output port of
the first node to a compatible input port of the second. The line between them
shows how a value passes from one operation to the next.

![A connection runs from the output on the right of the first node to the input on the left of the second.](snapshot:connected-ports)

The active backend supplies the palette and port types. Check that the input
accepts the source output type before connecting the nodes.

## Work with the canvas

- Search by name and inspect the port types in the node details. The palette reflects the current workflow level and its registry.
- Drag an output onto empty canvas space to see compatible operations where the editor offers suggestions. Select the expected type or overload before connecting the next step.
- For an elementary value, edit its free input or set a local default in the gear. An incoming edge supplies the value while connected. For a selection input, the source must offer choices that the destination accepts.
- A port can limit its number of connections. To diagnose a refused connection, inspect the direction, type, scope and remaining capacity of each endpoint.
- Use **Layout** to arrange the graph. Use **Undo** and **Redo** to review editing changes. Save before sharing or submitting a workflow.

When several overloads share a node label, inspect the variants and select the intended signature where the connection does not identify it uniquely. Check the resolved ports before filling node settings. The [overloaded node reference](/platform/reference/unified-node/) describes how the editor narrows candidate signatures.

See [groups and reusable workflows](/manual/platform/reuse/) when a graph becomes large.

## Find a placed node and undo a change

Use **Ctrl+F** or **Command+F** to search the current canvas. Use **Enter** to
move to the next matching node, **Shift+Enter** for the previous one and
**Escape** to close the search. Use the Nodes panel search to find a type
that has yet to be placed.

In the graph editor, use **Ctrl+Z** or **Command+Z** to undo and the same
shortcut with **Shift** to redo. **Ctrl+Y** is also available for redo.
Text editors keep their own history while they have focus. If a modal
has its own history, use the actions in that modal.
