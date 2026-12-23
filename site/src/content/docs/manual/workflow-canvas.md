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

## Create a node from a port

Drag an output to empty space on the canvas. With a single compatible choice,
Coral creates and connects the node immediately. With several choices, select
a **Node type** in **Create Connected Node**, adjust the name if needed, and
click **Create**.

The [port tutorial](/platform/tutorials/#create-connected-node) connects
**Generate mesh** to **Solve flow**. The [run tutorial](/platform/tutorials/#run-workflow)
validates and submits the same graph. These examples use a test backend that
simulates the solver and its results.

## Work with the canvas

- Search by name and inspect the port types in the node details. The palette reflects the current workflow level and its registry.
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

## Exercise with a local mock service

Set up the [protocol mock](/platform/reference/protocol-mock/) as the active
workflow service. Run `npm ci` in the checkout, then set **Backend command**
to a JSON array with the absolute Node executable and the absolute path to
`test_files/protocol-mock/backend.cjs`. For a disposable run store, use a
separate test profile. The mock guide describes its profile format.

1. With an empty canvas, open the Nodes panel and place **int**, another
   **int**, and a string literal. Drag the string output onto the second
   int's value input. Check that the editor leaves the input disconnected.
2. Connect the first int’s output to that input. Set its value to 42 and
   check that the connection occupies the second node’s value input.
3. Save the graph to a new file, reopen it with the same service and check
   the connection and saved value. Validate the reopened graph.
4. For a run with files, open the mock’s `example-workflow.json`, whose
   writer emits `42\n`. Run it and inspect `receipt.txt`. Change the reader’s
   expected bytes to `43\n`, run again and find the reader’s diagnostic.
   Restore the expectation and verify that the next run succeeds.

Watch the [authoring tutorial](/platform/tutorials/?scope=all#build-typed-workflow).
