---
title: Validate, submit and follow a run
description: Interpret run states, reconnect by run ID, replay a run or export its commands.
---

## Prepare an identifiable run

**Run** can submit the current graph with one click. On a Slurm backend
this can queue a job and consume time from your allocation when it starts.
Before selecting **Run**, check the target cluster, partition, requested
resources and time limit. Use **Validate** when available to check the
workflow without submitting a job.

1. Open the graph at its root. Verify that the palette shows the expected backend and that the graph has the intended inputs.
2. Save the workflow. Choose **Validate** if the backend offers preflight. Review the diagnostics attached to each stage. A good preflight checks what the service can resolve before submission. A program can still fail on input contents or numerical conditions.
3. Choose **Run**. If the service offers partial execution, review which steps will be unavailable before you proceed. Keep the run ID and the saved input set.
4. Follow the run in the job table and expand stages for logs. Open **View latest outputs** once the backend reports results. Check that the selected run ID matches the intended input.

| Signal            | What to check                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Validation fails  | Look for a missing connection, unknown type, missing file or incompatible configuration. Correct the affected node first. |
| Queued or pending | Check allocation, a blocked dependency, or a scheduler reason before editing the graph.                                   |
| Failed            | Open the first failed stage's log and inspect the effective arguments or inputs.                                          |
| Skipped           | Look for a failed dependency, a false condition or a reuse decision. Check whether an output was actually published.      |
| Succeeded         | Confirm required outputs exist and satisfy the scientific or data check for the case.                                     |

## Recover or compare

Choose an action from **Run** according to what you want to reproduce.
The menu shows the operations offered by the active backend.

| Goal                                    | Action                   | What happens                                                                                |
| --------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------- |
| Follow an existing job                  | **Reconnect to run**     | Open the original root workflow and enter the run ID. Coral resumes tracking it.            |
| Try an edited graph or new inputs       | **Run**          | Coral submits the current graph.                                                            |
| Repeat a successful run under Coral     | **Replay latest run**    | The backend checks the saved context and starts a new run. Consumers receive fresh results. |
| Inspect or reuse commands outside Coral | **Export replay script** | Coral downloads a Bash script for the latest run once it succeeds. Export starts no jobs.   |

Check the run ID before exporting. The download name includes that ID.
If a newer run is pending or failed, the export button is disabled. To
choose an earlier recording by ID, use the [Python backend CLI](/manual/backend/execution/#export-a-replay-script)
or the [Coral MCP server](/manual/extend/mcp-and-assistant/#export-a-recorded-run).

Pause, resume and cancel depend on advertised backend operations and the run state. Check whether the service accepts the action and what happens to currently running jobs. A pause can stop future work while an active stage finishes. If submission is interrupted, query the service or run history before submitting the same run again.

See [use results and share work](/manual/platform/results-and-sharing/) for downloads, datasets and provenance.
