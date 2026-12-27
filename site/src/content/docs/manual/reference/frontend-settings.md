---
title: Frontend settings reference
---

These defaults apply to a fresh desktop profile. Environment variables supply initial backend values and older installations can inherit the theme and service URLs. The saved file is `frontend.config.json` in Electron’s user-data directory.

Follow [desktop setup](/manual/platform/setup/) for the launch command and [configuration and profiles](/manual/platform/configuration/) for save destinations. See the [schema and example index](/manual/reference/formats/) for document structure.

| Setting                              | Default        | Meaning                                                                                                                                                     |
| ------------------------------------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Backend command`                    | `builtin:node` | Use builtin:node for the bundled backend or enter a JSON array starting with an absolute executable path. Clear both backend fields for offline editing.    |
| `Backend configuration file`         | Empty          | Optional absolute file path. Used if the backend advertises configuration-file support.                                                                     |
| `Enable MCP`                         | `true`         | Allow authenticated local MCP clients to edit settings and workflows and run them with your permissions.                                                    |
| `MCP port`                           | `38123`        | Local port for the Coral MCP server.                                                                                                                        |
| `Workflow directory`                 | Empty          | Absolute local directory shown when opening or saving a workflow. Blank uses the selected backend configuration file directory when supported.              |
| `Theme`                              | `auto`         | Follow the system appearance with auto.                                                                                                                     |
| `Success notification duration (ms)` | Empty          | Milliseconds to display green notifications, including MCP confirmations. Enter a whole number from 1 to 300000, or leave blank for the original durations. |
| `Error notification duration (ms)`   | Empty          | Milliseconds to display red notifications. Enter a whole number from 1 to 300000, or leave blank for the original durations.                                |
| `Preview refresh interval`           | `1000`         | Milliseconds between checks for a new revision of a visible dashboard preview.                                                                              |
| `Activity animation`                 | `pulse`        | Animation for running nodes and palette discovery.                                                                                                          |
| `Dashboard`                          | See below      | Personal display preferences for the dashboard player.                                                                                                      |
| `Shortcuts`                          | See below      | Optional keyboard bindings for the active editor. Mod means Command on macOS and Control on other platforms. Missing entries use the application defaults.  |
| `VTK visualizer URL`                 | Empty          | Use the final VTK visualizer URL. If HTTP redirects to HTTPS, enter the HTTPS URL directly. The viewer blocks changes of scheme, host or port.              |
| `Project server URL`                 | Empty          | HTTP(S) endpoint for login and shared projects.                                                                                                             |
| `Pi profile directory`               | Empty          | Absolute path to the Pi profile that supplies the assistant’s credentials and model. Blank uses Pi’s default.                                               |

## Dashboard

These preferences affect the [dashboard player](/manual/platform/dashboards/) on this device. The editor and saved workflow keep their original layout.

| Setting            | Default    | Meaning                                                                                                 |
| ------------------ | ---------- | ------------------------------------------------------------------------------------------------------- |
| Dashboard style    | Scientific | Choose typography and spacing in the dashboard player.                                                  |
| Font scale         | 100        | Scale dashboard text from 80 to 150 percent.                                                            |
| Layout adaptation  | Automatic  | Switch to reading order when panels get narrow, keep the grid with scrolling, or always use one column. |
| Run details        | Collapsed  | Show the run identifier in an initially collapsed or expanded section. Errors stay visible.             |
| Plot color palette | Automatic  | Choose CSV curve colors. Line patterns also distinguish the series.                                     |
| Number format      | Automatic  | Display numeric results and plot ticks. Automatic keeps the original result text.                       |

## Shortcuts

Mod is Command on macOS and Control on other systems. The desktop checks for conflicts with existing and reserved bindings.

| Action        | Default       |
| ------------- | ------------- |
| Undo          | `Mod+Z`       |
| Redo          | `Mod+Shift+Z` |
| Delete        | `Backspace`   |
| Multi-select  | `Mod`         |
| Selection box | `Shift`       |

## Importable example

The example uses empty connection settings. Set the command and service URLs for your installation before saving. Import opens a draft for review. Each value is a string in a ParameterTree leaf. The app additionally checks command arrays, absolute paths, HTTP(S) URLs, ranges and shortcut conflicts.

[Download frontend settings JSON](/manual/examples/frontend.config.json).
