# Changelog

See [docs/changelog-template.md](docs/changelog-template.md) for formatting your changelog.

## [Unreleased]

### Workflows and integrations

- **Breaking change**. Both orchestrators now group settings under General, Execution environments, Workflow locations, Programs and Default node settings. [Migrate existing profiles](docs/migrate-v1-ports.md) before opening them. Choose a general executable, interpreter or v1 backend for each program. Set the stage limit to zero for unlimited concurrency within service and environment limits.
- New desktop profiles start with the bundled Node.js orchestrator on Linux, macOS and Windows. It shares the Python backend’s profiles and workflow protocol. Existing selections are preserved. Set **Backend command** to `builtin:node` to switch, or clear both backend fields for offline editing.
- [Serve a local backend over HTTP](docs/backend-integration.md#serve-a-local-backend-over-http) with `tools/coral-serve/coral-serve --backend DIR`. Each instance pairs one port and token with a v1 command. The Python demo now uses the same server. Migrate native launch commands to [the orchestrator service modes](backends/python/README.md#serve-the-orchestrator). Frontend Settings now calls the connections **Local HTTP backend** and **Remote HTTPS backend**.

- In a checkout, select `backends/python` or `backends/mock` in Frontend Settings. Direct commands now use `backends/python/src/orchestrator` and `backends/mock/src/backend.cjs`. The standalone archive still starts with `bin/coral-backend`.
- MCP can find concrete node types by category, operation, overload group and variant. The editor respects explicit groups across classes and methods.
- [#438](https://github.com/2listic/coral/pull/438) **Breaking pre-release v1 change.** Discovery uses the registry key as each type ID. Workflow instances retain `type`. Read results from the declared output ports and scalar status from `port_values`. File ports need explicit IDs. Regenerate offline signatures with the editor or MCP and rebuild plugins against the matching SDK. See the [workflow contract](schemas/workflow-contract-v1.md#type-ids-and-ports).
- [#437](https://github.com/2listic/coral/pull/437) In delegated C++ workflows, a connected value overrides the local fallback. Validation requires a source for each mutable input and allows its output to remain unused. MCP search hides abstract types and types that only hold results.
- [#435](https://github.com/2listic/coral/pull/435) Dashboards adapt to narrow windows and let you maximize a panel and restore it with Escape. Choose a style, text scale, layout, run details, plot palette and number format in **Frontend Settings → Dashboard**. Your preferences leave the saved workflow unchanged. The [dashboard guide](https://2listic.github.io/coral/manual/platform/dashboards/) shows the options on Sample analysis.
- [#421](https://github.com/2listic/coral/pull/421) Backend Settings shows optional fields and their descriptions inside each section. Select a row to add it; the **+** menu remains for entries you name.
- [#400](https://github.com/2listic/coral/pull/400) **Breaking MCP changes.** The desktop starts one authenticated endpoint at `http://127.0.0.1:38123/mcp` by default on fresh installs. Existing settings files require an explicit **Enable MCP** opt-in. Clients with the token can change backend settings and run workflows with your permissions. Clear **Enable MCP** in Frontend Settings and save to disable it. The server is now `coral-workflow` and resource URIs use `coral://` without aliases. Coral removes `/backend/mcp` and `orchestrator-admin.mjs` and ignores `*.mcp.json`. Replace `register_executable` with `add_configuration_entry` and `import_workflow_bash` with `import_workflow_source`. Source import requires a backend that supports the requested language. The Python and mock backends support node discovery and draft validation without saving. See the [client migration guide](tools/workflow-mcp/README.md#migrate-a-client-or-backend).
- [#422](https://github.com/2listic/coral/pull/422) **Run** now submits the current graph directly. A Slurm backend can queue a job and consume allocation time without another confirmation. Use **Validate** for a preflight check. File operations are under **File** and previous job actions are under **Latest run**.
- [#389](https://github.com/2listic/coral/pull/389) Exposed configuration fields use stable IDs in `instance_ports`. Imports reject `configuration_exposures`, `parameter_bindings` and path-based handles. Mark file resources with `parameter_resource: true`. Dashboard inputs now list a stage’s own fields before its exposed child fields.
- [#377](https://github.com/2listic/coral/pull/377) The browser demo shares the mock backend with Node and supports local and remote Python services. You can inspect workflows offline and activate them after reviewing their programs. The Python orchestrator accepts machine directory grants with `--permissions FILE` or trusted workflow programs with `--service-mode workflow`. The [Compose example](https://github.com/2listic/coral/raw/main/public/manual/examples/compose.yaml) uses the multi-platform backend image with read-only programs and writable work and run directories.
  - Desktop registry discovery sets `CORAL_REGISTRY_PROGRESS` and its previous name for one transition release.
  - `npm run dev`, `npm start` and `npm run start:debug` use `CORAL_DEFAULT_SETTINGS_PRESET` for the development fallback. An explicit `CORAL_SETTINGS_PRESET` takes precedence.
- [#419](https://github.com/2listic/coral/pull/419) Coral ignores the retired `settings.execution` section in custom presets and logs a warning. Set the backend command with `CORAL_BACKEND_COMMAND` and choose its configuration with `CORAL_CONFIGURATION`.
- [#403](https://github.com/2listic/coral/pull/403) The browser's local Python HTTP bridge now waits up to 180 seconds for a backend response and reports when that limit expires. Individual operations can time out sooner. The examples have their own icon.
- [#310](https://github.com/2listic/coral/pull/310) The manual documents desktop and backend settings, profile destinations, MCP connections and the AI Assistant. The web edition includes recorded tutorials and the PDF includes the generated settings and action references. The desktop reads `CORAL_BACKEND_COMMAND`, `CORAL_CONFIGURATION`, `CORAL_MCP_SOCKET` and `CORAL_SETTINGS_PRESET`, and still accepts the earlier names such as `DEALIIX_SETTINGS_PRESET`.
- [#420](https://github.com/2listic/coral/pull/420) Project owners can change existing collaborators between Read and Write. Saving one collaborator keeps the other pending edits.
- [#376](https://github.com/2listic/coral/pull/376) The desktop assistant reads the actions available to Pi for each request. You can also open a native Pi terminal.
- [#396](https://github.com/2listic/coral/pull/396) A Pi profile without a model shows "No model configured" and the assistant's configuration hint. Assistant errors appear after the messages that led to them, and the MCP connection, Pi profile and shortcuts in Frontend Settings appear as cards after the settings fields.
- [#416](https://github.com/2listic/coral/pull/416) Minimize or expand the chat without losing your draft. Stop a request or see when a proposal needs review even while minimized. The MCP and Pi settings cards can collapse and keep error notices visible.
- [#416](https://github.com/2listic/coral/pull/416) The assistant formats completed replies, shows the destination beside each link and opens web links in the default browser.
- [#375](https://github.com/2listic/coral/pull/375) Coral MCP clients can inspect and edit workflows, discover available tools and their prerequisites through `coral://actions/v1`, and see a confirmation after a canvas edit.

### Documentation and installation

- macOS packages now sign the finished Coral app so its signature matches its bundle metadata. The disk image uses a faint logo to keep both icon labels readable. [Release builds](README.md#macos) can use Developer ID and Apple notarization.
- [#411](https://github.com/2listic/coral/pull/411) The desktop app uses the name Coral and starts with a new preferences directory. Install the Linux package as `coral`. The desktop container is `ghcr.io/2listic/coral:main` and stores preferences under `/var/lib/coral`.
- [#399](https://github.com/2listic/coral/pull/399) Download Debian, macOS and Windows installers from the Coral website, GitHub Actions or the release page. Use **Select backend…** in Frontend Settings to connect a backend directory, including the JavaScript mock. The standalone Python backend includes matching schemas and prepares its environment on first use. Each desktop packaging command rebuilds the desktop app first. Packages exclude local environment files, run outputs and unrelated project folders.

- [#312](https://github.com/2listic/coral/pull/312) The C++ backend defaults now use the `coral-cpp` checkout and executable, including the tutorial container launchers.

- [#311](https://github.com/2listic/coral/pull/311) The Coral desktop and workflow platform now lives at `2listic/coral`. The C++ runtime lives at `2listic/coral-cpp`, and the documentation site is at [2listic.github.io/coral](https://2listic.github.io/coral/).

### Backend

- [#319](https://github.com/2listic/coral/pull/319) Primitives publish a `value` input port and delegated stages accept named inputs bound to their child inputs, in both reference services.

- [#280](https://github.com/2listic/coral/pull/280) When publishing encounters an existing permanent output, the error names the File and destination and explains the available run and overwrite policies.

- Discovery publishes named ports and both reference services enforce selection domain compatibility. The Python workflow service publishes port connection limits and exposes exclusive execution on stages that enable it in the backend profile.

- [#276](https://github.com/2listic/coral/pull/276) Add a Python backend for schema-driven workflows with scoped CORAL registries and status, logs and artifact access.
- [#276](https://github.com/2listic/coral/pull/276) Accept connections from an orchestrator graph to exposed parameters in an embedded CORAL workflow.
- [#276](https://github.com/2listic/coral/pull/276) Report execution progress for grouped workflows so the canvas can show their current state.
- [#276](https://github.com/2listic/coral/pull/276) Report the files, values and reusable stages that pass validation without running.
- [#276](https://github.com/2listic/coral/pull/276) Configure the MPI launcher, Slurm defaults and workflow collections on each execution host.

### Canvas-graph

- [#395](https://github.com/2listic/coral/pull/395) Undo, redo and Delete on the canvas work right after a dialog closes, instead of being ignored while it fades out.
- [#358](https://github.com/2listic/coral/pull/358) Exploding a subnetwork inside a group keeps the ports it exposed to the group's parent, so the group keeps those ports and their connections.
- [#319](https://github.com/2listic/coral/pull/319) A primitive's value is an input port with an inline field, editable until it is connected; while connected it shows its source, then the value received after a run.
- [#319](https://github.com/2listic/coral/pull/319) Inside a CORAL stage, a double-click on an unconnected configuration port makes it an input of the stage, saved under its parameter or node name.
- [#319](https://github.com/2listic/coral/pull/319) Save and reopen connections to exposed CORAL parameters using named stage inputs so the workflow service can validate and run them.
- [#299](https://github.com/2listic/coral/pull/299) Derive omitted reusable network interfaces during import before validating their external connections.

- [#277](https://github.com/2listic/coral/pull/277) Validate canvas connections against published port limits. Dragging a selection input onto the canvas creates a connected dropdown with the accepted choices.

- [#277](https://github.com/2listic/coral/pull/277) Use the existing graph editor, palette and configuration panels with the workflow service. Submit the saved graph and display the backend's run status and logs.
- [#277](https://github.com/2listic/coral/pull/277) Show exposed parameter inputs on the parent CORAL node so they can be connected from the orchestrator graph.
- [#277](https://github.com/2listic/coral/pull/277) Open VTK datasets from File nodes and string literals in the configured CORAL Visualizer.
- [#277](https://github.com/2listic/coral/pull/277) Show in green the nodes that pass validation and need no execution, including reusable stages.
- [#277](https://github.com/2listic/coral/pull/277) Name new nodes connected to exposed CORAL inputs after the parameter, keeping the full path on the destination port.
- [#277](https://github.com/2listic/coral/pull/277) Keep verified nodes green while submitting the same workflow. Distinguish replaying a saved workflow from running the current graph.
- [#277](https://github.com/2listic/coral/pull/277) Center run logs within the visible canvas when the node palette is open.

- [#258](https://github.com/2listic/coral/pull/258) Graphs can be selected and imported directly from JSON files in the configured remote working directory.
- [#258](https://github.com/2listic/coral/pull/258) Every overload of a registry function is offered in the sidebar and in the connected-node suggestions, saved under Coral's signature key; graphs saved with a free function's plain name no longer load. The bundled default registry, used when no registry has been loaded from Coral, is regenerated from Coral's deal.II plugin, with its labels and signature keys.
- [#299](https://github.com/2listic/coral/pull/299) Editing or renaming a subnetwork now updates every canvas instance that uses it and removes edges that no longer match the shared interface.

- [#226](https://github.com/2listic/coral/pull/226) Graph import, connections, and connection suggestions accept concrete derived values and their ancestors, preserving concrete types through pass-through nodes. Compiler-specific C++ type spellings are matched consistently with Coral.

- [#216](https://github.com/2listic/coral/pull/216) Fixed the canvas rejecting edges the backend actually accepts: an `any`-typed output can now be wired into a typed input, not just the reverse, and a `bool` or `int` value can be wired into a `float` input. Applies to loading a graph, drawing connections by hand, and the drag-to-connect suggestions.
- [#226](https://github.com/2listic/coral/pull/226) Parameter-file nodes can now be edited from the graph, expose selected parameters as graph ports, and materialize connected values in the per-run copy while keeping frontend-only metadata out of the backend graph.
- [#277](https://github.com/2listic/coral/pull/277) Existing CORAL resource bindings open in the gear and use a per-run copy. New workflows generate PRM, JSON or YAML with **Parameters** and pass the result through a File port.

### Project-Structure

- [#276](https://github.com/2listic/coral/pull/276) The Python workflow service, its requirements and examples live in the top-level `backend/` directory.
- [#263](https://github.com/2listic/coral/pull/263) Define the workflow contract and schemas, including scoped type signatures, named input and output ports, selection domains and the minimum execution service.
- [#289](https://github.com/2listic/coral/pull/289) Each schema has a generated Markdown reference page listing its fields with their types, required flags, descriptions and allowed values. The pages are regenerated when a commit changes a schema, and CI checks that they match.

- [#257](https://github.com/2listic/coral/pull/257) The frontend's shared modules are grouped by domain: graph editing, parameter files, execution and orchestration each have their own folder, next to the registry and VTK folders, and the general utilities folder keeps only helpers with no application dependencies.
- [#213](https://github.com/2listic/coral/pull/213) Added a top-level `examples/` folder for sample graphs, parameter files, and executables meant to be loaded and explored rather than used by the test suite, organised into `graphs/`, `parameters/`, and `executables/` subfolders. It now holds the deal.II step-40 Laplace example with MPI enabled and the step-4 Poisson example (2D and 3D) under `graphs/`, a couple of sample parameter trees (including a step-70 one in both `.prm` and JSON form) under `parameters/`, and the step-70 executable source (previously under `local_runs/step-70`) under `executables/`.

### Documentation

- Publish the Coral documentation site with GitHub Pages.
- [#264](https://github.com/2listic/coral/pull/264) The ImmersX guide, now `docs/run-dealiix-tutorial-stack.md`, runs on the dealii-X tutorial stack instead of the ImmersX `dealiix-tutorial` branch: the platform in the browser, or the desktop app on the stack's backend, next to this repository's stack if needed. It lists the backend's other plugins, including Coral's deal.II backend, and how to run other versions of the stack's images, published or built locally from a branch. The ImmersX presets use the ImmersX image's own plugin path.
- [#258](https://github.com/2listic/coral/pull/258) New developer note `docs/developer/unified-node.md` on the canvas node: its name and buttons, the status and actions of overload families, its port rows, and how families narrow to one variant.
- [#239](https://github.com/2listic/coral/pull/239) New guide `docs/run-dealiix-tutorial-stack.md` for running graphs with parameter files end to end: the platform connects to the prebuilt Coral + ImmersX images from the ImmersX `dealiix-tutorial` branch, with Slurm and SSH, in place of this repository's Slurm and visualizer containers. Two ready-made ImmersX graphs in `examples/graphs/`, one with a parameter file and one with two chained files, go with it.

### Pipelines

- [#231](https://github.com/2listic/coral/pull/231) Pipelines can now run locally. Each stage starts once all of its parent stages have completed, independent branches run in parallel, and a failed stage cancels the stages that depend on it. When the location is local, stage cards ask for a number of processes and have no time limit. Each stage card and its run notifications show the stage id, which is also the name of the stage's output folder. Closing the app stops a local pipeline: stages that have not started yet never run. A new guide explains how to build and run pipelines.
- [#231](https://github.com/2listic/coral/pull/231) CORAL stages now always run with the CORAL binary and plugin configured in Settings for the location the pipeline runs on. Previously each stage kept the paths in use when it was added, which could not be seen or changed on the stage, so a pipeline imported from another machine ran with that machine's paths. New executable stages now start with the executable path and parameters file name of the active location rather than always the remote ones.
- [#222](https://github.com/2listic/coral/pull/222) Executable pipeline stages gain the MPI controls CORAL stages already had, so a stage can request its own nodes and tasks per node.
- [#222](https://github.com/2listic/coral/pull/222) A blank or malformed time limit on an executable stage is now reported in the canvas before the run starts, matching CORAL stages — previously it was accepted and the stage failed at submission with a scheduler error.
- [#222](https://github.com/2listic/coral/pull/222) Importing a pipeline exported by an older version now fills in settings that did not exist when the file was written, instead of leaving them unset.
- [#213](https://github.com/2listic/coral/pull/213) Fixed local single runs not honouring the run-name field the same way remote runs do: a local coral run previously wrote its files flat into the configured working directory instead of an isolated per-run subfolder, and a local executable run's subfolder was always named after the internal job id, ignoring any run name. Both now get an isolated subfolder named from the run name (or a timestamp, if left blank), matching remote.
- [#208](https://github.com/2listic/coral/pull/208) You can now give a single run or a pipeline run a custom name before submitting (remote mode); it's used to name the run's output folder instead of a bare timestamp, making it easy to find on disk or in the visualizer. Leaving the name blank keeps today's timestamp-based naming. If the same name is submitted twice, the second run gets a unique suffix instead of overwriting the first. The Jobs table also gains a "Working Directory" column so you can see where each job's files landed.
- [#208](https://github.com/2listic/coral/pull/208) The Pipeline editor gains "Export pipeline" and "Import pipeline" buttons: export downloads the current pipeline (all stages, connections, and per-stage settings) as a JSON file; import loads one back in, replacing the canvas.
- [#206](https://github.com/2listic/coral/pull/206) Continues decoupling pipeline orchestration and job submission from the rest of the app: each pipeline stage (and single run) now captures its own CORAL binary/plugin path or executable path at creation time instead of reading Settings when the job is submitted, so changing Settings later no longer retroactively affects an already-configured stage. Also fixed a bug where firing off single coral/executable runs back-to-back (remote or local) could clobber the previous run's job files; each run now gets its own isolated working subdirectory, matching the isolation pipeline stages already had.
- [#205](https://github.com/2listic/coral/pull/205) New pipeline editor: a higher-level visual DAG whose nodes are whole CORAL graphs or standalone executables, connected by ordering dependencies. A central "Pipeline editor" view (toggled from the top-right) lets you add stages (a CORAL graph from a file or the current canvas, or an executable), configure each stage's own resources (MPI nodes/tasks, time limit), and run the whole pipeline. On execution each stage is submitted as its own Slurm job chained after its predecessors, so stages run in the correct order, independent branches run in parallel, and the run continues even if the app is closed. Connections that would create a cycle are rejected. This first version runs in remote (Slurm) mode only and passes ordering between stages (no file hand-off yet).

### Settings

- [#384](https://github.com/2listic/coral/pull/384) The settings editor explains each field from the backend's configuration schema: a help button opens what the field is for, the form of its value and an example, empty fields show the example, and the add menu describes each entry and lists each type once.

- [#385](https://github.com/2listic/coral/pull/385) Backend and Frontend Settings check the draft when Save is pressed: while it breaks the backend's configuration schema nothing is sent, and each problem shows under its field, worded by the rule that failed, with a count and a link to the first; the problems then follow the edits.

- [#388](https://github.com/2listic/coral/pull/388) Backend and Frontend Settings mark "required" each empty field that the backend's configuration schema still requires, and add the fields a new section or a choice requires, such as the `path` of a new output port of type `file`; fields that a new choice forbids stay until deleted, so changing a choice loses no value. The add menu can now add an output port, offered as one "Port" entry.

- Configuration validation now identifies the affected fields, explains their accepted values, and links to documentation when provided by the schema.

- [#261](https://github.com/2listic/coral/pull/261) A fresh install now starts with an empty remote target and no visualizer or remote server URL, instead of the values of the development Docker stack. Settings can be preset from a file named by `DEALIIX_SETTINGS_PRESET`: a setting follows the preset until you change it, and your changes survive later launches, also when the preset changes. Development runs (`npm run dev`, `npm start`) load the development stack's preset; the remote executable and ImmersX guides have their own. Settings already saved are kept.

### Docker

- [#261](https://github.com/2listic/coral/pull/261) The platform image used by the dealii-X tutorial stack, which runs the app in the browser through noVNC on port 6080, is now built from this repository. It starts with the tutorial stack's settings from a preset file, instead of editing the app's saved settings. GHCR publishes the development image as `main` and stable releases as `vX.Y.Z`, with `latest` pointing to the highest published stable release.
- [#264](https://github.com/2listic/coral/pull/264) The host ports of the development stack's SSH server and visualizer can be set in `.env` (`CORAL_SSH_PORT`, `VISUALIZER_PORT`; defaults `2222` and `8008`), so the stack can run next to the dealii-X tutorial stack, which uses the same defaults.

### UI/UX

- [#401](https://github.com/2listic/coral/pull/401) In dark mode, text fields, lists and buttons that kept the browser's light background are readable, for example in Reconnect to run and in the run outputs. Scrollbars follow the theme too.
- [#402](https://github.com/2listic/coral/pull/402) Text fields and lists have the same look in dialogs, settings, dashboards and the search boxes.
- [#404](https://github.com/2listic/coral/pull/404) Dialogs leave room around their contents, so the outline of a selected field is no longer cut off. The node definition opens in a smaller window, the canvas search looks like the jobs table, and the run buttons of a dashboard have space above and below them.
- [#370](https://github.com/2listic/coral/pull/370) Inside an open group, ports that are not exposed take the theme's handle colour, so they stay visible in dark mode. In the collapsed node palette, tiles are evenly spaced.

- [#320](https://github.com/2listic/coral/pull/320) The dashboard offers unconnected primitive values and other configuration-bound inputs under Exposed inputs.

- [#335](https://github.com/2listic/coral/pull/335) Navigate between dashboard playback, dashboard editing, and the graph from the canvas breadcrumb.
- [#293](https://github.com/2listic/coral/pull/293) Save multiple named workflow dashboards with resizable panels. Follow an evolving PNG or CSV plot during a run with the local Electron mock.

- [#290](https://github.com/2listic/coral/pull/290) Open a prepared workflow in the dashboard, change its exposed configuration inputs for one run and follow its status.

- [#281](https://github.com/2listic/coral/pull/281) The jobs table is hidden while a node's configuration is open, so it no longer covers the top of the editor.
- [#261](https://github.com/2listic/coral/pull/261) Opening a VTK file from a node with no visualizer URL set now says to set one in Settings, instead of opening an empty window.
- The import buttons now read **Import Remote Graph** (also the title of its file picker), **Import Pipeline** and **Download Pipeline**, in the same capitalisation as the rest of the sidebar.
- [#258](https://github.com/2listic/coral/pull/258) Long words in notifications, such as file paths and C++ type names, now wrap inside the notification instead of running past its edge.
- [#277](https://github.com/2listic/coral/pull/277) Inside a delegated workflow, a string can select a connected File by its port name. The editor flags unresolved references on the string. Filename extensions have no effect on editing.
- [#239](https://github.com/2listic/coral/pull/239) Confirmations in the parameter editors (removing connections, discarding edits, deleting an entry, merging extra sections, reloading values) now use the app's own dialog. The system dialog used before could leave text fields unable to take the cursor afterwards.
- [#239](https://github.com/2listic/coral/pull/239) An exposed parameter input that has no connection, more than one, or a value only computed while the graph runs is now reported when the graph is run or added to a pipeline from the canvas. Previously a pipeline stage was accepted and only failed once the pipeline ran.
- [#239](https://github.com/2listic/coral/pull/239) Download Graph now asks where to save the graph. The file keeps the parameter-file markers, exposures and their connections, so Import Graph loads it back as it was; the graph Coral ran, with its parameter-file copies, is in each run folder.
- [#238](https://github.com/2listic/coral/pull/238) In executable mode, **Validate & Sync** now loads the values of the parameters file found in the working directory under the name set in Settings, keeping the executable's template for structure and documentation, instead of resetting every value to the executable's defaults. The parameters view gains **Save**, which writes the values to that file, and **Reload**, which reads them back; values edited in the app are still kept between sessions and used for runs.
- [#238](https://github.com/2listic/coral/pull/238) In the parameter-file editor, the exposure checkboxes are now on/off switches, side by side in two columns at the right edge of each parameter, under a small Input / Output header instead of a label repeated on every row. All on/off switches in the app now share one look, turning blue when on, so the light/dark mode switch is blue in dark mode.
- [#238](https://github.com/2listic/coral/pull/238) Turning off a parameter's exposure in the parameter-file editor now also removes the graph connections attached to it, after asking for confirmation, in a single step that can be undone from the graph. Previously the connections stayed in the graph without a port to attach to: they were not drawn, were ignored when running, and could make the saved graph fail to import.
- [#238](https://github.com/2listic/coral/pull/238) The Save button of the parameter-file editor is always enabled, so a file changed outside the app can be overwritten with the values shown. Leaving the editor still asks for confirmation when there are edits that were not saved.
- [#258](https://github.com/2listic/coral/pull/258) Registry overload families now appear as one conceptual node in the palette and resolve to a concrete CORAL type from their connections; a resolved family can be finalized, with the **Finalize** button next to its status under the node title, to hide alternate socket options and keep them out of a subnetwork interface (**Show variants** brings them back). A family with several variants left offers **Choose variant**, which keeps the picked variant and narrows the nodes connected to it. Elementary constructors are grouped together without merging their concrete literal types.
- [#225](https://github.com/2listic/coral/pull/225) Settings now explains the working directory and parameters file name fields: each run gets its own folder under the working directory, files placed there can be referenced by name, and the parameters file name is the default used when starting a run and is detected as JSON first, then PRM, during **Validate & Sync**.
- [#258](https://github.com/2listic/coral/pull/258) Registry nodes are now grouped by logical operation or class family while retaining their concrete specializations for connections and serialization; a method registered once per dimension, as in deal.II, is one family. Canvas instances use `display_name` for the logical node label.
- [#258](https://github.com/2listic/coral/pull/258) VTK and PVD file values now expose an action to open the file, looked up in the working directory, in the configured visualizer through a path-confined deep link. Canvas nodes also provide an information view with their complete registry definition.
- [#222](https://github.com/2listic/coral/pull/222) The run modal no longer shows or enforces remote-only settings on local runs: the MPI toggle had no effect there — the run was always serial — yet still displayed a rank count, and an invalid time limit entered in remote mode left the Run button disabled after switching to local, with no field on screen to correct it. Local MPI support is tracked in [#221](https://github.com/2listic/coral/issues/221).
- [#222](https://github.com/2listic/coral/pull/222) The Jobs list now covers the last 30 days instead of the last 7.
- [#218](https://github.com/2listic/coral/pull/218) Fixed the nodes execution status view showing the previous job's nodes when the job you opened reported none — the case that happens when a graph is rejected before any node runs, or when a pipeline stage is still queued. Once it happened the view also stopped updating, so it never corrected itself. It now says so explicitly, and distinguishes a job that is still starting (it keeps following it) from one that ended without ever running a node (it stops).
- [#212](https://github.com/2listic/coral/pull/212) Fixed the Jobs table's Working Directory column being empty for local runs (both coral and executable) — it now shows the run's actual output directory, matching remote runs.
- [#212](https://github.com/2listic/coral/pull/212) The Jobs table now refreshes automatically when you switch execution location (local/remote) from the top-right selector. It no longer refreshes as a side effect of saving Settings, which could surface an unrelated connection error for a target you weren't actively using.
- [#210](https://github.com/2listic/coral/pull/210) In executable mode the parameters view's "Merge from file" and "Download params" buttons moved out of the view and into the sidebar as dedicated **Add params** and **Download** buttons, matching how graph and pipeline actions live in the sidebar for a consistent, mode-aware layout.
- [#210](https://github.com/2listic/coral/pull/210) Execution mode is now chosen from an always-visible selector in the top-right corner instead of the Settings modal: one dropdown picks the location (local/remote) and another picks the mode (coral, executable, or pipeline). Switching is instant and no longer re-probes the backend, and the app reopens in the last selected mode. Pipeline mode is available only in remote (and disables the local option), matching that pipelines run remotely. Each location now keeps its own validated node registry and parameters, so switching between local and remote — or between coral and executable — never runs one target's configuration against another's; importing nodes merges into the current location's registry rather than replacing it. In Settings, the "Execution paths" section keeps location/backend-kind radios, but they now only choose which combination to configure and **Validate & Sync** (renamed from "Save & Sync Execution") — this no longer changes the active mode, so you can set up and validate any of the four combinations without leaving your current view. A combination that hasn't been validated yet prompts you to open Settings and its runs are blocked. The separate Run controls are unified into a single sidebar Run button that runs the graph in single mode and the pipeline in pipeline mode; the pipeline editor's own toolbar (add stage, import/export, run) moved into the sidebar.

### SSH communication

- [#239](https://github.com/2listic/coral/pull/239) Graphs with parameter files inside subnetworks now run as drawn. A connection from a subnetwork output no longer lands on another output of the same name and type, a parameter value exposed on a subnetwork's boundary now reaches the nodes connected to it instead of being dropped, and can be connected on the canvas to another file's exposed input, and a subnetwork nested inside another no longer fails at submit when it is not among the saved subnetworks. Two parameter-file nodes that point at the same file with different connected values now stop the submission with an error, instead of one silently overwriting the other's run copy.
- [#231](https://github.com/2listic/coral/pull/231) Single runs now start the same way as pipeline stages, locally and remotely. A local run checks that the CORAL binary and plugin, or the executable, exist before starting and names any that are missing. Two local runs started in quick succession can no longer receive the same job id and overwrite each other's status and log. Local run notifications now read "Submitted job …" like remote ones.
- [#226](https://github.com/2listic/coral/pull/226) Connected parameter values are written only into a copy of the parameter file in each local run or remote stage directory, keeping its relative path and creating the folders it needs, also for files inside nested subnetworks; the source file is left unchanged.
- [#225](https://github.com/2listic/coral/pull/225) Local Coral and executable runs can now use the configured `mpirun` launcher with an explicit process count. Each run executes in its own directory, locally and remotely, so run outputs do not collide. A graph value or parameter value naming an existing file under the configured working directory is written as that file's absolute path in the run's graph or parameter file, so inputs such as large meshes can be referenced by name and are reused without copying. Local executable runs now receive their parameters file by name rather than by full path, as remote runs already did, so programs that read their dimension from that path (such as step-70) run correctly locally.
- [#223](https://github.com/2listic/coral/pull/223) Remote MPI jobs can now start their ranks through Slurm's own launcher (`srun`), which becomes the default for remote runs; `mpirun` remains available and stays the default for local runs. Whichever launcher is used, the job no longer restates the rank count it was allocated, so an MPI run can no longer silently fall back to a single rank, and it no longer passes an OpenMPI-only flag that would abort the job on clusters running a different MPI. Under `srun` the ranks also appear in the job accounting as a real step against the binary, where previously the whole run was accounted as a single task.
- [#223](https://github.com/2listic/coral/pull/223) Settings gains an MPI launcher section for the remote target: which launcher to use and any extra arguments to pass it, so a cluster that needs a specific PMI plugin can be given `--mpi=<plugin>` without a new app release. **Validate & Sync** also warns when the chosen launcher is not available on the target — reported as a warning in its own right rather than a plain success — instead of letting that surface as a job that fails after submission.
- [#223](https://github.com/2listic/coral/pull/223) Validations recorded by an earlier version are no longer carried over, so each location and mode asks for one **Validate & Sync** after upgrading.
- [#222](https://github.com/2listic/coral/pull/222) Executable runs can now use MPI, not just CORAL graph runs. When enabled, the job requests the nodes and tasks per node you configure and launches the binary through `mpirun`. Because the app supplies only the launcher and cannot tell whether a binary initialises MPI itself, the control is labelled "Binary is MPI-enabled" and defaults to off — ticking it for a non-MPI binary runs N independent copies over the same output directory.
- [#222](https://github.com/2listic/coral/pull/222) Fixed single executable runs ignoring the time limit: the field was only offered for CORAL runs, so every executable job was submitted with a one-hour limit regardless of what was configured. The field is now shown for both, and the value entered reaches the scheduler.

## [1.4.1] - 2026-07-14

### Canvas-graph

- [#209](https://github.com/2listic/coral/pull/209) The canvas now recognises the full set of CORAL node types. Non-void and `const` member functions (`method`, `const_method`) — previously unmapped and rendered as a broken generic node — now render and colour like the other methods. The coral-python `primitive` type is handled through the same unified node-type list.
- [#209](https://github.com/2listic/coral/pull/209) Loading a graph no longer drops edges whose target input is typed `any`: import validation now accepts an `any` target input, matching the live connection validation used while drawing edges.
- [#196](https://github.com/2listic/coral/pull/196) Per-level undo/redo history for the canvas. Each navigation level (root graph and each open subnetwork) keeps its own independent undo/redo stacks, capped at 50 entries. Undo (Ctrl/⌘+Z) and Redo (Ctrl/⌘+Shift+Z) are available as keyboard shortcuts and as items inside the Layout sidebar group button.

### UI/UX

- [#188](https://github.com/2listic/coral/pull/188) Complete colour-palette overhaul: all hard-coded hex values replaced with semantic CSS variables. Dark-mode depth hierarchy established (primary → surface → secondary → ternary). All 16 SVG icon components migrated to `currentColor` so they adapt automatically to the active theme. Form elements given explicit `color: var(--ternary-color)` to override the UA-stylesheet reset. Node action buttons and elementary constructor inputs styled to match the active theme. Zoom controls panel removed as it didn't provide any real value and a complex fix was needed to style it properly.
- [#188](https://github.com/2listic/coral/pull/188) When multiple nodes are selected on the canvas a "Delete Selected" button appears in the bottom-centre panel, removing all selected nodes and their connected edges in a single operation.
- [#188](https://github.com/2listic/coral/pull/188) The Project button group is now disabled when the user is not logged in, in addition to when no remote server is configured.
- [#185](https://github.com/2listic/coral/pull/185) Parameter section duplicate logis is via a new duplicate button instead of via right-click. Duplicated sections can be deleted with a new delete button. Sections are set back to native `<details>`/`<summary>` elements for collapsible behaviour.
- [#185](https://github.com/2listic/coral/pull/185) The execution modal now includes an editable parameters file name field, letting users override the file path per run without changing the global settings.
- [#209](https://github.com/2listic/coral/pull/209) The local **Coral plugin path** setting is now a free-text field with a Browse button (previously a file picker only), so it accepts either a plugin file path or an arbitrary value passed to the backend's `-p` flag (e.g. a comma-separated list of modules). The local probe no longer requires the plugin path to be an existing file on disk.
- [#209](https://github.com/2listic/coral/pull/209) Nodes with `node_type: "primitive"` now render an editable literal field (a text box, or a checkbox for booleans) like elementary constructors, so registries that use the `primitive` node type are fully usable on the canvas. Numeric value validation is also null-safe, so it no longer errors when a value is empty.
- [#209](https://github.com/2listic/coral/pull/209) The **Download Graph** action moved from the Project group into the renamed **Import / Export** group, next to Import Graph. It no longer requires being logged in to a remote server, so the current graph can be exported to JSON while working locally.

### Electron-Backend

- [#185](https://github.com/2listic/coral/pull/185) `.prm` (deal.II text parameter) files are now supported alongside JSON as a parameter file format. Format is auto-detected from content; JSON is preferred when probing since it carries richer metadata (validation patterns, defaults, documentation). When probing, the app tries the JSON candidate first and falls back to `.prm` if absent or unparseable. "Merge from file" no longer overwrites the stored parameters file name.

### SSH communication

- [#187](https://github.com/2listic/coral/pull/187) Added support for connecting to CORAL + Slurm containers running on a real remote machine over SSH. SSH access into the container is enabled on port 2222 via public key authentication using a volume-mounted authorised key. The SSH public key path is configured via a gitignored `.env` file so the same `docker-compose.yml` works on any machine. A step-by-step setup guide is available at `docs/remote-setup.md`.

### Docker

- [#187](https://github.com/2listic/coral/pull/187) `coral-remote-server` is now included in the main `docker-compose.yml` alongside `coral-ssh-slurm` and `coral-visualizer`, so a single `docker compose up` starts the full stack. The database is persisted in `coral-remote-server/data/coral.db` via a directory volume mount.

### Settings

- [#201](https://github.com/2listic/coral/pull/201) Default settings now pre-fill `urlRemoteServer` (`http://localhost:8080`) and `urlVisualizer` (`http://localhost:8008`) for first-time users, matching the standard local Docker setup. The spurious "settings invalid or outdated" error toast on first launch (caused by treating an absent key the same as a corrupt value) has been removed.

### Testing

- [#200](https://github.com/2listic/coral/pull/200) Tier 1 E2E test suite added using Playwright and Electron. Tests cover app launch, sidebar node loading, drag-and-drop node creation, undo/redo, JSON graph import, edge connection between handles, and subnetwork collapse/explode. Tests run sequentially with one worker so a single Electron instance is shared across all tests, matching CI behaviour. A fixed 1280×800 window is enforced via the `E2E_TEST` env var for reproducible bounding-box calculations. CI runs the suite headlessly via `xvfb-run` and uploads traces and screenshots as artifacts on failure.
- [#201](https://github.com/2listic/coral/pull/201) Tier 2 E2E test suite added covering auth and project-management flows that require `coral-remote-server`. Tests cover login, logout, project creation, rename, deletion, and round-trip graph save and load. A separate `playwright.remote.config.ts` config and `e2e-remote.yml` workflow run Tier 2 tests on every push to main and on manual dispatch, keeping the fast Docker-free `ci.yml` unchanged. Both tiers run against an isolated temporary electron-store so the developer's real settings and registered nodes are never touched.

### Project-Structure

- [#194](https://github.com/2listic/coral/pull/194) The renderer is now fully strict TypeScript. `jsconfig.json` renamed to `tsconfig.json` with `"strict": true` enabled; all Svelte component `<script>` blocks use `lang="ts"`; all stores converted from `.svelte.js` to `.svelte.ts`; entry point renamed from `main.js` to `main.ts`. The codebase passes `svelte-check` with zero errors under strict mode.
- [#209](https://github.com/2listic/coral/pull/209) The Husky pre-commit hook now runs Prettier through `lint-staged`, formatting only staged files and re-staging the result, so formatting changes land in the commit itself instead of being left as unstaged edits afterward.

## [1.4.0] - 2026-05-11

### Canvas-graph

- [#174](https://github.com/2listic/coral/pull/174) Subnetwork nodes can now be opened and edited in-place directly from the canvas. Navigation through nested graphs is handled via a breadcrumb bar with back navigation. Subnetworks can be renamed from the breadcrumb while editing. A selection of nodes can be collapsed into a new named subnetwork, and any subnetwork node can be exploded back into its constituent nodes in the parent graph. When a subnetwork is emptied while editing and the user navigates back, the corresponding subnetwork node is automatically removed from the parent graph.
- [#174](https://github.com/2listic/coral/pull/174) Creating a subnetwork is now a contextual action triggered from a canvas selection. The old "Create Sub-Graph" entry has been removed from the Import panel.
- [#174](https://github.com/2listic/coral/pull/174) Fixed edge validation when returning to the parent graph from an open subnetwork, and on graph import, to correctly resolve input/output indices. Fixed a crash on dynamic node creation via edge-drag when multiple network nodes are present on the canvas.
- [#173](https://github.com/2listic/coral/pull/173) Create-on-connect flow: dragging a connection handle onto an empty canvas area now finds compatible node types, creates the node immediately if only one option exists, or opens a selection modal when multiple options are available.

### Project-Structure

- [#181](https://github.com/2listic/coral/pull/181) All Electron source files migrated from `.js` to `.ts`. New `tsconfig.electron.json` (ESM) and `tsconfig.electron.preload.json` (CJS) added. Type declarations for `ssh2` added in `electron/types/ssh2.d.ts`.
- [#181](https://github.com/2listic/coral/pull/181) `settingsStore.svelte.js` → `settingsStore.svelte.ts`; `auth.svelte.js` → `auth.svelte.ts`; `jobsStore.svelte.js` → `jobsStore.svelte.ts`; `api.js` → `api.ts`; `authentication.js` → `authentication.ts`; `projects.js` → `projects.ts`.
- [#181](https://github.com/2listic/coral/pull/181) New modules: `settingsTypes.ts` for settings type definitions, `settingsActions.ts` with `probeAndSaveExecution`, `parameterTypes.ts`. `executionStatus.ts` renamed to `jobTypes.ts`.
- [#181](https://github.com/2listic/coral/pull/181) IPC handlers extracted from `main.ts` into a dedicated `ipcHandlers.ts` module.
- [#181](https://github.com/2listic/coral/pull/181) `Settings.svelte` replaced by `SettingsModal.svelte`; the settings component now owns its modal instead of being wrapped externally.
- [#174](https://github.com/2listic/coral/pull/174) Registry node stores extracted to a dedicated module. New `graphStack.svelte.ts` store added to manage the hierarchical navigation context stack (breadcrumbs, graph snapshots per level, parent node references).
- [#174](https://github.com/2listic/coral/pull/174) `@dagrejs/dagre@3.0.0` added to dependencies.
- [#174](https://github.com/2listic/coral/pull/174) Vite dev config updated to exclude `@xyflow/svelte` from dependency pre-bundling, fixing an optimization conflict in browser dev mode.
- [#173](https://github.com/2listic/coral/pull/173) `connectionsValidation.js` migrated to TypeScript. Node ID counter extracted to its own store (`nodeIdCounter.svelte.ts`). New modal `CreateConnectedNodeModal.svelte` added to handle node type selection when multiple compatible options exist. `canvasNodeUtils.ts` with new helpers to create nodes dynamically.

### Testing

- [#174](https://github.com/2listic/coral/pull/174) Added tests for `networkNode.ts`, `networkNodeCanvas.ts` and `graphNavigation.ts`.
- [#174](https://github.com/2listic/coral/pull/174) Unit tests added for `autoLayout.ts`.
- [#173](https://github.com/2listic/coral/pull/173) Unit tests for create-on-connect utilities.

### CI/CD

- [#181](https://github.com/2listic/coral/pull/181) TypeScript compilation of the Electron process (`check:electron`) added to CI/CD workflows (`ci.yml`, `release-linux.yml`, `release-macos.yml`) and the Husky pre-commit hook.
- [#174](https://github.com/2listic/coral/pull/174) Fixed a race condition in the GitHub Actions pipeline causing `esbuild` version mismatches during `npm install`.
- [#173](https://github.com/2listic/coral/pull/173) CI/CD workflows restructured: new `ci.yml` runs type check (`svelte-check`) and tests on every push/PR to `main` (ubuntu only, no duplicate macOS run); `create_deb.yml` and `create-macos.yml` renamed to `release-linux.yml` and `release-macos.yml` trigger now only on tags.

### UI/UX

- [#182](https://github.com/2listic/coral/pull/182) File and directory pickers in the settings modal now open the native OS dialog directly via a single Edit click, replacing the two-step browser `<input type="file">` flow.
- [#181](https://github.com/2listic/coral/pull/181) Settings modal redesigned with accordions grouping related sections, pill-shaped radio buttons, and smooth CSS transitions.
- [#181](https://github.com/2listic/coral/pull/181) New execution badge always visible in the app showing the currently active execution mode.
- [#181](https://github.com/2listic/coral/pull/181) Sidebar buttons are hidden or disabled based on the currently selected execution mode.
- [#181](https://github.com/2listic/coral/pull/181) ParametersView now fills the full canvas area; the jobs table sits on top as a floating overlay.
- [#181](https://github.com/2listic/coral/pull/181) Jobs table shows a new "backend" column indicating whether each job used the Coral or Executable backend. Node-status button is hidden for executable jobs.
- [#181](https://github.com/2listic/coral/pull/181) Jobs table formats submission and completion dates with time zone conversion for local-mode jobs.
- [#181](https://github.com/2listic/coral/pull/181) Sidebar state is stabilized when switching between execution modes.
- [#181](https://github.com/2listic/coral/pull/181) Parameter sections can be duplicated in the ParametersView.
- [#181](https://github.com/2listic/coral/pull/181) HTML-level form validation in the settings modal provides immediate native browser feedback.
- [#180](https://github.com/2listic/coral/pull/180) New execution settings picker: users can choose between Remote (SSH + Slurm), Local Coral, and Local Executable execution modes. The selected mode is persisted in the settings store.
- [#174](https://github.com/2listic/coral/pull/174) Project name merged into the new breadcrumb bar added to the bottom-left panel. New dedicated icons for the "Open subgraph" and "Explode" actions added to the header of every network (subgraph) node.
- [#174](https://github.com/2listic/coral/pull/174) New auto-layout button icon added. Layout tools are now grouped under a dedicated "Layout" sidebar menu with separate Horizontal and Vertical layout options. All the sidebar button dropdowns now close automatically after selecting an option.
- [#174](https://github.com/2listic/coral/pull/174) Selected nodes now display explicit visual selection styling on the canvas.
- [#174](https://github.com/2listic/coral/pull/174) Pressing `Enter` now triggers the primary action in all main dialogs and forms.
- [#176](https://github.com/2listic/coral/pull/176) New collapsible parameters panel on the right side of the canvas, toggled by a vertical "Parameters" tab.
- [#176](https://github.com/2listic/coral/pull/176) "Upload Graph" and "Upload Parameters" checkboxes added to the "Job Execution" modal so users can choose what to upload before job execution.

### Electron-Backend

- [#182](https://github.com/2listic/coral/pull/182) Added `pick-file` IPC handler and switched `pick-directory` to `dialog.showOpenDialogSync`.
- [#181](https://github.com/2listic/coral/pull/181) Entire Electron backend migrated to TypeScript: `main.ts`, `ipcHandlers.ts`, `executionProbe.ts`, `localCoralRuns.ts`, `sshConnections.ts`, `storage.ts`, `preload.ts`.
- [#181](https://github.com/2listic/coral/pull/181) Jobs store reset logic when the persisted job ID map is corrupted or requires migration; new job ID map structure now also stores the backend type used per job.
- [#180](https://github.com/2listic/coral/pull/180) New `localCoralRuns.ts` module handles spawning a local Coral process and monitoring its stdout/stderr output.
- [#180](https://github.com/2listic/coral/pull/180) New `executionProbe.ts` module probes the local environment at settings-save time to detect available Coral backends and validate paths.

### SSH communication

- [#183](https://github.com/2listic/coral/pull/183) SSH command failures now surface a meaningful error message instead of a cryptic JSON parse error. Execution probe, sbatch submission, sacct queries, and node-status polling all reject on non-zero exit codes with the captured output in the error. The settings probe returns a structured error result, avoiding the noisy Electron IPC prefix in user-facing toasts. Fixed a crash when sbatch output contains no job ID, replaced a fragile case-sensitive sacct error check, and fixed ls error output being parsed as junk node-status entries when the status directory does not yet exist.
- [#181](https://github.com/2listic/coral/pull/181) Remote (Slurm) and local Coral execution modes now read all paths and endpoints from the settings store instead of using hardcoded values.
- [#181](https://github.com/2listic/coral/pull/181) `cancelled` job status added.
- [#176](https://github.com/2listic/coral/pull/176) Conditionally upload of the graph JSON and/or template parameters file. Sbatch templates replaced the hardcoded execution command with a new placeholder that is resolved to include or omit a new flag to handle parameters file.

### Documentation

- [#181](https://github.com/2listic/coral/pull/181) Execution mode documentation split into four dedicated files: `docs/run-coral-docker.md`, `docs/run-coral-local.md`, `docs/run-executable-local.md`, `docs/run-executable-remote.md`.
- [#181](https://github.com/2listic/coral/pull/181) deal.II step-70 source files (`step-70.cc`, `CMakeLists.txt`) added under `local_runs/` as a reference for local executable mode testing.

### Submodules

- [#184](https://github.com/2listic/coral/pull/184) Coral-Visualizer updated with new paraview based backend and its new features about filtering, pipeline, status and cell manipulation.
- [#173](https://github.com/2listic/coral/pull/173) Coral-Visualizer updated in order to be able to test new feature volume cells MaterialID tagging.
- [#177](https://github.com/2listic/coral/pull/177) Coral submodule backend updated in order to test new `read_grid` node with containerized Coral backend.

### Protocol

- [#177](https://github.com/2listic/coral/pull/177) Updated registry JSON file with available nodes to include new `read_grid` node.

## [1.3.0] - 2026-03-23

### Building

- [#162](https://github.com/2listic/coral/pull/162) Fixed `TypeError: object is not iterable` in Electron main process by downgrading Electron from v37 to v36.
- [#155](https://github.com/2listic/coral/pull/155) Added `--no-sandbox` flag to `dev` and `start` scripts to fix Electron sandbox crash on Linux systems where `chrome-sandbox` is not owned by root after `npm install`.

### Code-Quality

- [#162](https://github.com/2listic/coral/pull/162) Fixed Svelte 5 warnings in `EditProjectForm`, `ProjectCard`, `Modal`, `EditNodeNameModal`, and `UnifiedNode` components. Added `svelte-check` as a dev dependency.

### Documentation

- [#153](https://github.com/2listic/coral/pull/153) Added documentation to inspect and programmatically empty keys from the Electron-store store. Added `network-mpi.json` file to test MPI support via plugin.
- [#151](https://github.com/2listic/coral/pull/151) Updated registry and network exaples to include Step 4 Poisson solver example.

### Canvas-graph

- [#151](https://github.com/2listic/coral/pull/151) Bug fix over validation of new connections between nodes.
- [#143](https://github.com/2listic/coral/pull/143) Network node `value` (sub-graph) is stripped from canvas data and restored during export. `createNewNetworkNode` now takes snapshot arrays as parameters. Stronger typing for network nodes with dedicated `RegisteredNetworkNodes` / `NetworkNodeOfTypeNetwork` types. Added `getNodesSnapshot()` / `getEdgesSnapshot()` helpers. Added `isNumericType()` utility and `NUMERIC_TYPES` constant.

### UI/UX

- [#153](https://github.com/2listic/coral/pull/153) New modal to configure MPI execution.
- [#152](https://github.com/2listic/coral/pull/152) Fixed sidebar overflow when too many nodes or buttons exceed the window height (wraps to two columns). Grouped related sidebar buttons into dropdown components. New input text in the sidebar to filter registry nodes by "type". Moved network nodes before registry nodes in the sidebar. Elementary constructor nodes ordered first among the other registry nodes.
- [#147](https://github.com/2listic/coral/pull/147) Simplified elementary constructor input field rendering logic. Added fallback text input for all elementary constructor types.
- [#142](https://github.com/2listic/coral/pull/142) Added button in the jobs table that opens a modal with the execution status for every node in the corresponding job.
- [#138](https://github.com/2listic/coral/pull/138) Added button in the jobs table to read content of corresponding .out file. New library ansiUp is used to transform color ASCII codes into HTML tags.

### Electron-Backend

- [#153](https://github.com/2listic/coral/pull/153) Execution nodes' status is now saved in a dedicated `nodes-exec-status` directory on the remote server.
- [#142](https://github.com/2listic/coral/pull/142) Jobs state is now persistent across sessions. Added new persistent store to track internal job Ids with scheduler job Ids.
- [#139](https://github.com/2listic/coral/pull/139) App persistent storage moved from localStorage in the renderer to electron-store in the main process.

### Protocol

- [#150](https://github.com/2listic/coral/pull/150) Validated registry JSON during import: filter out non-compliant nodes. Excluded `abstract` and `network` node types from the sidebar available nodes list.
- [#143](https://github.com/2listic/coral/pull/143) Added `qualified_id` to all nodes during export/save/download, encoding nesting hierarchy (e.g., `"12_3"`). Removed on import. Added `parseGraphWithQualifiedIds()`, `addQualifiedIds()` and `removeQualifiedIds()`. Fixed removal of duplicate fields in standard nodes during export/save/download.
- [#141](https://github.com/2listic/coral/pull/141) Network nodes have the corresponding sub-graph saved in 'value' field as regular JSON instead of escaped string.

### Project-Structure

- [#157](https://github.com/2listic/coral/pull/157) Dependency versions updated in package-lock.json.
- [#139](https://github.com/2listic/coral/pull/139) Added library Electron-store to persist data and settings across. sessions.

### SSH communication

- [#153](https://github.com/2listic/coral/pull/153) Added MPI support for Slurm job submission using two default sbatch templates (MPI and non-MPI). The active template is selected by a new switch button in the Settings modal, persisted in the settings store. Parameters are passed to the template from the UI.
- [#142](https://github.com/2listic/coral/pull/142) Added SSH communication to get the execution status of all the nodes in a specific job.
- [#138](https://github.com/2listic/coral/pull/91) Added SSH communication to retrieve content of file .out for a specific job.

### Submodules

- [#166](https://github.com/2listic/coral/pull/166) Coral submodule updated to include Step 40 MPI support. Coral-Visualizer submodule updated to support files located in sub-folders.
- [#151](https://github.com/2listic/coral/pull/151) Coral submodule updated to include Step 4 Poisson Solver. Coral-Visualizer submodule updated to support .vtu files and show solution field.

### Testing

- [#146](https://github.com/2listic/coral/pull/146) Added unit tests for `filterValidNodes` function.
- [#143](https://github.com/2listic/coral/pull/143) Added unit tests for `addQualifiedIds` and `removeQualifiedIds`.

## [1.2.0] - 2026-01-28

### Canvas-graph

- [#134](https://github.com/2listic/coral/pull/134) Added button to create a network node from the current graph. Added support for new network nodes during the loading and the exporting of a graph. Added feature to validate all the connection types of every input-output linked by an edge in a graph.

### UI/UX

- [#134](https://github.com/2listic/coral/pull/134) Added section in the sidebar to display and drag the network nodes in the canvas.
- [#118](https://github.com/2listic/coral/pull/120) Added button to download the current graph locally.
- [#113](https://github.com/2listic/coral/pull/120) Display logged-in user's username.

### Protocol

- [#134](https://github.com/2listic/coral/pull/134) Added support for the new "network node" type.

### CI/CD

- [#135](https://github.com/2listic/coral/pull/135) Added unit testing step in the GitHub Actions workflows.

### Testing

- [#135](https://github.com/2listic/coral/pull/135) Added support for unit test with Vitest. Added unit tests for the function validateGraphData responsible for validating a graph before importing it into the editor.

## [1.1.0] - 2026-01-13

### Documentation

- [#122](https://github.com/2listic/coral/pull/82) Updated registry and network exaples to the new protocol indtroduced by PR #120.

### Canvas-graph

- [#99](https://github.com/2listic/coral/pull/99) Fixed connection validation after deleting an edge. Added caching for is_valid.

### UI/UX

- [#120](https://github.com/2listic/coral/pull/120) Added functionality for editing the displayed node's name.
- [#116](https://github.com/2listic/coral/pull/116) Input argument names are now displayed for clarity, along with the output types. Handlers are now larger and easier to interact with.
- [#114](https://github.com/2listic/coral/pull/114) Added reusable confirmation modal to user logout and project deletion.
- [#111](https://github.com/2listic/coral/pull/111) Added edit functionality for project name and description.
- [#103](https://github.com/2listic/coral/pull/103) Added button and modal to share a project with other users.
- [#101](https://github.com/2listic/coral/pull/101) Modals have now three different sizes to choose. Other fixes and improvements on the modal window component.
- [#101](https://github.com/2listic/coral/pull/101) Added buttons and modal windows for CRUD functionality to remote server on graph Projects.
- [#88](https://github.com/2listic/coral/pull/88) Added new button component. Modal component now exposes its own visibility state. Simplification and documentation made for the Modal component.
- [#80](https://github.com/2listic/coral/pull/80) Added panel with list of submitted jobs with current status and time.
- [#76](https://github.com/2listic/coral/pull/76) Input text changed to input file to store the path to private SSH key.
- [#75](https://github.com/2listic/coral/pull/75) Added toaster component to display error/success message to the user. Added also a logic to update Svelte Flow panel with additional messages or logs.

### Electron-Backend

- [#72](https://github.com/2listic/coral/pull/72) Color mode made persistent across sessions

### Remote-Server

- [#103](https://github.com/2listic/coral/pull/103) Added HTTP requests for sharing projects with other users giving read or write permissions.
- [#101](https://github.com/2listic/coral/pull/101) Added logic to make HTTP requests to the new Remote Server, specifically authorization functionality and CRUD operations to the Projects endpoints.

### Protocol

- [#120](https://github.com/2listic/coral/pull/120) Removed "type_hash" from registry JSON and replaced with "type". Simplified nework JSON removing duplicated information already present in the registry like "arguments", "inputs" and "outputs". Added optional "name" key in the network JSON in order to customize the name of the nodes in the graph.
- [#116](https://github.com/2listic/coral/pull/116) Added support for the "output" connection type and for multiple outputs returned from a single node. Added support for node types float, str and for the generic any type. Added support for the Python backend through the new enum values primitive, function, and method.

### SSH communication

- [#91](https://github.com/2listic/coral/pull/91) Updated SSH command to run Coral with new CLI
- [#88](https://github.com/2listic/coral/pull/88) New functionality to open a Electron window pointing to a specific url
- [#83](https://github.com/2listic/coral/pull/83) Added logic to retrieve status, start and finish time of the last submitted jobs
- [#82](https://github.com/2listic/coral/pull/82) Added polling to display if submitted Slurm job finishes with failed or completed status

### Submodules

- [#95](https://github.com/2listic/coral/pull/95) Coral Visualizer submodule updated to show carotid vtk file + fix add Coral submodule.

### Docker

- [#90](https://github.com/2listic/coral/pull/90) Added docker-compose file to build and run the Coral+SSH+Slurm and the Coral Visualizer containers

## [1.0.9] - 2025-09-19

### Documentation

- [#82](https://github.com/2listic/coral/pull/82) Added instructions to debug Svelte-renderer code in the Electron-Chromium dev tools.
- [#38](https://github.com/2listic/coral/pull/39) Added Git Hub section to the readme file. Update the pull request template.
- [#42](https://github.com/2listic/coral/pull/42) Added debugging instructions for Electron and Svelte.
- [#17](https://github.com/2listic/coral/pull/17) Created readme with install, run and packaging instructions.

### Canvas-graph

- [#67](https://github.com/2listic/coral/pull/67) Added missing nodes for the complete MWE. Added validation for nodes derived from abstract classes. Drag and drop state simplified.
- [#59](https://github.com/2listic/coral/pull/59) Added button to import graph from previously exported JSON file or from a JSON file adhering to the protocol.
- [#52](https://github.com/2listic/coral/pull/52) Nodes are removable by clicking on a dedicated button
- [#29](https://github.com/2listic/coral/pull/29) Added new nodes: std string, gridGenerator generate_from_name_and_arguments function, gridOut constructor, write_vtk method and bool. Nodes are rendered now more dynamically with a declarative approach based on the type of the node and the corresponding information provided in the uploaded JSON file.
- [#27](https://github.com/2listic/coral/pull/27) Added first new real Deal.II nodes: Unsigned, Triangulation<2,2> and Triangulation<2>::refine_global. Also included validation for new connections, validation for Unsigned internal values, drag&drop functionality and includes a bug fix on node id generation.
- [#22](https://github.com/2listic/coral/pull/22) Added type validation for new connections. Prevent multiple connections entering the same input handle. Added a simple cache system to reduce computation for connections already checked.
- Initial nodes and edges with string concatenation.

### UI/UX

- [#71](https://github.com/2listic/coral/pull/71) Added a new button Settings with a text input to store path to private SSH key.
- [#65](https://github.com/2listic/coral/pull/65) Custom checkbox input for dark/light mode switch instead of dropdown menu.
- [#58](https://github.com/2listic/coral/pull/58) Nodes' lateral bar made collapsible on mouse hover and on click on dedicated button.
- [#57](https://github.com/2listic/coral/pull/57) Added a new login/logout button. Retrieved authentication token from remote server is stored for future requests.
- [#51](https://github.com/2listic/coral/pull/51) Added lateral bars for action buttons (i.e. import, export JSON graph) and for node drag and drop. Added dark mode theme manually selectable from UI.
- [#29](https://github.com/2listic/coral/pull/29) A default set of nodes are displayed in the top horizontal bar when the application starts. A new button allows to upload a JSON file to update the set of nodes available.
  A bug fix is included to fix the behaviour of the incremental arrows in the unsigned node.
- [#24](https://github.com/2listic/coral/pull/24) Added a toolbar with drag and drop functionality to add new nodes. Added functionality to generate unique and incremental ids for new nodes.
- Buttons to run concatenated command via SSH on server
- [#9](https://github.com/2listic/coral/pull/9) Button to export and upload graph to server

### Electron-Backend

- [#142](https://github.com/2listic/coral/pull/142) Jobs state is now persistent across sessions. Added new persistent store to track internal job Ids with scheduler job Ids.
- [#139](https://github.com/2listic/coral/pull/139) App persistent storage moved from localStorage in the renderer to electron-store in the main process.
- [#72](https://github.com/2listic/coral/pull/72) Color mode made persistent across sessions
- Electron setup with IPC communication.
- SSH command execution via password and private key.
- SSH file writing via private key.

### Remote-Server

- [#103](https://github.com/2listic/coral/pull/103) Added HTTP requests for sharing projects with other users giving read or write permissions.
- [#101](https://github.com/2listic/coral/pull/101) Added logic to make HTTP requests to the new Remote Server, specifically authorization functionality and CRUD operations to the Projects endpoints.

### Protocol

- [#47](https://github.com/2listic/coral/pull/47) Migration from "self" to "-1" as output for stateful nodes. Index of edge's source_output starting from 0. Nodes and edges indexes starting from 0.

### Project-Structure

- [#78](https://github.com/2listic/coral/pull/78) Added Coral repo as a sub-dependency
- [#77](https://github.com/2listic/coral/pull/77) Dependency versions updated in package-lock.json
- [#67](https://github.com/2listic/coral/pull/67) Nodes are unified in one unique component.
- [#41](https://github.com/2listic/coral/pull/41) Added Prettier plugin for Svelte
- [#35](https://github.com/2listic/coral/pull/35) Updated icon and title of the .deb distributable
- [#34](https://github.com/2listic/coral/pull/34) Added Prettier and automatic formatting on commit
- [#16](https://github.com/2listic/coral/pull/16) gitignore .vscode and .continue folders
- [#21](https://github.com/2listic/coral/pull/21) Added husky to automatically lint on commit

### SSH communication

- [#142](https://github.com/2listic/coral/pull/142) Added SSH communication to get the execution status of all the nodes in a specific job.
- [#138](https://github.com/2listic/coral/pull/91) Added SSH communication to retrieve content of file .out for a specific job.
- [#91](https://github.com/2listic/coral/pull/91) Updated SSH command to run Coral with new CLI
- [#88](https://github.com/2listic/coral/pull/88) New functionality to open a Electron window pointing to a specific url
- [#83](https://github.com/2listic/coral/pull/83) Added logic to retrieve status, start and finish time of the last submitted jobs
- [#82](https://github.com/2listic/coral/pull/82) Added polling to display if submitted Slurm job finishes with failed or completed status
- [#78](https://github.com/2listic/coral/pull/78) Added container with Coral, Deal.II, Slurm and SSH server. Now a new job is queued with Slurm, when a new JSON graph is exported to the cluster
- [#71](https://github.com/2listic/coral/pull/71) Path to SSH private key is dynamically retrieved from localStorage

### Building

- [#12](https://github.com/2listic/coral/pull/12) Added electron-forge.
- [#4](https://github.com/2listic/coral/pull/4) Added .deb distributable for Linux.
- [#14](https://github.com/2listic/coral/pull/14) Added .dmg distributable for macOS.

### CI/CD

- [#78](https://github.com/2listic/coral/pull/78) Fixed issue with imports during packaging.
- [#38](https://github.com/2listic/coral/pull/37) Distributables are now created for tagged versions only.
