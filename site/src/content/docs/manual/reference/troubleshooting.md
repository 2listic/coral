---
title: Troubleshoot a Coral installation
description: Identify the component that owns an error and preserve evidence before retrying.
---

## Start at the failure boundary

| Symptom                                        | First check                                                                                 | Relevant guide                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Old profile rejected                           | Check `General`, each environment’s `connection` and `root`, and the `kind` of each program | [Configure the backend](/manual/backend/profiles/#create-a-working-profile)              |
| Delegated node unavailable                     | Run `describe` through the child’s `exchange` command and inspect its operations            | [Runtime graphs](/manual/backend/scientific-workflows/#delegate-a-runtime-graph)         |
| Palette empty or node missing                  | Backend command, profile identity, discovery diagnostic and target installation             | [Set up the editor](/manual/platform/setup/)                                             |
| Connection refused or import changes ports     | Scope, exact port IDs, direction, compatible types and registry version                     | [Find and connect nodes](/manual/workflow-canvas/)                                       |
| Linked workflow or collection missing          | Parent directory, readable linked path, collection settings and profile                     | [Reuse workflows](/manual/platform/reuse/)                                               |
| Missing file or no new output                  | Producer, consumer, alias, owning host and run directory                                    | [Files and parameters](/manual/backend/files-and-parameters/)                            |
| Run pending or stage skipped                   | Run ID, dependency graph, conditional nodes and scheduler reason                            | [Follow a run](/manual/platform/runs/)                                                   |
| Bash export missing or disabled                | Backend capability, latest run state, original profile and recording                        | [Export a replay script](/manual/backend/execution/#if-export-is-unavailable)            |
| Chart or image is missing                      | Selected run, artifact name, producing stage, numeric headers and viewer capabilities       | [Dashboards](/manual/platform/dashboards/)                                               |
| VTK opens without pieces                       | Viewer mount, collection layout and file permissions                                        | [Visualizer](/manual/components/visualizer/)                                             |
| Cannot sign in or share                        | Project server URL, account permission and service logs                                     | [Remote Server](/manual/components/remote-server/)                                       |
| Assistant cannot edit or tools are unavailable | Active desktop/profile, MCP endpoint status, permissions and current workflow revision      | [MCP](/manual/extend/mcp-and-assistant/) and [AI Assistant](/manual/platform/assistant/) |

Collect the application version, backend and plugin revisions, the failed
operation, a minimal input or equivalent fixture and the run ID. Include the
first useful error and any scheduler job ID. Remove credentials and unrelated private data before
sharing a profile or log.

## Reference map

- [Workflow contract](/platform/reference/workflow-contract/) and [schema index](/platform/reference/schemas/) for document and wire formats.
- [Orchestrator options](/platform/reference/python-orchestrator/) for profile keys, ports, resource and execution behavior.
- [Local executable test](/platform/guides/run-executable-local/), [SSH checks](/platform/guides/remote-setup/) and [Docker lab](/platform/guides/run-coral-docker/) for isolating execution failures.
- [Component references](/components/) for upstream installation details, APIs and tutorials.
- [Release notes](/platform/releases/changelog/) for support changes and the release history.
