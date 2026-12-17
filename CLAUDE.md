# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

DealiiX Platform is an Electron + Svelte 5 desktop application for building and executing computational graphs. It provides a visual node-based editor (using @xyflow/svelte) that discovers a workflow backend and its node registry. The Python reference service can delegate stages to CORAL or standalone executables.

## Code Conventions

- **File declaration order**: In `.ts` / `.svelte.ts` modules, place exported (public) functions before private helpers. Private helpers go at the bottom, separated by a `// ── Private helpers ──` banner comment. This lets readers see the public API first without scrolling past implementation details.
- **Documentation**: Every exported function must have a concise JSDoc block with `@param` tags for each parameter, a `@returns` tag, and `@throws` for any thrown errors. Inside the function body, add inline comments only where the logic is non-obvious — hidden constraints, subtle invariants, or unintuitive decisions.
- **Svelte 5 writable `$derived`**: Since Svelte 5.25, `$derived` values can be temporarily overridden by reassignment and reset automatically when their dependency changes. Prefer `$derived(prop)` over `$state(prop)` + `$effect` for form fields that derive from props — it is writable, stays in sync, and avoids the lint warning `state_referenced_locally`. Use `onClose` on `<Modal>` to reset dirty values on cancel rather than tracking visibility with an effect.
- **Renaming files**: Always use `git mv <old> <new>` to rename files so git tracks the rename rather than treating it as a delete + add. Never delete a file and recreate it manually when the intent is a rename.
- **Explicit else-if over bare else**: When branching on enum-like string unions (e.g. `location === 'local' | 'remote'`, `backendKind === 'coral' | 'executable'`), always use `else if (x === '...')` rather than a bare `else`. This makes the covered cases self-documenting and avoids silently swallowing future variants.

## Git Commit Style

Commit messages use a short subject line followed by a bullet list. Each bullet is prefixed with a conventional commit type:

```
Fix/refactor: short summary of the overall change

- fix: specific bug that was corrected
- refactor: code restructured without behaviour change
- feat: new capability added
- docs: documentation or CLAUDE.md update
- chore: tooling, config, or dependency change
```

If the change is self-contained and the subject line already says everything a reader needs, skip the bullet list — a single-line commit message is enough.

Rules:

- No `Co-Authored-By` trailer, no "Generated with Claude Code" attribution
- Keep the subject line concise — detail goes in the PR description, not the commit
- Use sentence case, no trailing period

## Pull Request Procedure

Open PRs with `gh pr create`. Use the template at `.github/PULL_REQUEST_TEMPLATE.md` as the body — it has:

- `It closes #<issue>` — issue reference at the top
- `## Overview` — high-level goal, motivation, and any constraints a reviewer needs
- `## Summary` — bullet list of concrete changes, each prefixed with a conventional commit type
- `## Test plan` — markdown checklist of steps to verify the change
- `- [ ] Update CHANGELOG` — reminder checklist item (appears just after the issue reference, before `## Overview`)

## Working files

Temporary files produced during a session — plans, drafts, issue breakdowns, scratch notes — go in `.ai/`. The directory is gitignored, so nothing there is ever committed.

## Documents for external readers

In documents read outside the team (deliverables, EU reviewers, work-package partners), cite repository files by full GitHub URL, e.g. `https://github.com/2listic/dealiiX-platform/blob/main/docs/remote-setup.md`. In LaTeX wrap it in `\url{...}`.

## Changelog

Update `CHANGELOG.md` under `## [Unreleased]` alongside every commit that touches user-visible behaviour or project structure. Add entries under the appropriate section heading (e.g. `### SSH communication`, `### UI/UX`, `### Electron-Backend`). Write in plain prose — concise, general, no specific file names unless essential for clarity. Do not reference internal implementation details or refactors that have no user-visible effect. Prefix each entry with a link to the PR that makes the change (`[#N](https://github.com/2listic/dealiiX-platform/pull/N)`), not the issue it closes; the PR links back to the issue.

## Architecture

### Desktop Application (Electron + Svelte 5)

