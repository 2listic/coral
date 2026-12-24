---
title: Configure the Coral execution backend
description: Install the Python orchestrator, declare hosts and targets and verify discovery.
---

The Coral execution backend is the Python workflow service shipped in the Coral repository. The chapter covers its profile format and CLI. To write a service that uses a different execution model, follow [the backend contract guide](/manual/extend/backend-contract/).

## Install the Python orchestrator

Install the orchestrator on the machine that starts the backend process. For a CLI or remote service, prepare that host separately. Selecting a local directory in the desktop configures only the local command.

On Linux or macOS, check the [installation guide](/platform/installation/) for your release. On sites with a **Download** page (`/download/`), look for `coral-backend.tar.gz`. Extract it into a fresh directory. Keep `backend/` and `schemas/` side by side. Preserve the [MCP descriptors](/manual/extend/mcp-and-assistant/#desktop-settings) shipped beside each entry point. Both `bin/coral-backend.mcp.json` and `backend/orchestrator.mcp.json` refer to `backend/README.md` in the launcher package.

**Package with a launcher.** If the archive includes `bin/coral-backend`, [select the extracted directory](/manual/platform/setup/#select-a-backend-directory) or enter the absolute launcher path as a one-element command array. The first launch needs Python 3.10 or later with `venv`, pip and access to download dependencies. The launcher prepares the environment in the user's cache. To check discovery from the extracted directory, run the same command twice. The second call reuses the environment.

```sh
printf '%s\n' '{"version":1,"operation":"describe"}' | bin/coral-backend exchange
```

**Manual setup.** For a checkout or an archive without a launcher, run these commands from the directory containing `backend/` and `schemas/` with Python 3.10 or later.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
printf '%s\n' '{"version":1,"operation":"describe"}' |
  .venv/bin/python backend/orchestrator exchange
```

Check that `result.__backend.id` is `orchestrator`. For a manual installation on the same host as the desktop, use the absolute paths to `.venv/bin/python` and `backend/orchestrator` in the [launch array](/manual/platform/setup/#choose-and-verify-a-workflow-service). For the CLI commands below, activate the manual environment with `. .venv/bin/activate` or replace `python backend/orchestrator` with `bin/coral-backend` when using the launcher.

## Create a working profile

The [thermal example](/manual/backend/thermal-dashboard/) provides a complete local exercise. For native C++, use the [local coral-cpp guide](/platform/guides/run-coral-local/) and install the selected plugin.

A concise JSON profile maps a target to its executable, host, argument vector and optional plugins or typed ports. Compile it before using it as a settings document.

```sh
python backend/orchestrator compile-profile source.json > backend.config.json
python backend/orchestrator --configuration backend.config.json register --registry-path node_types.json
```

Keep these names stable once graphs refer to them.

| Profile section                                    | Role                                                                                                                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Hosts`                                            | Places where stages run. Each host defines its address and paths. An empty address selects local execution.                                                            |
| `Executables`                                      | Installed operations keyed by profile section. The `node_id` identifies the stage in the registry.                                                                     |
| `Parameters`                                       | Parameter generators available to the installation. Explicit custom profiles declare the ones they use.                                                                |
| Host `workflow_locations` and workflow directories | Optional published workflow locations with their access and owner settings. See the [location reference](/platform/reference/python-orchestrator/#workflow-locations). |
| `runs_directory`                                   | Local run records used for reconnecting, retrieving outputs and replaying. Stage files live under host-specific directories.                                           |

For a plain executable, start with an absolute `binary` path and one explicit `argv` element for each command argument. Values with spaces remain one argument. To publish typed ports, declare `inputs` and `outputs` in the profile. To let workflow authors declare file aliases on placed nodes, enable `instance_file_ports` for the target.

## Connect and check the installation

Enter the JSON launch array as shown in [desktop setup](/manual/platform/setup/). Put the compiled profile’s absolute path in **Backend configuration file**. After a successful refresh, check the palette for the chosen stage. If it is unavailable, inspect the registry diagnostic and confirm the binary and plugin can register on the declared host.

Keep the command and compiled profile together when diagnosing failures. A different interpreter can discover different packages. Changing the registered node ID or plugin version can make saved graphs resolve differently.

See the [generated settings inventory](/manual/reference/orchestrator-settings/) for individual keys and their meanings. Use [configuration and profiles](/manual/platform/configuration/) to choose a save destination.

See [the full orchestrator reference](/platform/reference/python-orchestrator/) for concise JSON compilation, optional configuration defaults, scripts and execution controls. Follow [SSH, Slurm and MPI](/manual/backend/remote-and-hpc/) for multi-host deployment.
