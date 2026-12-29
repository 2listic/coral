---
title: Choose, check and save a configuration
description: See which settings apply and where edits are saved.
---

## Know which settings you are editing

| Surface           | Effective input                                                         | Where it is stored                                                                     |
| ----------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Frontend Settings | Desktop preferences and launch settings                                 | `frontend.config.json` under Electron user data                                        |
| Backend Settings  | The effective installation or workflow profile                          | The destination selected in the dialog                                                 |
| Node gear         | Registry template with explicit instance overrides and connected inputs | Overrides in the workflow. Backends may expose a separate editable parameter resource. |
| Dashboard player  | Values prepared for the next run                                        | The submitted snapshot. Saved dashboard defaults stay in the workflow.                 |
| Pi profile        | Credentials, provider and model selected in Pi                          | The Pi profile directory                                                               |

The desktop starts with the saved FE settings. On a fresh profile,
`CORAL_BACKEND_COMMAND` and `CORAL_CONFIGURATION` seed the launch
fields. `CORAL_MCP_SOCKET` and `CORAL_SETTINGS_PRESET` name the desktop MCP
socket and a settings preset file. Each setting falls back to its earlier
name only if the corresponding Coral variable is unset.

| Preferred variable      | Fallback                  |
| ----------------------- | ------------------------- |
| `CORAL_BACKEND_COMMAND` | `DEALIIX_BACKEND_COMMAND` |
| `CORAL_CONFIGURATION`   | `DEALIIX_CONFIGURATION`   |
| `CORAL_MCP_SOCKET`      | `DEALIIX_MCP_SOCKET`      |
| `CORAL_SETTINGS_PRESET` | `DEALIIX_SETTINGS_PRESET` |

Importing a settings file opens a draft. Use an isolated
`ELECTRON_USERDATA` directory to try a different installation.

## Choose a save destination

Open **Backend Settings** on a service that supports configuration. **Check**
appears when the service advertises `configure_validation`. It validates the
draft without saving and reports problems at the relevant fields. Review the
available save actions before changing a shared installation.

The schema determines which control appears for each setting. A generic
`[Anything]` pattern can display a switch when the schema declares a boolean.
If the file specifies a conflicting type, **Update type in draft** replaces
the field’s type metadata and keeps its value, default and documentation.
You can dismiss the dialog without saving. Importing a value that violates
the schema reports the field and leaves your current draft intact.

Optional fields appear inside their section. Select **+** on a row to add
the field. If it accepts several types, choose one from **Add as…** on that
row. Use the section's **+** menu for entries you name yourself, such as
an execution environment, program or environment variable.

For either Coral orchestrator, **Execution environments** and **Programs**
correspond to the file keys `Hosts` and `Executables`. The information button
shows the key for a setting. Under **Programs**, add a **Program** and
select the **Program type** before filling in its other fields. See
[Create a working profile](/manual/backend/profiles/#create-a-working-profile)
for a complete example.

An empty field may show a light gray example such as `e.g: cluster.example.org`.
Start typing to replace the hint. Clear the field to see it again. The example
is never saved. A default supplied by the backend appears as editable text.

- **Save to backend settings** writes the profile selected in Frontend
  Settings. This can affect other workflows using the same profile.
- **Save to workflow** embeds the configuration with the open workflow. It
  leaves the selected settings file intact. If the workflow could not be
  saved or the save dialog was cancelled, save the workflow to persist the
  attached settings.

Try both destinations on disposable copies of the [thermal example](/manual/backend/thermal-dashboard/).
Change **General → Run records directory** to a new absolute path. First use **Save to
workflow**, reopen the graph and confirm that the original profile file is
unchanged. Then open an independent graph using the selected profile, choose
**Save to backend settings** and confirm that the file changed. With no
external file, a service with workflow configuration can still offer
**Save to workflow**.

## Reopen and move a workflow

With no profile association, the workflow uses the desktop’s selected service
and profile. An embedded profile travels inside the workflow. An external
association uses a path relative to the workflow and records the backend
identity and configuration digest. If that path disappears or the digest
changes, resolve the association before validating or submitting. **Open for
inspection** lets you read the graph while the profile remains unresolved.

A portable Coral backend profile takes machine resources from the destination
installation. Check paths, execution environments, programs and templates
there. In linked groups, follow the nearest enclosing linked profile for
node execution. The root profile owns the run store for those groups. A
[delegated backend](/manual/backend/scientific-workflows/#delegate-a-runtime-graph)
uses its own configuration and run IDs. Before sharing an export,
inspect its profiles for local paths and connection details and reopen it in a
second workspace.

See the [configuration contract](/platform/reference/workflow-contract/#backend-configuration-association)
and [desktop settings reference](/manual/reference/frontend-settings/).

Watch the [workflow destination](/platform/tutorials/?scope=all#save-backend-workflow) and [backend file destination](/platform/tutorials/?scope=all#save-backend-file) walkthroughs.
