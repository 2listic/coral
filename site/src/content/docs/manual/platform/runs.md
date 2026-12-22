---
title: Validate, submit and follow a run
description: Interpret run and stage states, reconnect by run ID and recover from failures.
---

## Prepare an identifiable run

1. Open the graph at its root. Verify that the palette shows the expected backend and that the graph has the intended inputs.
2. Save the workflow. Choose **Run → Validate graph** if the backend offers preflight. Review the diagnostics attached to each stage. A good preflight checks what the service can resolve before submission. A program can still fail on input contents or numerical conditions.
3. Choose **Run new job**. If the service offers partial execution, review which steps will be unavailable before you proceed. Keep the run ID and the saved input set.
4. Follow the run in the job table and expand stages for logs. Open **View latest outputs** once the backend reports results. Check that the selected run ID matches the intended input.

| Signal | What to check |
| --- | --- |
| Validation fails | Look for a missing connection, unknown type, missing file or incompatible configuration. Correct the affected node first. |
| Queued or pending | Check allocation, a blocked dependency, or a scheduler reason before editing the graph. |
| Failed | Open the first failed stage's log and inspect the effective arguments or inputs. |
| Skipped | Look for a failed dependency, a false condition or a reuse decision. Check whether an output was actually published. |
| Succeeded | Confirm required outputs exist and satisfy the scientific or data check for the case. |

## Recover or compare

Use **Reconnect to run** from the original root workflow and enter its run ID where supported. Reconnect preserves the existing submission. To execute the current graph with newly edited inputs, use **Run new job**. **Replay latest run**, when available, uses the saved run snapshot and can still depend on resources in the execution environment.

Pause, resume and cancel depend on advertised backend operations and the run state. Check whether the service accepts the action and what happens to currently running jobs. A pause can stop future work while an active stage finishes. If submission is interrupted, query the service or run history before submitting the same run again.

See [use results and share work](/manual/platform/results-and-sharing/) for downloads, datasets and provenance.
