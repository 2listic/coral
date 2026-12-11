# dealii-X Platform

[Read the documentation](https://2listic.github.io/dealiiX-platform/) for installation, execution guides, the workflow contract, and the CORAL components.

A workflow editor builds a graph from the root backend’s registry. The registry
declares the available nodes, their ports and their editable parameters. The
editor saves those choices as a workflow and submits that document to the
backend. The backend validates it, selects execution targets and reports the
run and its results. CORAL and standalone programs run behind that service.

[Workflow contract](schemas/workflow-contract-v1.md) · [Backend integration guide](docs/backend-integration.md)

# Installation

### Cloning the repository

When cloning for the first time use `--recursive` flag to get also the Coral submodule  
`git clone --recursive git@github.com:2listic/dealiiX-platform.git`

Or if you already cloned the repo, use  
`git submodule update --init --recursive`

### Install all the dependencies

`npm install`

# Development

`npm run dev` to compile the Electron TypeScript, build the front-end, and run the Electron app in development mode. You'll need to restart to see changes.

### Build or run the front-end only

- `npm run build` to compile the Electron TypeScript and build the front-end
- `npm run build:electron` to compile only the Electron TypeScript (outputs to `dist-electron/`)
- `npm run dev:vite` to run only the front-end with hot-reload

### Run the Electron app

- `npm start` to run the electron app (run `npm run build` first), or
- `npm start:forge` then just use `rs` to [restart](https://www.electronforge.io/cli#start).

A workflow can use files in the host's permanent workspace across runs. Each run also has its own execution directory for generated files and logs. Stages consuming an upstream file wait for its producer. Results can be downloaded through the backend, including when the desktop has no access to the worker filesystem.

## Backend JSON protocol

The [protocol v1 reference](schemas/README.md) documents the registry, canonical saved
workflow, execution service and native CORAL adapter formats.
It includes JSON Schemas and examples for backend authors.

### Use the workflow service in the desktop editor

Build the desktop and launch it with an absolute backend command. Set
`DEALIIX_CONFIGURATION` when selecting a file for a backend that advertises
configuration-file support.

```sh
export DEALIIX_CONFIGURATION=/absolute/path/to/backend.config.json
export DEALIIX_BACKEND_COMMAND='["/absolute/path/to/python","/absolute/path/to/tools/orchestrator/orchestrator"]'
npm run build
npm start
```

The **Settings** menu offers **Frontend Settings** and **Backend Settings**.
**Frontend Settings** uses the existing parameter editor for the backend command,
profile, workflow directory, theme, activity animation, and service URLs. The desktop saves
this private document as `frontend.config.json` in its Electron user-data
directory, using the [frontend settings schema](schemas/desktop/frontend-settings.schema.json).
Variables in the launch example initialize profiles that do not yet have saved
settings. On save the desktop validates and loads the selected root backend.

The desktop first discovers the backend with `backend exchange`.
**Backend Settings** is enabled when the backend advertises `configure`.
Saving sends the settings and their revision to the backend. With the Python service, **Save** overwrites the selected backend profile. A node’s gear
edits the settings of that instance, which are saved with the workflow.

Drag a selection input onto an empty part of the canvas to create and connect
a dropdown with the choices accepted by that input. Changing the dropdown edits
the node’s saved value. A selection can feed another input when every choice
it offers is accepted there.

**Import settings from file** opens the matching settings editor with a draft
for review. Both settings dialogs also offer **Import from file**.
Backend imports require a [settings document](schemas/backend-settings.schema.json)
with an identity compatible with the active backend and its plugin.
Saving either settings form refreshes the registry. **Import Graph** starts in
the configured workflow directory, with the selected configuration file's
directory as the default when the backend supports a file. Backends that publish workflow collections can open and save graphs from
the same menu.

- **Run** offers the active backend's actions. **Validate** marks verified
  inputs and reusable stages in green. **Run new job** submits the open graph.
  **Replay** uses the saved graph from the original run. The job table shows
  state, logs and per-node status.
- Use a node's gear to edit or expose a configuration entry. Inside a CORAL
  subnetwork, a string can select a File connected to the parent stage.
  See [Use a parameter file in a workflow](docs/parameter-files-in-runs.md). Free exposed inputs appear on the
  parent stage and can be connected from the orchestrator graph.
- On a VTK File or string node, the cube button opens the dataset in the
  configured visualizer using a path relative to its shared data directory.

### Elementary values and connections

A new elementary node has an input named **value** with the type advertised by
the active registry. For example, an **int** output connects to the **value**
input of another **int**. Drag the output onto an empty part of the canvas to
create a compatible node. If several choices match, select the one you want.

Use the node’s gear to change its default or toggle **Expose value as input**.
The connected value takes precedence over the local default. The workflow
stores the default and the exposure with the node. A green port inside a group or a
delegated workflow is exposed on its parent. An exposed input is read-only
inside that workflow. Drag an exposed CORAL string input onto an empty part
of the canvas to choose a string or the `path` of a File node.
Backends receive the
[shared elementary value contract](schemas/workflow-contract-v1.md#elementary-values).

When running through the Python backend, a string can reference a declared
output on its execution stage, for example `{output:bulk-grid.vtk}`. See
[Python backend file references](tools/orchestrator/README.md#file-references)
for resolution rules and examples.

### Ordered file inputs on executables

Open the node gear and select **File ports**. For an executable with an aggregate
file input, add one path per input in command-line order, then **Save**.
For example, add `mox.json` followed by `large.json` to the 4C preparation
script. Connect each File node to its numbered input on the canvas. Paths fixed
by the executable arguments appear in the list already. Use the arrows to move
additional paths while keeping their connections. Additional paths can
include subdirectories, such as `output/terminals.csv`.

### File ports on CORAL nodes

Open the gear of the CORAL node on the parent canvas. Under **File ports**,
enter a port name, choose **Add file input** or **Add file output**, then
choose **Save**. Back on the canvas, connect the port to a File node and set
its path there. Inside the CORAL workflow, use `{input:mesh}` to read a File
connected to the input named `mesh`, or `{output:mesh}` to write the File
connected to the output named `mesh`. The stage's file ports are saved with
that workflow instance. Choose **Remove** next to a port to delete it on
the next save. A connected port asks for confirmation because its edges
will be removed. Other ports keep their connections.

## Linting and Formatting

### Linting

Eslint is used for linting. Run the following to lint  
`npm run lint` and `npm run lint:fix` to auto-fix.

### Formatting

Prettier is used for formatting. Run the following to format the code or use your IDE  
`npm run format`

### Automatic checks with Husky/lint-staged

[Husky](https://typicode.github.io/husky/) runs automatic checks at commit time ([.husky/pre-commit](.husky/pre-commit)): ESLint and `check:electron` (Electron TypeScript type check) abort the commit on errors; [lint-staged](https://github.com/lint-staged/lint-staged) then runs Prettier on the staged files only and re-stages the formatted result, so the formatting is included in the same commit.

## TypeScript

### Renderer (Frontend UI - Svelte)

In the renderer part (`src/`) the TypeScript code is transpiled to JavaScript and bundled into the `dist/` folder by Vite. Typechecking is done with `svelte-check` using [`tsconfig.json`](tsconfig.json), which enables `strict` mode. All Svelte component `<script>` blocks use `lang="ts"`.

Run `npm run check` for a type-check-only pass.

### Electron (Backend Main Process and Preload)

The Electron main process (`electron/`) is directly typechecked and compiled with `tsc`.

Two configs exist because the main process and the preload need different JavaScript module formats: **[tsconfig.electron.json](tsconfig.electron.json)** and **[tsconfig.electron.preload.json](tsconfig.electron.preload.json)**.

Run `npm run build:electron` to compile into `dist-electron/`, or use `npm run check:electron` for a type-check-only pass without emitting files.

## Testing

### Unit tests (Vitest)

Run all unit tests with `npm run test`, or a single file with `npx vitest run <path>`.

Test files follow the pattern `src/**/*.test.{js,ts}` and cover utility functions and Svelte stores — no component rendering.

### E2E tests — Tier 1 (Playwright + Electron)

Tier 1 covers pure frontend scenarios with no backend.

```bash
# Build + run in one shot (recommended locally)
npm run test:e2e:build

# Run only (after a manual build)
npm run test:e2e

# Run a single spec file — build first with `npm run build`
npx playwright test e2e/canvas.spec.ts
```

The suite runs with **one worker** (`workers: 1` in `playwright.config.ts`), matching CI behaviour (tests are run sequentially). Therefore a single Electron instance is launched and shared across all tests, avoiding multiple long cold-starts and reducing total time. Tests also have **one automatic retry** (`retries: 1`).

On failure, Playwright saves **context** and **trace** to `test-results/`. To retrieve failure artifacts from a CI run, go to the **Actions** tab on GitHub → select the run → scroll to the **Artifacts** section at the bottom.

### E2E tests — Tier 2 (Playwright + Electron + coral-remote-server)

Tier 2 covers auth and project-management flows that require `coral-remote-server` to be running. Tests live in `e2e-remote/` and use a separate Playwright config (`playwright.remote.config.ts`), so Tier 1 in `e2e/` is completely unaffected.

**Prerequisites:** Docker must be installed and the `coral-remote-server` image must be built and running.

```bash
# Build the image and start the container (first run builds; subsequent runs are fast)
docker compose up -d coral-remote-server
```

Once the server is up:

```bash
# Build + run in one shot (recommended locally)
npm run test:e2e:remote:build

# Run only (after a manual build, or when the server is already running)
npm run test:e2e:remote

# Run a single spec file
npx playwright test --config playwright.remote.config.ts e2e-remote/auth.spec.ts
```

The global setup (`e2e-remote/global-setup.ts`) polls until the server is ready (up to 30 s) and then registers a shared test user (`e2etest`). The user is created idempotently, so re-running against the same container is safe.

### Store isolation in E2E tests

Both tiers launch Electron with `ELECTRON_USERDATA` pointing at a fresh temp directory (see `e2e/fixtures.ts` / `e2e-remote/fixtures.ts`), and [electron/main.ts](electron/main.ts) calls `app.setPath('userData', …)` with it before anything else runs. This keeps the developer's real settings, registered nodes, and auth token untouched by test runs.

For the redirect to actually take effect, `ipcHandlers` (which pulls in the `electron-store` singleton via `storage.ts`) must **not** be statically imported in `main.ts`: ES module static imports are fully evaluated before the importing module's own top-level code runs, which would construct the store — and resolve its file path — before `app.setPath` runs. `ipcHandlers` is therefore imported dynamically inside `app.whenReady()`.

## Debugging

### Debugging Electron

#### Using Chrome

1. Run the app with `npm run start:debug`
2. Open Chrome, go to `chrome://inspect` and select to inspect the launched Electron app
3. A new window will open, add breakpoints in the Sources tab and start debugging

For more options see the [general instructions](https://www.electronjs.org/docs/latest/tutorial/debugging-main-process) or the [specific ones](https://www.electronjs.org/docs/latest/tutorial/debugging-vscode) for VS Code

#### Inspecting the Electron Store

The app uses [electron-store](https://github.com/sindresorhus/electron-store) to persist data. You can inspect and modify it from the DevTools console (**CTRL+SHIFT+I**):

```js
// Get a value
await window.electron.store.get('jobIdMap')

// Remove a value
await window.electron.store.remove('jobIdMap')
```

Available keys are defined in [electron/utils/storage.ts](electron/utils/storage.ts).

## Debugging Svelte

- Execute `npm run dev` and open the Source tab in the Chormium dev tools (**CTRL+SHIFT+I**). Then manually add the folder containing this repository from the Workspace sub-tab. Now add your breakpoints and start debugging.
- In Svelte code you can also use [`{@debug}`](https://svelte.dev/docs/svelte/@debug) or [`$inspect`](https://svelte.dev/docs/svelte/$inspect).

# Execution through the root backend

The editor opens the workflow graph with the root backend registry. A graph can
contain local and remote stages, executable stages and CORAL subnetworks when
the root backend publishes them. See the [Python orchestrator guide](tools/orchestrator/README.md)
for target configuration and workflow examples.

See also the [dealii-X tutorial stack](docs/run-dealiix-tutorial-stack.md).

## Settings presets

A preset supplies desktop preferences such as connection and visualizer URLs
using a `{ "settings": {...} }` JSON file. The app reads
`DEALIIX_SETTINGS_PRESET` at startup. The workflow backend is configured
through `DEALIIX_BACKEND_COMMAND` and `DEALIIX_CONFIGURATION`.

- A setting you have not changed takes the preset's value, or the default when the preset does not name it.
- An existing preference you previously changed keeps your value when the preset changes.

`npm run dev`, `npm start` and `npm run start:debug` use [docker/presets/dev-stack.json](docker/presets/dev-stack.json) by default; another preset is picked with `DEALIIX_SETTINGS_PRESET=docker/presets/<file> npm start`. The packaged app uses none. To start again from a preset's values alone, point `ELECTRON_USERDATA` at an empty folder, which starts with a fresh store:

```bash
ELECTRON_USERDATA=$(mktemp -d) DEALIIX_SETTINGS_PRESET=docker/presets/immersx-desktop.json npm start
```

| Preset                                                                        | Setup                                                                                                                               |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [dev-stack.json](docker/presets/dev-stack.json)                               | this repository's Docker stack ([docs/run-coral-docker.md](docs/run-coral-docker.md), [docs/remote-setup.md](docs/remote-setup.md)) |
| [dev-stack-executable.json](docker/presets/dev-stack-executable.json)         | the same stack, running step-70 ([docs/run-executable-remote.md](docs/run-executable-remote.md))                                    |
| [immersx-desktop.json](docker/presets/immersx-desktop.json)                   | the desktop app on the dealii-X tutorial stack's backend ([docs/run-dealiix-tutorial-stack.md](docs/run-dealiix-tutorial-stack.md)) |
| [immersx-tutorial-release.json](docker/presets/immersx-tutorial-release.json) | the platform image in the dealii-X tutorial stack (its default)                                                                     |

A test checks that every field of every file in `docker/presets/` is a valid setting.

# Packaging

Compile Electron Typescript + build the frontend with `npm run build` and then run the following commands to package the app.

### Linux (Debian / Ubuntu)

```bash
npm run make:deb    # package into a .deb distributable
```

#### Install

Double-click the `.deb` file to open it in the App Center, or install from the terminal:

```bash
sudo dpkg -i out/make/deb/x64/dealiix-platform_<version>_amd64.deb
```

#### Uninstall

```bash
sudo apt remove dealiix-platform
```

### MacOS

Only works on macOS systems  
`npm run make:dmg`

# CI/CD

### GitHub Actions

The GitHub Actions workflows are defined in the [.github/workflows](.github/workflows) directory:

- **[ci.yml](.github/workflows/ci.yml)**: runs on every push and pull request to `main` — Svelte type check (`npm run check`), Electron type check (`npm run check:electron`), unit tests (`npm run test`), and Tier 1 E2E tests (`npm run test:e2e`). No Docker required.
- **[e2e-remote.yml](.github/workflows/e2e-remote.yml)**: runs on every push and pull request to `main` — checks out the `coral-remote-server` submodule using a read-only SSH deploy key (stored as the `CORAL_REMOTE_SERVER_DEPLOY_KEY` repository secret), builds its Docker image, starts the container, and runs Tier 2 E2E tests (`npm run test:e2e:remote`) covering auth and project-management flows.
- **[release-linux.yml](.github/workflows/release-linux.yml)** / **[release-macos.yml](.github/workflows/release-macos.yml)**: triggered on version tags (`v*`) or manually — runs the full check/test/build pipeline and uploads artifacts to the GitHub Release.

### Creating a Release

To create a new release by triggering the GitHub Actions workflows, tag the commit on `main` and push it:

```bash
git tag -a v1.0.0 -m "Release v1.0.0: brief description of changes"
git push origin v1.0.0
```

### Pull request template

A pull request template is defined at [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md).

# License

Coral svg free icon by [SVG Repo](https://www.svgrepo.com/svg/170626/coral) with color modifications.

### Local Slurm acceptance test

With the dealii-X Virtual Human tutorial Compose stack running, build the desktop and run
`DEALIIX_SLURM_E2E=1 npx playwright test e2e/slurm-reconnect.spec.ts`.
The test copies this checkout's service into the backend container, submits a short job via SSH and Slurm, closes Electron, starts it with the same profile and retrieves the output through the protocol. The scientific workflow is unnecessary for this test.
