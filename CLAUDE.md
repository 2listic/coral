# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Coral is an Electron + Svelte 5 desktop application for building and executing computational graphs. It provides a visual node-based editor (using @xyflow/svelte) that discovers a workflow backend and its node registry. The Python reference service can delegate stages to CORAL or standalone executables.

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

In documents read outside the team (deliverables, EU reviewers, work-package partners), cite repository files by full GitHub URL, e.g. `https://github.com/2listic/coral/blob/main/docs/remote-setup.md`. In LaTeX wrap it in `\url{...}`.

## Changelog

Update `CHANGELOG.md` under `## [Unreleased]` alongside every commit that touches user-visible behaviour or project structure. Add entries under the appropriate section heading (e.g. `### SSH communication`, `### UI/UX`, `### Electron-Backend`). Write in plain prose — concise, general, no specific file names unless essential for clarity. Do not reference internal implementation details or refactors that have no user-visible effect. Prefix each entry with a link to the PR that makes the change (`[#N](https://github.com/2listic/coral/pull/N)`), not the issue it closes; the PR links back to the issue.

## Architecture

### Desktop Application (Electron + Svelte 5)

- `electron/main.ts` starts the desktop, registers IPC handlers and loads frontend preferences.
- `electron/preload.ts` exposes the `window.electron` context bridge, including the workflow service and frontend settings.
- `electron/utils/workflowService.ts` exchanges v1 requests and responses with the selected backend. The backend owns execution, including SSH, MPI, scheduling and status reporting.
- `src/` - Svelte 5 frontend with runes-based reactivity
- `src/lib/` contains `components/`, `stores/`, `types/`, `requests/` and `data/`. The editor uses `graph/` for canvas conversion and connections, `parameters/` for configuration, `registry/` for node definitions, `execution/` for desktop presets and external windows, and `vtk/` for the visualizer. The `testing/` helpers include `protocolErrors(schema, document)` for checking fixtures against `schemas/`.

### Submodules (separate repos)

- `coral-cpp/` - C++ computational graph library using deal.II, builds `coral-cpp/build/core/coral-cpp` (CLI binary) and `coral-cpp/build/backends/dealii/libcoral_backend_dealii.so` (deal.II plugin)
- `coral-remote-server/` - Go REST API server for project management and authentication
- `coral-visualizer/` - Python Flask app for VTK file visualization

## Data Flow & Protocols

The desktop discovers a workflow service through `describe`. Its registry publishes named input and output ports. The desktop saves and submits the canonical [workflow document](schemas/workflow-v1.schema.json). A backend adapter translates that document to its execution engine. The [v1 contract](schemas/workflow-contract-v1.md) defines discovery, named ports, validation and execution.

Offline editing uses the published registry in `src/lib/data/defaultNodes.json`. To update it, replace the native CORAL fixture in `test_files/native-default-nodes.json` and run `node scripts/generate-offline-registry.mjs`. The protocol tests check both schemas and verify that the generated definitions match the fixture.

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
npm run start:debug  # Run Electron with the main-process inspector on localhost:9229
npm start -- --backend mock  # Use an isolated profile and the mock backend
```

### Build & Package

```bash
npm run build:electron   # Compile electron TypeScript to dist-electron/
npm run build            # Compile electron TS + build frontend to dist/
npm run make:deb         # Package for Linux (.deb)
npm run make:dmg         # Package for macOS (requires macOS)
npm run make:exe         # Package for Windows (requires Windows)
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
- **Parameter files** use `src/lib/parameters/parameterFileFormat.ts` for JSON and deal.II `.prm`. Detect the format with `parseParametersFileWithFormat` and use `serializeParametersFile` or `serializeParametersAs` to strip UI-only `__extra` flags on export.
- **IPC** routes workflow files, profiles, service requests and subscriptions through `workflow:*`. Desktop preferences use `frontend-settings:*` and `settings:import-file`. The remaining utility handlers are `pick-save-path`, `read-local-parameter-file`, `write-local-parameter-file`, `save-parameters-file`, `open-external-url`, `store:get`, `store:set` and `store:remove`.
- **Settings presets** under `docker/presets/` supply default visualizer and project server URLs. At startup `applyStartupSettings()` reads `CORAL_SETTINGS_PRESET` and preserves user overrides. Presets do not configure SSH, MPI, or workflow execution targets. Keep the preset format compatible with the Docker images and both E2E fixtures. Configure the execution service separately through Frontend Settings or `CORAL_BACKEND_COMMAND` and `CORAL_CONFIGURATION`.
- **Platform image**: `docker/platform.Dockerfile` (context: repository root, limited by `docker/platform.Dockerfile.dockerignore`) runs the app under Xvfb, served by noVNC on port 6080; `docker/platform-entrypoint.sh` starts it with `docker/presets/immersx-tutorial-release.json` (the dealii-X tutorial stack) unless `CORAL_SETTINGS_PRESET` is set.
- **Electron storage** in `electron/utils/storage.ts` holds `access_token`, `username`, `settings`, `settings_supplied`, `colorMode` for migration and `registered_network_nodes`. Frontend preferences live in `frontend.config.json`.
- **Electron TypeScript build** uses `tsconfig.electron.json` for main process ESM and `tsconfig.electron.preload.json` for sandboxed CommonJS preload. Both write to `dist-electron/`.
- **Git hooks (Husky)**: On commit — `npm run lint` and `npm run check:electron` (failures abort), then `lint-staged` runs Prettier on staged files only and re-stages the formatted result, so formatting changes land in the same commit.
- **CI (GitHub Actions)**: `ci.yml` runs the application checks. `packages.yml` builds Linux, macOS and Windows installers plus the Python backend and publishes them on releases.
- **API requests**: All authenticated requests go through `src/lib/requests/api.js` which auto-attaches the Bearer token. Throws `ApiError` (with `.status` and `.data`) on non-2xx responses. Project CRUD ops are in `src/lib/requests/projects.js`.
- **Canvas node creation**: `createCanvasNode(template, position, options?)` in `src/lib/graph/canvasNodeUtils.ts` creates a new @xyflow Node from a registry template. `getOutputTypeAndName(sourceNode, sourceHandle)` resolves the type/name for a source handle during drag-to-connect.
- **Auto-layout**: `applyAutoLayout(nodes, edges, direction?)` in `src/lib/graph/autoLayout.ts` repositions nodes using the dagre rank-based algorithm (`'LR'` by default). Call after loading or structurally modifying a graph when node positions aren't provided.
- **Registry validation**: `filterValidNodes(registry)` in `src/lib/registry/registryValidator.ts` validates a raw registry payload from CORAL, returning a `[validRegistry, skippedKeys]` tuple. Used when loading the registry at startup to skip malformed entries.
- **Canvas state** uses `ConnectionType` for port direction and `NodeType` for rendering. The workflow service reports execution state through `status` and the desktop subscribes through `window.electron.workflow`.

## Git Workflow

Clone with submodules:

```bash
git clone --recursive <repo>
# Or if already cloned:
git submodule update --init --recursive
```
