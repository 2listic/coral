---
title: Set up the desktop editor
description: Install Coral, connect a workflow service and verify what it supports.
---

## Install and choose a first exercise

Use a package from [Coral Releases](https://github.com/2listic/coral/releases) that matches your OS and architecture. Check the release notes for available packages. The [installation guide](/platform/installation/) covers packaged and source builds. Building from source needs Git, Node.js and the project dependencies. Use the Node version from the checkout's CI configuration if you build the application.

Start without a workflow to learn the canvas. For a solver-free developer exercise, use the [JavaScript protocol mock](/platform/reference/protocol-mock/). It is a fixture for testing editor and service behavior. For a real local workflow, begin with [thermal inspection](/manual/backend/thermal-dashboard/).

## Select a backend directory

If **Settings → Frontend Settings** offers **Select backend…**, choose the folder containing `bin/coral-backend` (`bin/coral-backend.exe` on Windows). Select the folder above `bin/`. Check the **Backend command** it fills in, click **Save** and look for a known node in the palette. The launcher prepares the environment and dependencies.

The selector is optional. If the button or launcher is absent, use the launch command supplied by the backend author. Enter only the command and its arguments. The desktop appends `exchange` and sends a `describe` request when you save.

For the [Python orchestrator](/manual/backend/profiles/#install-the-python-orchestrator), check the first-run requirements before saving. For other packages, see **Select a backend in Coral** in the [backend integration guide](/platform/reference/backend-integration/).

## Choose and verify a workflow service

1. Open **Settings → Frontend Settings**. Choose **Local command** and set **Backend command** to a JSON array with one string per argument and an absolute executable path as the first entry. For example, with the Coral backend enter `["/opt/coral/venv/bin/python", "/opt/coral/backend/orchestrator"]`, replacing both paths with those on your machine.
2. Select a backend configuration file if discovery offers that option. Keep the installation's connection details separate from the graph you plan to share.
3. Save and wait for the palette to refresh. Search for a type you expect to see. Partial discovery can leave other node types available while reporting a missing target.
4. Open **Backend Settings** if the service advertises `configure`. Use [configuration and profiles](/manual/platform/configuration/) to choose where changes are saved. Use a placed node’s gear for settings on that instance.

To try a different service, use the same **Backend** selector in **Frontend Settings**. **Browser mock** loads a sample workflow with synthetic results. **Local Python** uses HTTP on `127.0.0.1` and **Remote Python** takes an HTTPS exchange URL. For Python, enter the bridge origin and session token, select **Connect**, and confirm the switch if prompted. Save your graph first. Switching clears the current graph and run list. The next desktop launch uses the local command again.

| Settings  | Examples                                                                                        | Scope                                           |
| --------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Frontend  | Theme, notification durations, preview refresh, viewer URL, workflow directory, backend command | The current desktop profile                     |
| Backend   | Installed executables, hosts, plugin selection and workspace defaults                           | The selected backend file or the open workflow  |
| Node      | Solver arguments, file bindings or parameter values                                             | This instance in the workflow                   |
| Dashboard | Panel layout, selected controls and result references                                           | The saved presentation and per-run input values |

An installation can expose a graph even when it cannot submit it. Check the available Run actions and the node diagnostics before relying on a particular operation.

See the [complete frontend settings reference](/manual/reference/frontend-settings/) for defaults, allowed values and an importable example.

## Diagnose the first connection

If there is no registry, check the command with the backend's own discovery or registration procedure and inspect stderr. If the editor connects with one profile but rejects another, check that the profile belongs to that service, its configured paths exist, and the user launching Coral can access them. A different registry can expose different versions of the same operation. Resolve missing types before opening a run for editing.

Next, [wire your first nodes](/manual/workflow-canvas/) and [check the save and run cycle](/manual/platform/runs/).

## Try the browser preview where available

On a site build with **Live demo**, use **Examples** to load a sample graph.
The sample analysis reports simulated run states. The ImmersX Coupled
Poisson exercise checks graph structure only. Look for its validation-only
label before expecting numerical results. Use the desktop for procedures
that depend on native dialogs or installed services. If your deployment
offers a real browser connector, follow its setup instructions and verify
the active backend before submitting.
