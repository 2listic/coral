# Node.js workflow orchestrator

This backend speaks execution service v1 over standard input and output.
It uses the same `orchestrator` identity, settings, workflow documents and
run directory as the [Python implementation](../python/README.md).
The [mock](../mock/README.md) remains a separate service.

## Scientific examples

Each guide includes importable networks, a local profile builder and editor, CLI and MCP instructions.

- [Generate a deal.II mesh, edit it and solve Poisson with ImmersX](examples/poisson/README.md)
- [Run a Lethe cavity with Docker](examples/lethe/README.md)
- [Load a 4C solid from YAML with Docker](examples/fourc/README.md)

## Desktop default

A fresh desktop profile starts with `builtin:node`. The app includes its own
Node runtime and resolves the executable relative to the installation on
each launch. To switch an existing profile, choose **Local command** in
**Frontend Settings**, enter `builtin:node` in **Backend command** and save.
Use a file that follows the [shared profile schema](../python/configuration.schema.json).
For an older profile, [migrate the settings](../../docs/migrate-v1-ports.md) first. Clear both
backend fields for offline editing.

## Run from the checkout

Use Node.js 22 on macOS or Linux. From the repository root, run

```sh
npm ci
npm run build
npm start -- --backend node --configuration ./backend.config.json
```

Use plain `npm start` for the desktop default or your saved settings.
The explicit `--backend node` option tests the checkout sources with a
temporary desktop profile. The standalone shell launcher expects `node` on PATH.

To create a profile, follow the [local copy example](../../docs/run-executable-local.md)
or use the [shared profile examples](../python/examples/). Both CLIs accept
the same concise JSON and generate the same ParameterTree.

```sh
backends/node/bin/coral-backend compile-profile copy.source.json > backend.config.json
```

**General** controls run records and global concurrency. **Execution
environments** (`Hosts`) defines installation roots, optional directory
overrides and SSH settings. **Workflow locations** publishes collections.
Under **Programs** (`Executables`), choose a general executable, a V1
compatible backend or a general interpreter. See [program settings](../python/README.md#executable-profiles)
for the differences. **Default node settings** includes parameter generators
and JSON field reader defaults. Each **Parameters** generator can set absolute
`template` and `schema` paths on its execution environment. Each configured
path fixes the file and removes its input from the node. Leave a path empty
to connect a File to **Template** or **JSON Schema**.

For example, to inspect the default registry and submit a
workflow with an existing profile, run

```sh
echo '{"version":1,"operation":"describe"}' | backends/node/bin/coral-backend exchange
backends/node/bin/coral-backend --configuration backend.config.json submit workflow.json
backends/node/bin/coral-backend --configuration backend.config.json status RUN_ID
```

Submit starts a detached worker. Keep the executable and profile available
until outstanding runs have finished. To switch implementations, point the
other launcher at the same profile. A new client can observe the run, retry
a submission with its original request key, or replay a successful run. Use
one orchestrator at a time for writes. The two implementations use different
filesystem locking mechanisms.

## Distribute a backend directory

`npm run build:backend:node` produces `out/node-backend`. Copy the whole
directory and select it in Coral. To choose another destination, pass it
after `--` in the build command. The directory includes the JavaScript
dependencies, JSON schemas, launcher and small host utilities. It needs a
Node.js runtime and does not require the Coral checkout or an npm install
at the destination.

Local orchestration and ordinary executable stages work without Python.
On Linux, launching detached workers uses `/bin/bash` (4.1 or later) and
`/proc/self/fd` to close inherited desktop files and sockets.
The SSH host needs Python 3.10+ for file operations. A managed Linux host
using `CORAL_DIRECTORY_PERMISSIONS` also needs Python for the shared
Landlock guard. Python stages, native plugins, SSH, MPI and Slurm require
their respective tools on the execution host. A delegated CLI must support `exchange`. Discovery
checks the child registry against the same v1 schema as the Python orchestrator.

## Serve the orchestrator

The [service modes](../python/README.md#serve-the-orchestrator) apply to
the Node command as well. To serve a fixed profile through the optional
Python HTTP transport, run

```sh
tools/coral-serve/coral-serve --configuration machine.json -- backends/node/bin/coral-backend --service-mode fixed
```

## Verify both implementations

Install the [Python test dependencies](../python/requirements.txt) in the
active environment. The following commands run the Node-specific tests,
the existing orchestrator suite and the public contract scenarios.

```sh
npm run test:backend:node
npm run test:conformance:node
```

Set `CORAL_NODE_ENTRY` to the absolute path of a bundled `src/main.mjs` to
test its CLI. The Python suite defaults to the Python executable. Setting
`CORAL_TEST_BACKEND=node` redirects CLI, exchange, worker, HTTP bridge and
source translation fixtures to Node. Tests that inspect Python objects or
patch Python internals still exercise that code. Separate Node tests cover
switching implementations, SSH quoting, streaming failures and Slurm holds.

For the native adapters, follow the [conformance setup](../conformance/README.md)
and run `CORAL_TEST_BACKEND=node npm run test:conformance:cpp`.