- `electron/main.ts` - Electron main process, handles IPC for SSH connections, theme switching, external URLs
- `electron/preload.ts` - Context bridge exposing `window.electron` API (send, on, invoke, getFilePath)
- `electron/utils/sshConnections.ts` - SSH utilities using ssh2 library
- `src/` - Svelte 5 frontend with runes-based reactivity
- `src/lib/` layout: layers `components/`, `stores/`, `types/`, `requests/`, `data/`; domains `graph/` (network ↔ canvas conversion, network nodes, connections, layout), `parameters/` (parameter files, their nodes and ports), `registry/`, `execution/` (SSH, Slurm, MPI, execution probes), `orchestration/` (run and pipeline scheduling, materialization), `vtk/`; `utils/` holds only helpers with no app imports; `testing/` holds test-only helpers (`protocolErrors(schema, document)` validates a document against `schemas/`).

### Submodules (separate repos)

- `coral/` - C++ computational graph library using deal.II, builds `coral/build/core/coral` (CLI binary) and `coral/build/backends/dealii/libcoral_backend_dealii.so` (deal.II plugin)
- `coral-remote-server/` - Go REST API server for project management and authentication
- `coral-visualizer/` - Python Flask app for VTK file visualization

## Data Flow & Protocols

The desktop discovers a workflow service through `describe`. Its registry publishes named input and output ports. The desktop saves and submits the canonical [workflow document](schemas/workflow-v1.schema.json). A backend adapter translates that document to its execution engine. The [v1 contract](schemas/workflow-contract-v1.md) defines discovery, named ports, validation and execution.

The canvas and CORAL adapter also work with the [native registry](schemas/native-registry.schema.json) and [native network](schemas/network.schema.json). The positional examples below describe this representation.

**Key conversion functions** in `src/lib/graph/graphParser.ts`:

- `nodesFromProtocolToFlow()` / `edgesFromProtocolToFlow()` - Convert CORAL network format → @xyflow format
- `parseGraphToProtocol()` - Convert @xyflow format → CORAL network format
- `parseGraphWithQualifiedIds()` - Same as above but adds hierarchical `qualified_id` to all nodes and any `backend` identity supplied by the caller (used for export/save/download/execute)
- `addQualifiedIds()` / `removeQualifiedIds()` - Add/remove `qualified_id` fields recursively through nested network nodes
- `loadGraphFromProtocol()` - Load a graph from CORAL protocol format (renamed from `loadGraph()`)
- `importGraphFromProtocol()` - Full import pipeline: validate + strip qualified IDs + load. Returns `{ invalidEdges, registeredNetworkNodes }` for callers to toast.

### State Management

Stores use Svelte 5 runes (`.svelte.ts` files):

- `nodes.svelte.ts` - Central store for flow nodes/edges. Exports `getNodes()`, `getNodesSnapshot()`, `setNodes()`, `getEdges()`, `getEdgesSnapshot()`, `setEdges()`, `addNode()`, `addEdge()`, `removeNode()`, `updateLastNodeId()`.
- `registryStore.svelte.ts` manages node definitions. The active registry comes from the open child workflow or the root backend. The standalone editor uses the bundled registry. The workflow service publishes root definitions through `setServiceRegistry(data)`. Saved subnetworks use the separate `registered_network_nodes` store and appear in the palette when their backend ID matches the current registry.
- `graphStack.svelte.ts` - Navigation context stack for entering/exiting subnetworks. `graphStackState` has `breadcrumbs`, `canGoBack`, `currentLabel` reactive getters, plus `pushContext()`, `collapseToParent()`, `updateTopContext()`, `updateParentContext()`, `reset()` mutators, and `syncCurrent()` which snapshots the live canvas into the top stack entry before any navigation action. `graphHistoryState` exposes the per-level undo/redo API: `canUndo`/`canRedo` reactive getters; `checkpoint()` (single-step actions), `begin()`/`commit()` (multi-step gestures), `undo()`, `redo()`, `clearHistory()`. Each `GraphContext` holds `current: HistoryEntry` (navigation snapshot), `past: HistoryEntry[]`, and `future: HistoryEntry[]`.
- `graphNavigation.svelte.ts` - High-level subnetwork navigation actions built on top of `graphStack`. Exports `enterSubnetwork(nodeId)` (drills into a subnetwork node), `loadParentGraph()` (navigates back, persisting edits), and `renameCurrentSubnetwork(name)` (renames without navigating away).
- `nodeIdCounter.svelte.ts` - Isolated store for generating unique node IDs (`getNextNodeId()`). Kept separate from `nodes.svelte.ts` to avoid importing electron side-effects in utility/test contexts.
- `colorModeStore.svelte.ts` - Light/dark theme state. `colorModeState.value` (get/set) and `colorModeState.toggle()`. Setting automatically syncs to electron IPC (`set-theme`) and persists to electron-store under `colorMode`.
- `workflowService.svelte.ts` sends discovery, validation, submission and status requests through Electron. The registry declares editable configuration, exposed fields, dynamic ports and optional operations.
- `parameterNodeEditor.svelte.ts` edits instance configuration and revision-checked backend resources. An optional preview supplies inherited fields and a display message.
- `canvasRun.svelte.ts` validates and submits the same canonical workflow document. The backend materializes native inputs and schedules the stages. Keep installation settings, host paths and scheduler decisions in the backend.
- `frontendSettings.svelte.ts` manages frontend preferences. Root backend configuration is edited through the service. See the [integration guide](docs/backend-integration.md) and [workflow contract](schemas/workflow-contract-v1.md).

