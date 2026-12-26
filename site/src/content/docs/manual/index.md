---
title: Coral user manual
description: Follow a workflow from the editor to execution and results, or integrate a runtime, viewer, project server or backend.
---

## Start with a workflow

[Try the browser demo](/manual/platform/browser/) to connect two outputs and
run a dashboard with simulated data. For your first real calculation,
[install Coral Desktop](/platform/installation/) and [build a thermal
inspection dashboard](/manual/backend/thermal-dashboard/). Start with a scan
and check the measured areas, CSV profile and image overlay.

## Scientific computing on a cluster

[From a laptop to a cluster](/manual/backend/scientific-computing/) follows
one solver from a small local case to an MPI job under Slurm. Keep the
orchestrator on your workstation and inspect the solution on a GPU server
sharing the compute nodes’ scratch directory.

## Find a task

- **Run a workflow** · [Use a dashboard](/manual/platform/dashboards/), [validate and submit](/manual/platform/runs/) or [recover a run](/manual/platform/runs/#recover-or-compare).
- **Build a workflow** · [Connect nodes](/manual/workflow-canvas/), [reuse a subnetwork](/manual/platform/reuse/) and [connect stages](/platform/guides/pipelines/).
- **Connect a backend** · [Choose a service](/manual/platform/setup/), [save a profile](/manual/platform/configuration/) or [start a local bridge with Compose](/manual/backend/profiles/#run-the-python-backend-with-docker-compose).
- **Run your code** · [Register an executable](/platform/guides/run-executable-local/), [pass files](/manual/backend/files-and-parameters/) or [choose a scientific example](/manual/backend/scientific-workflows/).
- **Inspect and share** · [Inspect results](/manual/platform/results-and-sharing/), [open VTK datasets](/manual/components/visualizer/) or [share a project](/manual/components/remote-server/).
- **Automate and extend** · [Set up Pi](/manual/platform/assistant/), [connect MCP](/manual/extend/mcp-and-assistant/) or [implement a backend](/manual/extend/backend-contract/).

## How the components fit together

**Coral Platform** is the editor and dashboard player. The active workflow service publishes the available operations and tells Coral which types and ports to put in the palette. The same editor can connect to different services.

**The Coral execution backend** is the Python orchestrator in the Coral repository.
It runs standalone executables **locally or on remote hosts over SSH**.
For each stage, it can launch the program directly or submit a job to **Slurm**.
Both options support **serial execution and parallel execution with MPI**.
Programs can exchange data through command-line arguments and files without a runtime plugin.

The orchestrator can also delegate graphs to **Coral C++** and **Coral Python**.
These runtimes expose typed operations from scientific libraries.

**Coral Visualizer** opens scientific datasets and fields. **Coral Remote Server** manages accounts and shared projects. Compute jobs use the selected workflow service and its execution targets. A project server is optional for local authoring.

## Use the edition that matches your installation

This manual is built from the corresponding Coral source tree. The downloadable PDF carries the source revision. Sidebars and screenshots describe the desktop editor at that revision. Consult the release assets for your operating system and check the backend, plugin and viewer versions as a set. An action can be absent or disabled if the active backend omits its capability or the current view cannot perform it.

The [reference and troubleshooting section](/manual/reference/troubleshooting/) provides links to specifications, version-dependent options and diagnostic procedures. The [video tutorials](/platform/tutorials/) demonstrate individual editor tasks.
