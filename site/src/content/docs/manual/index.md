---
title: Coral user manual
description: Follow a workflow from the editor to execution and results, or integrate a runtime, viewer, project server or backend.
---

## Choose your starting point

| Your task                                     | Start here                                                                                                                                                                                                           |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open, build or run a workflow                 | [Set up Coral](/manual/platform/setup/) and [find and connect nodes](/manual/workflow-canvas/).                                                                                                                      |
| Run a prepared workflow through a form        | [Use a dashboard](/manual/platform/dashboards/) and [follow a run](/manual/platform/runs/).                                                                                                                          |
| Automate file-based post-processing           | [Build the thermal inspection dashboard](/manual/backend/thermal-dashboard/) with the Coral execution backend.                                                                                                       |
| Use a library, view results or share projects | Open the guide for [Coral C++](/manual/components/cpp/), [Coral Python](/manual/components/python/), [Coral Visualizer](/manual/components/visualizer/) or [Coral Remote Server](/manual/components/remote-server/). |
| Run local programs from the web app           | [Start the Python backend with Docker Compose](/manual/backend/profiles/#run-the-python-backend-with-docker-compose) or [download compose.yaml](/manual/examples/compose.yaml).                                      |
| Install a backend for a user                  | [Connect an installed service](/manual/platform/setup/#select-a-backend-directory) or [install the Python orchestrator](/manual/backend/profiles/#install-the-python-orchestrator).                                  |
| Deploy services on a cluster                  | [Set up SSH and Slurm](/manual/backend/remote-and-hpc/) and [operate the project server](/manual/components/remote-server/).                                                                                         |
| Connect an MCP client or configure Pi         | [Connect MCP clients](/manual/extend/mcp-and-assistant/) and [configure AI Assistant](/manual/platform/assistant/).                                                                                                  |
| Build and distribute a backend                | [Implement a workflow service](/manual/extend/backend-contract/) and [prepare a distribution](/manual/extend/backend-contract/#prepare-a-distribution).                                                              |
| Maintain Coral                                | [Run the development checks](/manual/extend/contributing/).                                                                                                                                                          |

## How the components fit together

**Coral Platform** is the editor and dashboard player. The active workflow service publishes the available operations and tells Coral which types and ports to put in the palette. The same editor can connect to different services.

**The Coral execution backend** is the Python orchestrator in the Coral repository. It can run standalone executables and delegate graphs to **Coral C++** and **Coral Python**. These runtimes expose typed operations from scientific libraries. A standalone executable can participate through arguments and files without a runtime plugin.

**Coral Visualizer** opens scientific datasets and fields. **Coral Remote Server** manages accounts and shared projects. Compute jobs use the selected workflow service and its execution targets. A project server is optional for local authoring.

## Use the edition that matches your installation

This manual is built from the corresponding Coral source tree. The downloadable PDF carries the source revision. Sidebars and screenshots describe the desktop editor at that revision. Consult the release assets for your operating system and check the backend, plugin and viewer versions as a set. An action can be absent or disabled if the active backend omits its capability or the current view cannot perform it.

The [reference and troubleshooting section](/manual/reference/troubleshooting/) provides links to specifications, version-dependent options and diagnostic procedures. The [video tutorials](/platform/tutorials/) demonstrate individual editor tasks.
