---
title: Configure the Coral execution backend
description: Configure execution environments, programs and node defaults for the Node.js and Python orchestrators.
---

The desktop starts the bundled Node.js orchestrator by default. It shares its profile format and workflow protocol with the Python orchestrator. This chapter uses the Python CLI for the examples. To write a service that uses a different execution model, follow [the backend contract guide](/manual/extend/backend-contract/).

## Install the Python orchestrator

Install the orchestrator on the machine that starts the backend process. For a CLI or remote service, prepare that host separately. Selecting a local directory in the desktop configures only the local command.

On Linux or macOS, check the [installation guide](/platform/installation/) for your release. The [Python backend download](/download/#python-backend-only) is named `coral-backend.tar.gz`. Extract it into a fresh directory. Keep `backends/` and `schemas/` side by side. The [desktop MCP server](/manual/extend/mcp-and-assistant/#desktop-settings) reads capabilities from the selected backend.

**Package with a launcher.** For the archive with `bin/coral-backend`, [select the extracted directory](/manual/platform/setup/#select-a-backend-directory) or enter the absolute launcher path as a one-element command array. The first launch needs Python 3.10 or later with `venv`, pip and access to download dependencies. The launcher prepares the environment in the user's cache. To check discovery from the extracted directory, run the same command twice. The second call reuses the environment.

```sh
printf '%s\n' '{"version":1,"operation":"describe"}' | bin/coral-backend exchange
```

**Manual setup.** For a checkout or an archive without a launcher, run these commands from the directory containing `backends/` and `schemas/` with Python 3.10 or later.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backends/python/requirements.txt
printf '%s\n' '{"version":1,"operation":"describe"}' |
  .venv/bin/python backends/python/src/orchestrator exchange
```

Check that `result.__backend.id` is `orchestrator`. For a manual installation on the same host as the desktop, use the absolute paths to `.venv/bin/python` and `backends/python/src/orchestrator` in the [launch array](/manual/platform/setup/#choose-and-verify-a-workflow-service). For the CLI commands below, activate the manual environment with `. .venv/bin/activate` or replace `python backends/python/src/orchestrator` with `bin/coral-backend` when using the launcher.

## Serve a fixed program with coral-serve

From the root of a Coral checkout on Linux or macOS, compile the bundled
CountLines profile and [start the HTTP server](/manual/platform/coral-serve/).
The example requires `/usr/bin/wc`. Use a free port such as 8766 if the mock
is already running on 8765.

```sh
profile=$(mktemp)
bin/coral-backend compile-profile \
  backends/python/examples/browser-demo.profile.json > "$profile"
tools/coral-serve/coral-serve --port 8766 --configuration "$profile" \
  -- bin/coral-backend --service-mode fixed
```

Open the new **Open demo** link and confirm the switch. Look for
**Parameters → LocalFile → CountLines** on the canvas. Choose **Validate**,
then **Run**. The orchestrator creates a parameter file and runs `wc -l`
on it. Check for **Succeeded** in the run table. The profile stores run
records under `/tmp/coral-browser-demo/runs`.

The options before `--` belong to the server. The orchestrator enforces
`--service-mode fixed` on each exchange. It keeps program definitions on the
machine and omits **Backend Settings**. Passing only `--configuration`
selects settings and leaves the full command available. To let a workflow
supply its own programs, use the directory grants below or review the
[orchestrator service modes](/platform/reference/python-orchestrator/#serve-the-orchestrator).

## Run the Python backend with Docker Compose

[Download compose.yaml](/manual/examples/compose.yaml) and save it in a new directory. This example connects the [Coral web app](https://2listic.github.io/coral/demo/) to a local Python backend. It starts with an empty program registry. Use it for your own programs and workflows.

Use Docker Engine with Compose v2 or later on Linux (amd64 or arm64) with [Landlock ABI 3 or later](https://docs.kernel.org/userspace-api/landlock.html). Run the following commands as a **non-root user** from the directory containing `compose.yaml`. Keep the three folders separate, without nested mounts, credentials or other sensitive files.

| Host directory  | Container path  | Access | Purpose                                                                         |
| --------------- | --------------- | ------ | ------------------------------------------------------------------------------- |
| `./executables` | `/opt/programs` | `ro`   | Trusted Linux executables and scripts, readable and executable by stages        |
| `./work`        | `/work`         | `rw`   | Working directory, inputs and saved workflows in `/work/projects`               |
| `./runs`        | `/runs`         | `rw`   | Stage files under `/runs/stages` and backend-only records under `/runs/records` |

### Start with Compose

Create a small test program. Replace it later with your own executable for the container architecture and include any required libraries in the image.

```sh
umask 077
mkdir executables work runs
printf '%s\n' '#!/bin/sh' 'echo "Hello from Coral"' > executables/hello
chmod 700 executables/hello
export CORAL_UID=$(id -u) CORAL_GID=$(id -g)
docker compose up
```

The two variables match the backend user to the owner of the directories. Set them in each new shell. The default UID and GID are both 65534. The image defaults to `ghcr.io/2listic/coral-backend:latest`, built from `main`. Set `CORAL_IMAGE` to a published version tag or digest to pin a release.

Open the **Open demo** link printed by the backend. Treat the link and container logs as private. Check the destination `http://127.0.0.1:8765/exchange`, select **Connect**, confirm **Switch backend** and allow local access in the browser.

1. In **Settings → Workflow programs**, go to **Programs → + → Program** and add a section named `Hello`.
2. Choose **General executable** as the program type. Set `target` to `local` and **Executable** to `/opt/programs/hello`. Use container paths throughout.
3. Choose **Apply to workflow**. Add **Hello** from the palette to the empty graph and choose **Run**.
4. Check the stage log for `Hello from Coral`. **Save to backend → Projects** saves the workflow under `work/projects`.

Press Ctrl+C to stop the service. Run `docker compose down` to remove its container and network. The three host directories persist. Use the new pairing link after each restart.

### Equivalent Docker command

With the same three directories and the Compose service stopped, run the following command as the same non-root user.

```sh
docker run --rm --user "$(id -u):$(id -g)" \
  --publish 127.0.0.1:8765:8765 \
  --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  --tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777 \
  --mount "type=bind,src=$PWD/executables,dst=/opt/programs,readonly" \
  --mount "type=bind,src=$PWD/work,dst=/work" \
  --mount "type=bind,src=$PWD/runs,dst=/runs" \
  --entrypoint /app/coral-directories \
  "${CORAL_IMAGE:-ghcr.io/2listic/coral-backend:latest}" \
  --demo-url https://2listic.github.io/coral/demo/
```

### Isolation and troubleshooting

Both commands publish the bridge on loopback only. The image includes the machine profile and a fixed `--permissions` policy. Stages can use the tools in `/usr`, including interpreters, and write to `/work` and `/runs/stages`. Only the backend needs access to `/runs/records`. The [bind mounts](https://docs.docker.com/engine/storage/bind-mounts/) let programs change host data in the writable directories. Outbound network access is still possible. Pair only a trusted page and review workflows before running them.

If the backend reports `Directory policy: Permission denied` on a shared path, check the directory ownership and execute bits. Docker Desktop on macOS can reject Landlock checks on host shares even when the container can read them. Use a Linux host with native storage or Linux volumes inside a VM. Keep the directory policy enabled. See [grant semantics and limits](/platform/reference/python-orchestrator/#grant-semantics-and-limits).

## Create a working profile

Open **Settings → Backend Settings**. A fresh local installation offers
`localhost` and adds Python and Bash interpreters when it finds `python3`
and `bash` on the executable search path. A saved profile defines its own
environments and programs. Use the information button next to a setting to
find the key used in a file.

| Section in the editor  | JSON key                | What to set                                                                                                           |
| ---------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| General                | `General`               | Run history on the orchestrator and a concurrency limit for each run.                                                 |
| Execution environments | `Hosts`                 | Where work runs, its root directory, optional SSH connection, environment variables, MPI defaults and Slurm profiles. |
| Workflow locations     | `workflow_locations`    | Collections to offer in the workflow picker and where the service can save workflows.                                 |
| Programs               | `Executables`           | Programs and delegated backends available as nodes, with the environment to use for each.                             |
| Default node settings  | `Default node settings` | Named parameter generators and initial values for built-in nodes.                                                     |

### Try a local program

Under **Programs**, add a **Program** named `Hello`. Choose **General
executable** and select `localhost` as its target. Set **Executable** to
`printf`. Under **Command arguments**, add one text entry named `0` with
the value `Hello from Coral`. Use **Check**, then [choose a save
destination](/manual/platform/configuration/#choose-a-save-destination).
Place **Hello** on the canvas, validate it and run it. Look for the message
in the stage log.

`printf` here means a program on the execution environment's `PATH`. A
shell may also have a built-in with that name. On systems with
`/usr/bin/printf`, that absolute path selects the file directly. A relative
path with a slash, such as `local/bin/printf`, selects a file under the
environment's **Root directory**. It must exist there and be executable.

To create the same program in a file, save this concise example as
`source.json`. Replace the paths with directories you control.

```json
{
  "General": {
    "runs_directory": "/tmp/coral-hello/records",
    "max_parallel_stages": 8
  },
  "Hosts": {
    "localhost": { "connection": "Local", "root": "/tmp/coral-hello/local" }
  },
  "Executables": {
    "Hello": {
      "kind": "General executable",
      "target": "localhost",
      "binary": "printf",
      "argv": ["Hello from Coral"]
    }
  }
}
```

Compile the source before selecting it as a backend configuration file.
Both orchestrators read the compiled settings. Check for
`orchestrator::Hello` in the registry.

```sh
python backends/python/src/orchestrator compile-profile source.json > backend.config.json
printf '%s\n' '{"version":1,"operation":"describe"}' |
  python backends/python/src/orchestrator --configuration backend.config.json exchange
```

Profiles with `runs_directory`, `max_parallel_stages`, `json_selection_choices`
or `Parameters` at the top level need explicit conversion. Work on a copy.
Move the first two keys into `General`, the selection list into
`Default node settings → Read JSON field → selection_choices` and the
generators into `Default node settings → Parameters`. Give each execution
environment a `connection` and `root`, and each program a `kind`. Check the
saved file against the [settings inventory](/manual/reference/orchestrator-settings/).

### Choose the program type

- **General executable** runs a command. Each `argv` entry supplies one
  argument, including any spaces. Declare typed `inputs` and `outputs` and
  [refer to them by name](/manual/backend/files-and-parameters/#match-argument-syntax-to-the-port-declaration).
- **General interpreter** runs scripts with the selected interpreter.
  **Script source** can be **Fixed** in the profile, **Instance** for a
  filename on the placed node, **Input file** for a connected `script` port,
  or **Inline** for code on the node. Fixed and instance filenames resolve
  under `script_directory`, which defaults to the environment root.
- **V1 compatible backend** opens a [delegated workflow](/manual/backend/scientific-workflows/#delegate-a-runtime-graph).
  Choose **CLI** and supply the executable, or **HTTP** and supply the full
  exchange endpoint. A CLI backend must accept the `exchange` subcommand.

By default, the program name supplies its registry ID. Set **Node ID**
(`node_id`) explicitly to keep that ID stable across a rename. To offer one
node on multiple machines, add the other installations under **Additional
execution environments**. Each needs its own target and executable. Select
the environment on the placed node. Use separate programs for installations
with different ports.

### Choose where data lives

**Run records directory** (`General.runs_directory`) stores the orchestrator's
run history and logs. A local environment needs a different `rundir` for the
files produced by its stages. For the example above, a stage writes under
`/tmp/coral-hello/local/runs`. See [directory defaults and overrides](/manual/backend/remote-and-hpc/#identify-the-machine-that-owns-each-path).

**Maximum parallel stages** defaults to 8 per run across all environments.
Choose 1–128 for a finite limit or 0 to remove that limit. An environment
can set a further limit. A service policy, dependencies and exclusive
stages can still constrain execution. MPI rank counts are independent.

### Set defaults for a node

Under **Default node settings → Read JSON field**, set **JSON Pointer** to
`/solver` and **Selection choices** to `["CG","GMRES","LU"]`. For the
selection variant, the input `{"solver":"GMRES"}` now produces `GMRES`.
The list defines allowed values. The pointer selects the field. A placed
reader can override both. A connected consumer must accept the values
the reader can produce.

Under **Default node settings → Parameters**, add one named generator per
parameter template. See [Generate a parameter file for each run](/manual/backend/files-and-parameters/#generate-a-parameter-file-for-each-run).
For a complete local example with four programs, try the [thermal dashboard](/manual/backend/thermal-dashboard/).

## Connect and check the installation

Enter the JSON launch array as shown in [desktop setup](/manual/platform/setup/). Put the compiled profile’s absolute path in **Backend configuration file**. After a successful refresh, check the palette for the chosen stage. If it is unavailable, inspect the registry diagnostic and confirm the command is executable on the selected environment. For a delegated program, check its response to `describe` there.

Keep the command and compiled profile together when diagnosing failures. A different interpreter can discover different packages. Changing the registered node ID or plugin version can make saved graphs resolve differently.

See the [generated settings inventory](/manual/reference/orchestrator-settings/) for individual keys and their meanings. Use [configuration and profiles](/manual/platform/configuration/) to choose a save destination.

See [the full orchestrator reference](/platform/reference/python-orchestrator/) for concise JSON compilation, optional configuration defaults, scripts and execution controls. Follow [SSH, Slurm and MPI](/manual/backend/remote-and-hpc/) for multi-host deployment.