### Node Type System

Defined in `src/lib/types/nodeTypes.ts`. A single `NodeType` enum covers every `node_type` string emitted by either backend (C++ coral and coral-python):

- `ELEMENTARY_CONSTRUCTOR` / `PRIMITIVE` - Literal-value leaf nodes holding a directly-entered value (int, double, string, bool). C++ coral emits `elementary_constructor`; coral-python emits `primitive`. Both render an editable literal input field.
- `CONSTRUCTOR` / `EMPTY_CONSTRUCTOR` - Class constructors
- `ABSTRACT` - Abstract base classes
- `VOID_METHOD` / `VOID_CONST_METHOD` / `METHOD` / `CONST_METHOD` / `VOID_FUNCTION` / `FUNCTION` - Operations (member functions and free functions, void and non-void)
- `NETWORK` - Encapsulated computational graphs (see Network Nodes below)

`node_type` is only a rendering hint: it selects the canvas component (`FlowCanvas.svelte` `nodeTypes` map) and colour (`nodeColors` in `nodeTypes.ts`). Neither backend dispatches execution on it — nodes are identified by their `type` string. (coral-python's `primitive` vs C++ coral's `elementary_constructor` for the same literal-leaf concept is a known naming divergence; see `.ai/coral-python-integration/node-type-vocabulary-unification.md`.)

Connection validation (`src/lib/graph/connectionsValidation.ts`) enforces type compatibility between node outputs and inputs.

### How Nodes and Edges Work Together

The computational graph system connects nodes through edges, with strict type validation to ensure correct data flow.

#### Node Structure

