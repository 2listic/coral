---
title: Coral actions and MCP tools
---

This reference is generated from MCP discovery and the v1 execution service schema.
Availability is recorded for the reference fixtures. The current backend and desktop session determine which actions work in a live connection.

## Backend operations

| Contract operation | Protocol mock | Browser demo mock | Python orchestrator |
| ------------------ | ------------- | ----------------- | ------------------- |
| `describe`         | Yes           | Yes               | Yes                 |
| `configure`        | Yes           | —                 | Yes                 |
| `validate`         | Yes           | Yes               | Yes                 |
| `submit`           | Yes           | Yes               | Yes                 |
| `status`           | Yes           | Yes               | Yes                 |
| `logs`             | Yes           | —                 | Yes                 |
| `outputs`          | Yes           | Yes               | Yes                 |
| `cancel`           | Yes           | —                 | Yes                 |
| `pause`            | Yes           | —                 | Yes                 |
| `resume`           | Yes           | —                 | Yes                 |
| `replay`           | Yes           | —                 | Yes                 |
| `migrate`          | Yes           | —                 | —                   |
| `artifact`         | Yes           | Yes               | Yes                 |
| `list_workflows`   | —             | —                 | —                   |
| `read_workflow`    | —             | —                 | —                   |
| `write_workflow`   | —             | —                 | —                   |
| `resolve_files`    | Yes           | —                 | Yes                 |
| `read_parameters`  | Yes           | —                 | Yes                 |
| `write_parameters` | Yes           | —                 | Yes                 |

## Backend features

- `mock` — None advertised
- `browser-demo` — None advertised
- `orchestrator` — `configure_validation`, `linked_workflow_profiles`

## Frontend read actions

The desktop publishes these descriptors alongside its handlers.
Clients can discover them with `describe_coral_actions` or read `coral://actions/v1`.

| Action ID         | Existing MCP tool      | Purpose                                                                                                    |
| ----------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `snapshot`        | `get_active_workflow`  | Read the canonical document, graph path and revision of the desktop canvas.                                |
| `dashboard_state` | `get_active_dashboard` | Read the current dashboard page, run, draft and dashboard history revision without changing the open view. |

## Registered MCP tools

These names come from `tools/list` for the four server modes. Backend capabilities and revision checks still apply to individual calls.

| Tool                                    | Standalone | Desktop | Assistant | Administration |
| --------------------------------------- | ---------- | ------- | --------- | -------------- |
| `add_workflow_group`                    | Yes        | Yes     | Yes       | —              |
| `add_workflow_node`                     | Yes        | Yes     | Yes       | —              |
| `apply_active_instance_configuration`   | —          | Yes     | Yes       | —              |
| `apply_active_parameter_exposure`       | —          | Yes     | Yes       | —              |
| `apply_active_workflow`                 | —          | Yes     | Yes       | —              |
| `apply_backend_configuration`           | —          | —       | Yes       | Yes            |
| `check_backend_configuration`           | —          | —       | Yes       | Yes            |
| `choose_active_dashboard_input`         | —          | Yes     | Yes       | —              |
| `connect_workflow_ports`                | Yes        | Yes     | Yes       | —              |
| `control_workflow_run`                  | Yes        | Yes     | Yes       | —              |
| `describe_backend_configuration`        | —          | —       | Yes       | —              |
| `describe_coral_actions`                | Yes        | Yes     | Yes       | —              |
| `describe_node`                         | Yes        | Yes     | Yes       | —              |
| `describe_service`                      | Yes        | Yes     | Yes       | Yes            |
| `disconnect_workflow_ports`             | Yes        | Yes     | Yes       | —              |
| `discover_executables`                  | —          | —       | —         | Yes            |
| `edit_workflow_dashboard`               | Yes        | Yes     | Yes       | —              |
| `edit_workflow_graph`                   | Yes        | Yes     | Yes       | —              |
| `expose_dashboard_input`                | Yes        | Yes     | Yes       | —              |
| `follow_workflow_run`                   | —          | Yes     | Yes       | —              |
| `get_active_dashboard`                  | —          | Yes     | Yes       | —              |
| `get_active_graph_nodes`                | —          | Yes     | Yes       | —              |
| `get_active_workflow`                   | —          | Yes     | Yes       | —              |
| `get_known_workflow_runs`               | —          | Yes     | Yes       | —              |
| `import_subnetwork_dashboard`           | Yes        | Yes     | Yes       | —              |
| `inspect_active_instance`               | —          | Yes     | Yes       | —              |
| `inspect_executable`                    | —          | —       | —         | Yes            |
| `inspect_workflow_dashboard`            | Yes        | Yes     | Yes       | —              |
| `inspect_workflow_run`                  | Yes        | Yes     | Yes       | —              |
| `move_workflow_node`                    | Yes        | Yes     | Yes       | —              |
| `navigate_active_graph`                 | —          | Yes     | Yes       | —              |
| `open_active_dashboard`                 | —          | Yes     | Yes       | —              |
| `open_saved_workflow`                   | —          | Yes     | Yes       | —              |
| `open_workflow_artifact`                | —          | Yes     | Yes       | —              |
| `prepare_active_dashboard_run`          | —          | Yes     | Yes       | —              |
| `prepare_active_instance_configuration` | —          | Yes     | Yes       | —              |
| `prepare_active_parameter_exposure`     | —          | Yes     | Yes       | —              |
| `prepare_dashboard_run`                 | Yes        | Yes     | Yes       | —              |
| `preview_active_workflow_graph`         | —          | Yes     | Yes       | —              |
| `preview_active_workflow_save`          | —          | Yes     | Yes       | —              |
| `preview_backend_configuration`         | —          | —       | Yes       | Yes            |
| `preview_workflow_artifact`             | Yes        | Yes     | Yes       | —              |
| `query_execution_service`               | Yes        | Yes     | Yes       | —              |
| `read_active_parameter_resource`        | —          | Yes     | Yes       | —              |
| `read_desktop_action`                   | —          | Yes     | Yes       | —              |
| `read_node_parameters`                  | Yes        | Yes     | Yes       | —              |
| `read_saved_workflow`                   | —          | Yes     | Yes       | —              |
| `register_executable`                   | —          | —       | Yes       | Yes            |
| `run_workflow_editor_action`            | —          | Yes     | Yes       | —              |
| `save_active_workflow`                  | —          | Yes     | Yes       | —              |
| `search_nodes`                          | Yes        | Yes     | Yes       | —              |
| `search_saved_workflows`                | —          | Yes     | Yes       | —              |
| `set_group_ports`                       | Yes        | Yes     | Yes       | —              |
| `set_workflow_dashboard`                | Yes        | Yes     | Yes       | —              |
| `step_active_history`                   | —          | Yes     | Yes       | —              |
| `submit_active_dashboard_run`           | —          | Yes     | Yes       | —              |
| `submit_workflow`                       | Yes        | Yes     | Yes       | —              |
| `update_executable`                     | —          | —       | Yes       | Yes            |
| `validate_workflow`                     | Yes        | Yes     | Yes       | —              |
| `write_active_parameter_resource`       | —          | Yes     | Yes       | —              |
| `write_execution_service`               | Yes        | Yes     | Yes       | —              |
