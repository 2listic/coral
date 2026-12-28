# Coral

<img src="public/coral-orange.svg" alt="Coral logo" width="160">

[Discover Coral](https://2listic.github.io/coral/manual/what-is-coral/) · [Live demo](https://2listic.github.io/coral/demo/) · [User manual](https://2listic.github.io/coral/manual/) · [Download](https://2listic.github.io/coral/download/)

<!-- coral-intro:start -->
<!-- Generated from what-is-coral.md by node site/scripts/sync-intro.mjs -->

**Coral is a visual environment for building, running and sharing computational workflows.**
Connect programs, scripts and scientific libraries on a canvas. Follow the data
from one calculation to the next. Give a colleague a dashboard where they can
choose inputs, run the calculation and explore the results.

Your code still performs the computation. Coral makes the steps, their
settings and the connections between them visible. Each box on the canvas
is a **node**. It can represent a value, a file, an operation or even an
entire workflow.

## Why make a workflow visible?

Suppose a colleague sends you a new thermal scan of a circuit board. You
already have scripts that compare temperatures at idle and under load, find
hot spots and draw a map. Your colleague wants to know whether raising the
detection threshold will change the temperature profile.

![Prepare computes the temperature rise. Profile reads it directly. The threshold affects Segment, which sends the detected regions to Render.](site/src/assets/intro/thermal.svg)

Follow the arrows. **Profile** reads the temperature rise directly.
**Segment** uses the threshold to decide which regions to keep. **Render**
needs both the temperature rise and those regions. Changing the threshold
can change the labels on the map while leaving the profile identical.

### One scan, two runs

At 42 mm, a single pixel has warmed by 19 K. It sets the peak for its
column, but contributes just one of 32 readings to the mean.

![Board A column profile. Two broad peaks at 14 and 33 mm appear in both curves. A narrow spike at 42 mm barely changes the mean.](site/src/assets/intro/profile.svg)

Keep the minimum area at 6 mm². At a temperature rise of 8 K, two regions
qualify. Raise the threshold to 11 K and only one qualifies. The two runs
produce identical `profile.csv` files.

![Board A has regions of 75 and 17 square millimetres at 8 K. At 11 K one region of 33 square millimetres remains.](site/src/assets/intro/areas.svg)

[Build the thermal dashboard](https://2listic.github.io/coral/manual/backend/thermal-dashboard/) to run all
four programs locally and check the CSV files and heat map yourself.

### Reuse a group of steps

Group several steps into a **subnetwork** and expose the ports other steps
need. You can embed a copy in the parent workflow or link to a separate file
that a colleague maintains and tests independently.

![The dealii-X Virtual Human workflow. Follow the connections from Heart to the circulation and lung models, then to the smaller-scale models on the right.](site/src/assets/intro/coral-workflow.png)

In the [dealii-X Virtual Human application](https://www.dealii-x.eu/), a researcher studying the lungs
can follow the input from the heart model, then open the lung dashboard to
inspect a specific quantity. The plots below show volume and air pressure
for one lobe. The prepared previews let you explore the interface before
running the simulations.

![The lung dashboard shows material parameters, an anatomical preview and time series of volume and air pressure for lobe 5.](site/src/assets/intro/coral-lungs.png)

## What happens when you choose Run?

**Coral Platform** provides the editor and dashboard. The connected
**backend** tells the editor which nodes, ports, parameters and actions it
supports. That is why two installations can offer different palettes.

![The editor submits a workflow to the Python orchestrator. It launches programs or delegates graphs to Coral C++ and Coral Python, and reports status and results.](site/src/assets/intro/execution.svg)

The **Python orchestrator** included with Coral runs executables **locally
or remotely over SSH**. It can launch a program directly or submit it to
**Slurm**. Both routes support **serial and MPI execution**.

## Where the computation runs

Test a small case on your laptop. For a larger case, select the installation
of the solver on the cluster. Keep the orchestrator on the laptop and the
large datasets on shared storage. A GPU server running **Coral Visualizer**
can read the solution directly when it sees the same files as the compute
nodes.

![The laptop submits work over SSH. Slurm starts MPI ranks that write to shared scratch. The visualization server reads the files there and serves the view over HTTPS.](site/src/assets/cluster-workflow.svg)

[From a laptop to a cluster](https://2listic.github.io/coral/manual/backend/scientific-computing/) shows how
to set up both targets, check a small solution and open a remote dataset.

### Ask the assistant about a workflow

In Coral Desktop, the optional **AI Assistant** uses Pi and Coral’s Model
Context Protocol (MCP) tools. Ask it to explain the dependencies of a node
or propose a change. Inspect the proposed connections before choosing
**Apply to workflow**. Tools with permission to administer the backend can
change settings separately. Review [assistant permissions](https://2listic.github.io/coral/manual/platform/assistant/)
before using them with a shared configuration.

<!-- coral-intro:end -->

[Workflow contract](schemas/workflow-contract-v1.md) · [Backend integration guide](docs/backend-integration.md) · [Serve a local backend over HTTP](docs/backend-integration.md#serve-a-local-backend-over-http)

# Installation

### Cloning the repository

Clone Coral with its C++ runtime, visualizer, and remote server submodules.

```bash
git clone --recurse-submodules https://github.com/2listic/coral.git
```

For an existing checkout, pull the updated `.gitmodules`, then synchronize and fetch the submodules.

```bash
git submodule sync --recursive
git submodule update --init --recursive
```

### Use the latest C++ runtime

A recursive clone checks out the revisions recorded by Git. Before building
the C++ runtime locally or in Docker, update just `coral-cpp` from its
`main` branch and initialize its dependencies at the revisions it specifies.

```bash
git submodule update --init --remote -- coral-cpp
git -C coral-cpp submodule update --init --recursive
```

If Git shows `coral-cpp` as modified after the update, leave that change
unstaged. Rebuild any C++ plugins against the updated SDK.
For a [delegated stage](docs/run-coral-local.md), verify that your runtime
supports v1 `exchange` with named ports. The [orchestrator settings](backends/python/README.md#configuration-and-documents)
require a current profile. [Migrate older files](docs/migrate-v1-ports.md)
before opening them.

### Install all the dependencies

`npm install`

# Development

`npm run dev` to compile the Electron TypeScript, build the front-end, and run the Electron app in development mode. You'll need to restart to see changes.

### Build or run the front-end only

- `npm run build` to compile the Electron TypeScript and build the front-end
- `npm run build:electron` to compile Electron and bundle the Node.js backend and runtime in `dist-electron/`
- `npm run dev:vite` to run only the front-end with hot-reload

### Run the Electron app

- `npm start` runs the last Electron and renderer builds and prints their timestamps. Run `npm run build` first. New profiles use the bundled [Node.js orchestrator](backends/node/README.md). Existing profiles keep their saved backend.
- `npm run start:debug` uses the same launcher and enables the main-process inspector on localhost port 9229.
- `npm start -- --backend mock` selects the checkout's mock backend without changing your regular desktop preferences. Use [`node`](backends/node/README.md) or `python` to run workflows, or `none` for offline editing. See [launcher options](docs/workflow-service.md#start-with-a-selected-backend).

A workflow can use files in the host's permanent workspace across runs. Each run also has its own execution directory for generated files and logs. Stages consuming an upstream file wait for its producer. Results can be downloaded through the backend, including when the desktop has no access to the worker filesystem.

### Try the desktop AI Assistant

Run `npm run build && npm run package` to build the app with Pi included.
**AI Assistant** uses your Pi profile for providers, credentials and model
selection. Run `/login` and `/model` in Pi to set up the profile. For an
eligible ChatGPT plan, choose **Sign in with ChatGPT** under `/login openai`.

**Frontend Settings → Pi profile directory** can point to a different
directory. A blank entry follows Pi’s default, including `PI_CODING_AGENT_DIR`.
Use **Reload Pi profile** after changing the setup in Pi. The settings panel
shows the active model.

Select an execution backend to ask about the current graph or propose adding
and connecting registered nodes. The assistant shows validated proposals for
review and the editor can undo applied changes. The workflow context used by
the assistant is sent to the configured model provider.

On a dashboard, drag **AI Assistant** from the dashboard palette into the
desired page and save. The widget uses the same desktop chat session.

Choose **Open Pi** in the sidebar chat or dashboard widget to open the Pi CLI
in a separate terminal panel. It uses the selected Pi profile and starts in
the local workflow's directory, or your home directory for an unsaved or remote
workflow. Pi supplies its commands, extensions and usual session controls.
**Hide Pi** keeps the terminal session running. **End session** stops it.
Install the Pi CLI on `PATH`, or set `CORAL_PI_EXECUTABLE` to the absolute path
of the installed launcher before starting Coral.

## Backend JSON protocol

The [protocol v1 reference](schemas/README.md) documents the registry, canonical saved
workflow, execution service and native CORAL adapter formats.
It includes JSON Schemas and examples for backend authors.

### Use the workflow service in the desktop editor

See the [desktop workflow service guide](docs/workflow-service.md) for backend selection, workflow files, configuration ports, and run controls.

The desktop starts one authenticated MCP endpoint by default. In **Frontend Settings**, use **Copy Codex configuration** to connect a client or clear **Enable MCP** to stop the listener. The server reads the selected backend's capabilities automatically. [MCP settings and backend discovery](tools/workflow-mcp/README.md#connect-to-a-live-desktop-session)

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

Tier 1 runs without a separate project server. The MCP browser tests start
a local Python bridge using the dependencies in `backends/python/requirements.txt`.
For the HTTPS test in `e2e/mcp-browser-backend.spec.ts`, put an `openssl`
executable that supports `openssl req -addext` on your PATH. Check for
`-addext` in `openssl req -help`. The test generates a temporary certificate
for the loopback address and leaves the system trust store unchanged.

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

Keep the dynamic imports of `startupSettings` and `frontendSettings` in `app.whenReady()`. Both use the `electron-store` singleton from `storage.ts`. A static import would construct the store before `app.setPath` selects the isolated directory.

## Debugging

### Debugging Electron

#### Using Chrome

1. Run the app with `npm run start:debug`
2. Open Chrome, go to `chrome://inspect` and select to inspect the launched Electron app
3. A new window will open, add breakpoints in the Sources tab and start debugging

For more options see the [general instructions](https://www.electronjs.org/docs/latest/tutorial/debugging-main-process) or the [specific ones](https://www.electronjs.org/docs/latest/tutorial/debugging-vscode) for VS Code

#### Inspecting the Electron Store

Inspect the [electron-store](https://github.com/sindresorhus/electron-store) preferences from the DevTools console (**CTRL+SHIFT+I**).

```js
await window.electron.store.get('settings_supplied')
```

Available keys are defined in [electron/utils/storage.ts](electron/utils/storage.ts).

## Debugging Svelte

- Execute `npm run dev` and open the Source tab in the Chormium dev tools (**CTRL+SHIFT+I**). Then manually add the folder containing this repository from the Workspace sub-tab. Now add your breakpoints and start debugging.
- In Svelte code you can also use [`{@debug}`](https://svelte.dev/docs/svelte/@debug) or [`$inspect`](https://svelte.dev/docs/svelte/$inspect).

# Execution through the root backend

The editor opens the workflow graph with the root backend registry. A graph can
contain local and remote stages, executable stages and CORAL subnetworks when
the root backend publishes them. See the [Python orchestrator guide](backends/python/README.md)
for target configuration and workflow examples.

See also the [dealii-X tutorial stack](docs/run-dealiix-tutorial-stack.md).

## Settings presets

A preset supplies desktop preferences such as connection and visualizer URLs
using a `{ "settings": {...} }` JSON file. The app reads
`CORAL_SETTINGS_PRESET` at startup. The workflow backend is configured
through `CORAL_BACKEND_COMMAND` and `CORAL_CONFIGURATION`. Old preset
`settings.execution` entries are ignored; define execution targets in
the selected backend profile.

- A setting you have not changed takes the preset's value, or the default when the preset does not name it.
- An existing preference you previously changed keeps your value when the preset changes.

`npm run dev`, `npm start` and `npm run start:debug` use [docker/presets/dev-stack.json](docker/presets/dev-stack.json) by default; another preset is picked with `CORAL_SETTINGS_PRESET=docker/presets/<file> npm start`. The packaged app uses none. The development launcher keeps the Electron sandbox enabled; for a trusted development environment that cannot run it, pass `--no-sandbox` explicitly. To start again from a preset's values alone, point `ELECTRON_USERDATA` at an empty folder, which starts with a fresh store:

```bash
ELECTRON_USERDATA=$(mktemp -d) CORAL_SETTINGS_PRESET=docker/presets/immersx-desktop.json npm start
```

| Preset                                                                        | Setup                                                                                                                               |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [dev-stack.json](docker/presets/dev-stack.json)                               | this repository's Docker stack ([docs/run-coral-docker.md](docs/run-coral-docker.md), [docs/remote-setup.md](docs/remote-setup.md)) |
| [dev-stack-executable.json](docker/presets/dev-stack-executable.json)         | the same desktop URLs, for the SSH executable guide ([docs/run-executable-remote.md](docs/run-executable-remote.md))                |
| [immersx-desktop.json](docker/presets/immersx-desktop.json)                   | the desktop app on the dealii-X tutorial stack's backend ([docs/run-dealiix-tutorial-stack.md](docs/run-dealiix-tutorial-stack.md)) |
| [immersx-tutorial-release.json](docker/presets/immersx-tutorial-release.json) | the platform image in the dealii-X tutorial stack (its default)                                                                     |

A test checks that every field of every file in `docker/presets/` is a valid setting.

# Packaging

After `npm ci`, run the command for your operating system. Each command builds the desktop app before packaging it.

### Linux (Debian / Ubuntu)

```bash
npm run make:deb    # package into a .deb distributable
```

#### Install

Double-click the `.deb` file to open it in the App Center, or install from the terminal:

```bash
sudo dpkg -i out/make/deb/x64/coral_*_amd64.deb
```

#### Uninstall

```bash
sudo apt remove coral
```

### macOS

Run `npm run make:dmg` on macOS with the Xcode command line tools. The DMG
and ZIP under `out/make/` contain the same signed app. By default, local
and CI builds use an ad hoc signature. Gatekeeper can still block a download.
If macOS cannot verify the developer, follow the
[macOS installation guide](site/src/content/docs/platform/installation.md#open-coral-on-macos)
to check the DMG before choosing **Open Anyway**. Discard any copy that
macOS flags as damaged or malicious.

For distribution, install a **Developer ID Application** certificate and its
private key, then [store notarization credentials](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)
with `xcrun notarytool store-credentials`. Run
`CORAL_MAC_NOTARY_PROFILE=profile-name npm run make:dmg` with that profile.
Forge signs the app with Developer ID, submits it to Apple and staples the
ticket before building the installers. A signing or notarization failure stops the build.

To enable this for tag pushes and published releases, set the GitHub Actions
secrets `MAC_CERTIFICATE_BASE64` (base64-encoded .p12), `MAC_CERTIFICATE_PASSWORD`,
`APPLE_ID`, `APPLE_TEAM_ID` and `APPLE_APP_SPECIFIC_PASSWORD`, then set the
repository variable `CORAL_MAC_SIGN_RELEASES` to `true`. The packaging workflow
checks the app inside the final DMG and verifies the ticket and Gatekeeper
assessment for notarized releases.

### Windows

Run `npm run make:exe` on Windows. The Squirrel installer is the setup executable under `out/make/squirrel.windows/x64/`.

# CI/CD

### GitHub Actions

The [desktop container workflow](.github/workflows/docker-publish.yml) publishes
`ghcr.io/2listic/coral:main` for Linux amd64 and arm64. It runs the Electron
app through noVNC on port 6080. Mount desktop preferences at `/var/lib/coral`.
The C++ runtime has its own image at `ghcr.io/2listic/coral-cpp:main`.

The GitHub Actions workflows are defined in the [.github/workflows](.github/workflows) directory:

- **[ci.yml](.github/workflows/ci.yml)**: runs on every push and pull request to `main` — Svelte type check (`npm run check`), Electron type check (`npm run check:electron`), unit tests (`npm run test`), and Tier 1 E2E tests (`npm run test:e2e`). No Docker required.
- **[e2e-remote.yml](.github/workflows/e2e-remote.yml)**: runs on every push and pull request to `main` — checks out the `coral-remote-server` submodule using a read-only SSH deploy key (stored as the `CORAL_REMOTE_SERVER_DEPLOY_KEY` repository secret), builds its Docker image, starts the container, and runs Tier 2 E2E tests (`npm run test:e2e:remote`) covering auth and project-management flows.
- [Coral packages](.github/workflows/packages.yml) builds a Debian package for Linux x64, a DMG for Apple silicon and a Windows x64 setup executable. Each installer includes the Node.js orchestrator and runtime. The optional `coral-backend.tar.gz` contains the Python orchestrator and its schemas. Open the [workflow run](https://github.com/2listic/coral/actions/workflows/packages.yml) and download the installer under **Artifacts**. Pull requests, pushes to `main` and manual runs provide these downloads until the repository’s artifact retention limit expires (currently one day).

### Creating a Release

Publish a release on GitHub or push a version tag as shown below. The workflow builds from the tag and attaches all three installers and the backend archive to the [release](https://github.com/2listic/coral/releases/latest). A tag push creates the release if needed. Reruns fill in missing installers and preserve existing assets. Use a new version tag for a new build.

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

The **Electron Slurm reconnect** CI job runs the same test on a private
Compose network. It builds the scheduler stage of `Dockerfile.coral`,
without fetching a C++ runtime. The test job runs `/bin/sh` on Slurm.
The runner creates a temporary client key, reads the host public key from
the scheduler container, and connects through a loopback-only port. The
test verifies the node status, log and result bytes after restart and
cancels a second job. The CI artifact contains the two job and run IDs,
the output revision and scheduler logs.