The following positional conventions describe native CORAL data and canvas internals. Service discovery uses the [named port contract](schemas/workflow-contract-v1.md#discovery).

Each node in the system has:

- **`type`**: Identifier for the node class (e.g., `"Triangulation"`, `"DoFHandler"`, or `"coral::Network"`)
- **`base`**: Optional base class type (for inheritance)
- **`arguments`**: Array of argument definitions, each with:
  - `name`: Argument name
  - `type`: Data type (e.g., `"int"`, `"double"`, `"Triangulation"`)
  - `connection_type`: `"input"`, `"output"`, or `"pass_through"`
- **`inputs`**: Array of indices mapping to `arguments` array for input connections
- **`outputs`**: Array of indices mapping to `arguments` array for output connections, or `Outputs.SELF` (-1) for constructor/self-returning methods

#### Edge Structure

Edges connect node outputs to node inputs:

```typescript
{
  source: 123,           // Source node ID
  source_output: 0,      // Index into source node's outputs array
  target: 456,           // Target node ID
  target_input: 1        // Index into target node's inputs array
}
```

#### Connection Logic

When an edge connects two nodes:

1. **Source node output lookup**:
   - Check `sourceNode.outputs[edge.source_output]`
   - If value is `Outputs.SELF` (-1): The output type is `sourceNode.base ?? sourceNode.type` (the node itself)
   - Otherwise: The output type is `sourceNode.arguments[edge.source_output].type`

2. **Target node input lookup**:
   - Get `targetNode.arguments[edge.target_input].type`

3. **Type validation**:
   - Source output type must exactly match target input type
   - Validation happens in `validateGraphData()` in `src/lib/graph/graphParser.ts`

#### Example: Connecting Constructor to Method

```typescript
// Constructor node (creates Triangulation object)
{
  type: "Triangulation",
  node_type: "constructor",
  arguments: [
    { name: "dimension", type: "int", connection_type: "input" }
  ],
  inputs: [0],      // dimension is at arguments[0]
  outputs: [-1]     // Outputs.SELF - returns the Triangulation object
}

// Method node (operates on Triangulation)
{
  type: "Triangulation::refine_global",
  node_type: "void_method",
  base: "Triangulation",
  arguments: [
    { name: "self", type: "Triangulation", connection_type: "pass_through" },
    { name: "times", type: "int", connection_type: "input" }
  ],
  inputs: [0, 1],   // both self and times are inputs
  outputs: [-1]     // Outputs.SELF - returns the modified Triangulation
}

// Edge connecting them
{
  source: 1,        // Constructor node ID
  source_output: 0, // First output (SELF)
  target: 2,        // Method node ID
  target_input: 0   // First input (self parameter)
}
```

**Validation process**:

1. Source output: `outputs[0] === -1` (SELF), so type is `"Triangulation"`
2. Target input: `arguments[inputs[0]]` = `arguments[0]` = `{ type: "Triangulation" }`
3. Types match: ✓ `"Triangulation" === "Triangulation"`

#### Network Node Lookups

For network nodes (`type === "coral::Network"`):

- Node definitions are stored in the `networkNodes` section of `registryStore.svelte.ts` (not the standard `registry`)
- Lookup uses the node's `name` field: `getNetworkNodeDefinition(node.name)`
- Regular nodes use: `getNodeData(node.type)`

#### Network Nodes

Network nodes (`node_type: NodeType.NETWORK`) encapsulate entire computational graphs as reusable components:

- **Free Inputs/Outputs**: Only unconnected inputs/outputs become the network node's external interface
- **Arguments, inputs, outputs**: Those fields are optional for network nodes. In the case they are present they must follow the rules below.
- **Arguments Array**: The order of the contained objects must follow the order of the ids of the internal nodes.
- **Index Mapping**: As for other nodes, each node's `inputs[i]` contains an index into its `arguments` array
  - Example: `inputs: [0, 2, 5]` means arguments at indices 0, 2, and 5 are inputs
  - Edges reference these via handles: `targetHandle: "input-1"` connects to `arguments[inputs[1]]`
- **Pass-through Arguments**: An argument with `connection_type: 'pass_through'` stays the same only if both input and output are free for the same internal node. On the contrary if one of internal `pass_trough` is connected, then at the netwrok node level the argument will be marked with a `connection_type: 'input'` or `output`.
- **Value Field**: Contains the sub-graph as a `Network` object. The value is stripped from node data when on canvas and restored during export via `parseGraphToProtocol()`.
- **Qualified IDs**: On export/save/download, `addQualifiedIds()` adds a `qualified_id` field to every node encoding its position in the nesting hierarchy (e.g., `"12_3"` for node 3 inside network node 12). Removed on import via `removeQualifiedIds()`.
- **Creating Network Nodes**: Use `createNetworkNodeDefinition(name, nodes, edges)` from `networkNode.ts` (takes snapshot arrays, not reactive state)
  - The function automatically identifies free inputs/outputs by checking which connections have no edges
  - `analyzeNetworkBoundary(nodes, edges)` from `networkNode.ts` returns the boundary analysis (free inputs/outputs, internal edges) without constructing the full definition
  - Results can be added to the `networkNodes` store via `addNetworkNode(key, nodeData)` from `registryStore.svelte.ts`
- **Canvas-level subnetwork operations** (`src/lib/graph/networkNodeCanvas.ts`): Higher-level operations that work directly on the live canvas state:
  - `explodeNetworkNodeInGraph(nodeId)` — replaces a network node with its constituent nodes/edges, rewiring external connections
  - `collapseSelectionToSubnetwork(name, selectedNodeIds)` — collapses a set of selected nodes into a new named network node
  - `flattenSelectedSubgraphs(selectedNodeIds)` — recursively flattens nested subgraphs within a selection in-place
  - `isNetworkCanvasNode(node)` — type guard for subnetwork canvas nodes
- **Subnetwork Navigation**: `enterSubnetwork(nodeId)` and `loadParentGraph()` from `graphNavigation.svelte.ts` handle drilling into / back out of subnetworks. The graph stack (`graphStackState` in `graphStack.svelte.ts`) holds a `GraphContext` per level (label, current, past, future, parentNodeId). Always call `graphStackState.syncCurrent()` before reading stack state — it snapshots the live canvas into the top context.

## Common Commands

### Development

```bash
npm run dev          # Compile electron TS + build frontend (dev) + run Electron
npm run dev:vite     # Run frontend only with hot-reload
npm start            # Run Electron (requires already-built electron + frontend)
npm start:debug      # Run Electron with Chrome DevTools debugger on port 9229
```

### Build & Package

```bash
npm run build:electron   # Compile electron TypeScript to dist-electron/
npm run build            # Compile electron TS + build frontend to dist/
npm run make:deb         # Package for Linux (.deb)
npm run make:dmg         # Package for macOS (requires macOS)
```

### Code Quality

```bash
npm run lint             # ESLint check
npm run lint:fix         # ESLint with auto-fix
npm run check            # svelte-check (frontend TypeScript + Svelte)
npm run check:electron   # tsc --noEmit for the electron main process
npm run format           # Prettier format
```

### Unit Tests

```bash
npm run test                                          # Run all unit tests
npx vitest run src/lib/graph/graphParser.test.ts      # Run a single test file
```

Test files follow the pattern `src/**/*.test.{js,ts}` or `electron/**/*.test.ts`. Tests run in a Node environment with Svelte plugin and `browser` resolve conditions (no globals — use explicit imports from `vitest`).

### E2E Tests (Tier 1 — Playwright + Electron)

```bash
npm run test:e2e:build                    # build + run (recommended locally)
npm run test:e2e                          # run only (CI, or after a manual build)
npx playwright test e2e/canvas.spec.ts   # run a single spec file
```

Tests live in `e2e/`. Shared fixtures (Electron launch + window ready) are in `e2e/fixtures.ts`.

**Key config** (`playwright.config.ts`): `workers: 1` — one Electron instance shared across all tests (cold-start paid once); `retries: 1` — one automatic retry per test. On failure Playwright writes screenshot, video (first retry), and trace to `test-results/`.

**Retrieving CI artifacts** via gh CLI:

```bash
gh run list --branch <branch>                          # find the run ID
gh run download <run-id> --name e2e-test-results       # download artifact
npx playwright show-trace test-results/<dir>/trace.zip # view trace
```

Artifacts are retained 7 days and are also available under the **Artifacts** section of each run in the GitHub Actions UI.

### Docker (SSH + Slurm testing)

```bash
docker compose up -d                           # Start containers
ssh -p 2222 root@localhost                     # SSH to container
docker exec -it coral-ssh-slurm bash           # Shell in container
```

**Build Coral in container:**

```bash
cd /app && cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build
```

## Key Technical Details

- **Svelte 5 runes**: Uses `$state`, `$derived`, `$effect` for reactivity (not legacy stores). Use `$state.snapshot()` when passing reactive state to non-reactive contexts. See Code Conventions for the writable `$derived` pattern.
- **Parameter file formats** (`src/lib/parameters/parameterFileFormat.ts`): Shared utility (imported by both the Svelte frontend and the Electron main process) for parsing and serialising parameter files in JSON or deal.II `.prm` format. Key exports: `parseParametersFileWithFormat(content, fileName?)` (auto-detects format via content sniffing), `serializeParametersFile(tree, fileName?)` (format derived from the filename extension) and `serializeParametersAs(tree, format)` (format given explicitly, e.g. the one detected from the content), both stripping the UI-only `__extra` flags; `markAsExtra(node)` (deep copy flagged `__extra`, i.e. deletable in the editor); `getParameterProbeFileNames(fileName)` (returns JSON candidate first, then PRM). **JSON is always preferred over PRM** when probing an executable — JSON carries rich metadata (validation patterns, default values, documentation) while PRM stores every value as plain text. Format detection uses content sniffing first, filename extension second.
- **IPC channels**: `execute-ssh-with-key`, `export-graph-ssh`, `set-theme`, `open-external-url`, `upload-file-ssh`, `store:get`, `store:set`, `store:remove`
- **Settings preset**: at startup, before the window opens, `applyStartupSettings()` (`electron/utils/startupSettings.ts`) brings the stored settings up to date with the _supplied_ settings — `createDefaultSettings()` overlaid with the JSON preset file named by `DEALIIX_SETTINGS_PRESET`, if any (`buildSuppliedSettings` in `src/lib/execution/settingsPreset.ts`). A field follows the supplied value while it still holds what was supplied at the previous launch (recorded under `settings_supplied`); a value the user changed stays (`applySuppliedSettings`). The preset's `selection` is written to `execution_selection` only when none is stored. `parseSettingsPreset` drops, and logs, preset fields the defaults do not have. The defaults hold only values true of any installation (empty remote target, port 22); deployment values live in `docker/presets/*.json` — `dev-stack.json` (this repository's compose stack) is the default of `npm run dev`, `npm start` and `npm run start:debug` (another preset: `DEALIIX_SETTINGS_PRESET=docker/presets/<file> npm start`; `dev-stack-executable.json` and `immersx-desktop.json` match their guides) and is set by both e2e fixtures — and `settingsPresetFiles.test.ts` checks every preset file applies all its fields.
- **Platform image**: `docker/platform.Dockerfile` (context: repository root, limited by `docker/platform.Dockerfile.dockerignore`) runs the app under Xvfb, served by noVNC on port 6080; `docker/platform-entrypoint.sh` starts it with `docker/presets/immersx-tutorial-release.json` (the dealii-X tutorial stack) unless `DEALIIX_SETTINGS_PRESET` is set.
- **Electron storage keys** (`electron/utils/storage.ts`): `access_token`, `username`, `settings`, `settings_supplied`, `colorMode` (default: `'light'`), `registered_nodes` (per-location `{ local, remote }`), `registry_backends` (per-location registry header), `registered_network_nodes`, `execution_parameters` (per-location params), `execution_selection` (active `location`/`backendKind`), `jobs`, `jobIdMap`
- **Electron TypeScript build**: `electron/**/*.ts` files are compiled by `tsc` (not Vite) to `dist-electron/`. The main process uses `tsconfig.electron.json` (ESM output); the preload uses `tsconfig.electron.preload.json` (CJS output, required by Electron's sandboxed preload context). `dist-electron/` is gitignored. Type declarations for `ssh2` (which ships no `.d.ts`) live in `electron/types/ssh2.d.ts`.
- **Git hooks (Husky)**: On commit — `npm run lint` and `npm run check:electron` (failures abort), then `lint-staged` runs Prettier on staged files only and re-stages the formatted result, so formatting changes land in the same commit.
- **CI (GitHub Actions)**: All workflows run `npm run check` (svelte-check), `npm run check:electron` (electron tsc), and `npm test`. Workflow files: `.github/workflows/ci.yml`, `.github/workflows/release-linux.yml`, `.github/workflows/release-macos.yml`.
- **API requests**: All authenticated requests go through `src/lib/requests/api.js` which auto-attaches the Bearer token. Throws `ApiError` (with `.status` and `.data`) on non-2xx responses. Project CRUD ops are in `src/lib/requests/projects.js`.
- **Canvas node creation**: `createCanvasNode(template, position, options?)` in `src/lib/graph/canvasNodeUtils.ts` creates a new @xyflow Node from a registry template. `getOutputTypeAndName(sourceNode, sourceHandle)` resolves the type/name for a source handle during drag-to-connect.
- **Auto-layout**: `applyAutoLayout(nodes, edges, direction?)` in `src/lib/graph/autoLayout.ts` repositions nodes using the dagre rank-based algorithm (`'LR'` by default). Call after loading or structurally modifying a graph when node positions aren't provided.
- **Registry validation**: `filterValidNodes(registry)` in `src/lib/registry/registryValidator.ts` validates a raw registry payload from CORAL, returning a `[validRegistry, skippedKeys]` tuple. Used when loading the registry at startup to skip malformed entries.
- **Key type enums** (`src/lib/types/`): `ConnectionType` (INPUT/OUTPUT/PASSTHROUGH), `ExecNodeStatus` (FAILED/SUCCEEDED/RUNNING), `JobStatus` (COMPLETED/FAILED/PENDING/RUNNING), `nodeColors` (maps node types to CSS colors), `HIDDEN_SIDEBAR_NODE_TYPES` (excludes ABSTRACT and NETWORK from sidebar listing).
- **Slurm batch scripts**: `buildSbatchScript()` in `src/lib/execution/sbatchScript.ts` builds every sbatch script — coral or executable, MPI or serial — from one shape: the `#SBATCH` header, plus a launcher prefix before the command. MPI adds `--nodes`/`--ntasks-per-node` (from `JobConfig`; defaults 1 node, 4 tasks/node, 01:00:00 time limit) and the launcher; serial jobs get neither. The two remote submit functions in `sshMessages.ts` call it directly with their own command string (the executable one shell-quotes its paths). The `.sh` templates and their Vite `?raw` imports are gone.
- **MPI launcher**: how ranks are started is a per-target setting (`mpiLauncher` on `ExecutionTargetSettings`: `kind: 'srun' | 'mpirun'` plus optional `extraArgs`). Defaults live in `createDefaultSettings()` (remote `srun`, local `mpirun`) and are backfilled into older stored settings by `normalizeStoredSettings()` in `settingsStore.svelte.ts`. Remote Slurm launchers take their rank count from the allocation; local `mpirun` receives the process count from the Run dialog. Local launcher arguments are converted to argv without a shell, while remote arguments remain script text. Probes check the configured remote launcher and local `mpirun` separately.
- The single sidebar Run button (`SidebarButtons.svelte`) is context-aware: in single mode it opens `JobConfigModal.svelte` (renamed from `MpiConfigModal.svelte`) — which shows remote MPI fields (nodes, tasks/node) or local MPI fields (processes) only when MPI is enabled, always shows the time limit field for remote runs, plus an optional run-name field (local and remote) used to name the run's output folder, and calls `runSingle`; in pipeline mode it opens `PipelineRunNameModal.svelte` and calls `runPipeline`. The pipeline stage/import-export controls also live in `SidebarButtons` (shown in pipeline mode), so `PipelineCanvas.svelte` is a pure canvas. Execution location/mode are chosen from the interactive `ExecutionBadge.svelte` dropdowns in the top-right overlay (`App.svelte`), not from Settings.
- **MPI graph payload**: When MPI is enabled, `withMpiPlugin()` in `sshMessages.ts` injects, at launch, a `plugin: { MPI: { enabled: true, max_num_threads: 1 } }` block at the top of the exported network JSON, as required by CORAL for MPI initialization.
- **Node execution status**: `getNodesExecutionStatus(location, jobIdInternal)` reads files from `/app/shared-data/nodes-exec-status/<internalJobId>/` on the remote server (or the local run dir), returning a `Map<qualifiedNodeId, string[]>` of status sequences (e.g. `'running'`, `'succeeded'`, `'failed'`). Like `getOutFileContent(location, jobId)`, it takes the execution location explicitly (callers pass `executionSelectionState.location`).

## Git Workflow

Clone with submodules:

```bash
git clone --recursive <repo>
# Or if already cloned:
git submodule update --init --recursive
```
