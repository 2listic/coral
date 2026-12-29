# Use the workflow service in the desktop editor

New desktop profiles use the bundled [Node.js orchestrator](../backends/node/README.md). Existing profiles keep their saved command, including an empty command for offline editing. To switch back, choose **Local command** in **Settings → Frontend Settings**, enter `builtin:node` in **Backend command** and save. Clear both backend fields to edit offline.

To use another backend, open **Settings → Frontend Settings → Select backend…**. Choose a [backend directory](backend-integration.md#select-a-backend-in-coral) and click **Save** to load its registry. To use the JavaScript mock in a checkout after `npm ci`, choose `backends/mock` on Linux or macOS.

## Start with a selected backend

Run `npm run build` first, or use `npm run dev` to build and start in one command.

```sh
npm start -- --backend mock
npm start -- --backend node --configuration ./backend.config.json
npm start -- --backend python --python .venv/bin/python --configuration ./backend.config.json
npm start -- --backend none
```

With `--backend` or `--configuration`, the launcher uses a temporary desktop profile and removes it
when Electron exits. Your saved desktop settings are unchanged. A named backend
ignores inherited `CORAL_CONFIGURATION` and `DEALIIX_CONFIGURATION` values.
Pass `--configuration` to select a file for the mock, Node.js or Python backend.
The [Node.js orchestrator](../backends/node/README.md) accepts the same profiles as Python.
Use `npm run build:backend:node` to create a standalone backend directory. The Python
launcher uses `python3` by default (`python` on Windows); see the
[profile guide](../backends/python/README.md) to prepare its dependencies and settings.
Paths passed explicitly are relative to the starting directory. An explicitly
selected backend file is not copied: saving Backend Settings can still write
that file.

Without backend options, `npm start` uses your saved desktop settings as before.
For a custom backend command, `CORAL_BACKEND_COMMAND` still takes a JSON array
starting with an absolute executable path, and `CORAL_CONFIGURATION` supplies the
default profile path. These environment values initialize a profile without
saved settings. Pass `--configuration` alone to use the file with the bundled backend or the command supplied in the environment. A backend must advertise
configuration-file support to use the file.

Choose the active backend in **Settings → Frontend Settings**. Desktop options
include the local command, the simulated browser mock and the [local HTTP or remote HTTPS Python bridge](browser-demo.md#connect-to-a-remote-backend).
**Frontend Settings** uses the existing parameter editor for the backend command,
profile, workflow directory, theme, activity animation, and service URLs. The desktop saves
this private document as `frontend.config.json` in its Electron user-data
directory, using the [frontend settings schema](../schemas/desktop/frontend-settings.schema.json).
On save the desktop validates and loads the selected root backend.

For a local command, the desktop first discovers the backend with `backend exchange`.
**Backend Settings** appears only when the backend advertises `configure`.
**Check**, when available, validates the draft without writing. **Save to
backend settings** writes the profile selected in Frontend Settings.
**Save to workflow** embeds the settings in the workflow. Complete the
workflow save to retain the association. The node’s gear edits instance
overrides stored in the graph. See the [profile association
rules](../schemas/workflow-contract-v1.md#backend-configuration-association).

In either orchestrator, use **General** for local run records and
concurrency, **Execution environments** for installation roots and SSH,
**Workflow locations** for published collections, **Programs** for
executables, interpreters and child backends, and **Default node settings**
for built-in nodes. A fresh profile includes `localhost` and adds Python
and Bash interpreter entries when it detects them on PATH. The
[profile guide](../backends/python/README.md#configuration-and-documents)
lists the corresponding JSON keys.

Drag a selection input onto an empty part of the canvas to create and connect
a dropdown with the choices accepted by that input. Changing the dropdown edits
the node’s saved value. A selection can feed another input when every choice
it offers is accepted there.

**Import settings from file** opens the matching settings editor with a draft
for review. Both settings dialogs also offer **Import from file**.
Backend imports require a [settings document](../schemas/backend-settings.schema.json)
with an identity compatible with the active backend and its plugin.
Saving either settings form refreshes the registry. **Import Graph** starts in
the configured workflow directory, with the selected configuration file's
directory as the default when the backend supports a file. Backends that publish workflow collections can open and save graphs from
the same menu.

- **Validate** marks verified inputs and reusable stages in green.
  **Run** submits the open graph. If the backend offers partial execution,
  review the unavailable nodes before choosing **Proceed** or **Abort**.
- To revisit a run, reopen its workflow at the graph root and choose
  **Latest run → Reconnect to run** with its run ID. **View latest outputs** lists
  artifacts for the selected run. **Replay latest run** starts a new job
  from the saved graph. **Export replay script** downloads the recorded
  commands after the latest run succeeds. Review the [Bash replay limits](../backends/python/README.md#export-a-bash-replay)
  before executing the script. The job table shows state, logs and per-node status.
  The menu offers each action when the active backend supports it.
- Use a node's gear to edit or expose a configuration entry. Inside a CORAL
  subnetwork, a string can select a File connected to the parent stage.
  See [Use a parameter file in a workflow](parameter-files-in-runs.md). Free exposed inputs appear on the
  parent stage and can be connected from the orchestrator graph.
- On a VTK File or string node, the cube button opens the dataset in the
  configured visualizer using a path relative to its shared data directory.

## Elementary values and connections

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
[shared elementary value contract](../schemas/workflow-contract-v1.md#elementary-values).

When running through the Python backend, a string can reference a declared
output on its execution stage, for example `{output:bulk-grid.vtk}`. See
[Python backend file references](../backends/python/README.md#file-references)
for resolution rules and examples.

## Ordered file inputs on executables

Open the node gear and select **File ports**. For an executable with an aggregate
file input, add one path per input in command-line order, then **Save**.
For example, add `mox.json` followed by `large.json` to the 4C preparation
script. Connect each File node to its numbered input on the canvas. Paths fixed
by the executable arguments appear in the list already. Use the arrows to move
additional paths while keeping their connections. Additional paths can
include subdirectories, such as `output/terminals.csv`.

## File ports on CORAL nodes

Open the gear of the CORAL node on the parent canvas. Under **File ports**,
enter a port name, choose **Add file input** or **Add file output**, then
choose **Save**. Back on the canvas, connect the port to a File node and set
its path there. Inside the CORAL workflow, use `{input:mesh}` to read a File
connected to the input named `mesh`, or `{output:mesh}` to write the File
connected to the output named `mesh`. The stage's file ports are saved with
that workflow instance. Choose **Remove** next to a port to delete it on
the next save. A connected port asks for confirmation because its edges
will be removed. Other ports keep their connections.
