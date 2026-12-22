---
title: Run and inspect the backend from a terminal
description: Use CLI discovery, validation, foreground and background execution, logs and outputs.
---

## Choose the command for the job

From the matching checkout with the backend environment active, set `profile`
to a compiled settings file and `workflow` to a saved workflow JSON. With the
[thermal example](/manual/backend/thermal-dashboard/) use its generated
`backend.config.json` and `cli.json`.

```sh
python backend/orchestrator --configuration "$profile" validate "$workflow"
python backend/orchestrator --configuration "$profile" run "$workflow"
```

Use `run` for a foreground job whose final state you want immediately. Use
`submit` for a background job and set `run_id` to the ID returned by that command.

```sh
python backend/orchestrator --configuration "$profile" submit "$workflow"
python backend/orchestrator --configuration "$profile" status "$run_id"
python backend/orchestrator --configuration "$profile" logs "$run_id"
python backend/orchestrator --configuration "$profile" outputs "$run_id"
```

Pass a stage ID to `logs` for a focused view. For long logs use the reported pagination cursor. Use the same profile when retrieving a run. Consult `backend/orchestrator --help` for the local version's available actions.

## Trace the schedule and data flow

File and explicit dependency links determine which stages can start. Independent stages may run in parallel. On supported targets you can configure exclusivity and MPI resources. A condition can skip a stage. Review downstream requirements if a skipped stage supplies a file. Some validated nodes may already be available. The runtime verifies dependencies and checks required outputs as stages finish.

The default policy runs the stage again. `if_missing`, where offered, can reuse a previous result for a successful stage with matching inputs and permanent outputs. Review the reported reuse state. If a changed setting should affect an output, confirm it enters the configuration or arguments and record the effective run inputs.

## Preserve evidence

Read a failed stage's stderr and the concrete filename or parameter involved. The local run records identify the execution target and stage directories. Capture the effective parameters, run ID and produced files before cleaning them. Keep the environment available if you need to reconnect from another client or replay later.

For remote jobs use the scheduler checks in [the administration guide](/manual/backend/remote-and-hpc/). For request, status and error formats see [the workflow contract](/platform/reference/workflow-contract/).
