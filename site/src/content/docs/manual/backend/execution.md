---
title: Run and inspect the backend from a terminal
description: Use CLI discovery, validation, foreground and background execution, logs, outputs and Bash replay.
---

## Choose the command for the job

From the matching checkout with the backend environment active, set `profile`
to a compiled settings file and `workflow` to a saved workflow JSON. With the
[thermal example](/manual/backend/thermal-dashboard/) use its generated
`backend.config.json` and `cli.json`.

```sh
python backends/python/src/orchestrator --configuration "$profile" validate "$workflow"
python backends/python/src/orchestrator --configuration "$profile" run "$workflow"
```

Use `run` for a foreground job whose final state you want immediately. Use
`submit` for a background job and set `run_id` to the ID returned by that command.

```sh
python backends/python/src/orchestrator --configuration "$profile" submit "$workflow"
python backends/python/src/orchestrator --configuration "$profile" status "$run_id"
python backends/python/src/orchestrator --configuration "$profile" logs "$run_id"
python backends/python/src/orchestrator --configuration "$profile" outputs "$run_id"
```

Pass a stage ID to `logs` for a focused view. For long logs use the reported pagination cursor. Use the same profile when retrieving a run. Consult `backends/python/src/orchestrator --help` for the local version's available actions.

## Trace the schedule and data flow

File and explicit dependency links determine which stages can start. Independent stages may run in parallel. **General → Maximum parallel stages** limits the whole run. Each execution environment can impose its own additional limit. Setting either to 0 removes only that limit. On supported targets you can configure exclusivity and MPI resources. A condition can skip a stage. Review downstream requirements if a skipped stage supplies a file. Some validated nodes may already be available. The runtime verifies dependencies and checks required outputs as stages finish.

The default policy runs the stage again. `if_missing`, where offered, can reuse a previous result for a successful stage with matching inputs and permanent outputs. Review the reported reuse state. If a changed setting should affect an output, confirm it enters the configuration or arguments and record the effective run inputs.

## Export a replay script

The Python orchestrator records the commands it dispatches after resolving
arguments and checking the cache. To inspect a successful run, use
**Latest run → Export replay script** in Coral or supply its ID at the terminal.
The CLI writes the script to standard output. Use a private directory
because arguments, explicit environment settings and generated files can
contain sensitive values.

```sh
out=$(mktemp -d)
python backends/python/src/orchestrator --configuration "$profile" \
  export-run-bash "$run_id" > "$out/replay.sh"
bash -n "$out/replay.sh"
less "$out/replay.sh"
```

`bash -n` checks syntax only. Review the commands, SSH destinations and
fixed output paths before running or sharing the script. Keep the original
programs, input files, cached results and credentials available. The script
embeds generated inputs, such as a solver deck. It does not bundle the
solver or copy the external data.

### Check the thermal example

Use the [thermal workspace](/manual/backend/thermal-dashboard/#prepare-the-workspace)
and the ID from a successful run of its `cli.json`. In that shell, set
`profile="$lab/thermal/backend.config.json"` and `run_id` to the returned
ID. Export it as above.
After review, execute the script with the same environment active.

```sh
bash "$out/replay.sh"
```

Copy the value after `Replay directory ID:` into `replay_id` below.
The script writes to fresh stage directories. This ID locates files on
disk and cannot be used with Coral's **Reconnect to run**.

```sh
replay_id='replay-...'  # Replace with the printed ID
runs="$lab/thermal/runs"
for file in 1/delta.csv 3/profile.csv 5/zones.csv 7/map.png; do
  cmp "$runs/$run_id/$file" "$runs/$replay_id/$file" || break
done
```

With the same scan, programs and environment, expect all four comparisons
to finish silently. If a file differs, start with the first differing stage
and check its inputs.

### What changes in Bash

- Stages run sequentially in dispatch order. MPI launches keep their recorded arguments. Slurm submissions wait for completion. SSH and transfer commands still need access to the original hosts.
- A cache hit reuses the recorded files. A generated input or a scalar argument keeps its recorded value. For example, if a producer now returns 12 instead of 10, a consumer recorded with argument 10 still receives 10.
- Bash leaves results in the replay directories. Commands with fixed destinations can still overwrite files. Use **Replay latest run** for backend checks, fresh scalar values, output publication and job tracking.

### If export is unavailable

The HTTP demo bridge and managed profiles disable Bash export. For a local
run, use the original profile and check that the run succeeded. Keep the
run's `commands.jsonl`, `plan.json` and any `inputs/` snapshots together.
Runs made before recording was available need a new execution. A missing
or changed snapshot, an incomplete journal or the 8 MiB export limit can
also prevent export.

## Preserve evidence

Read a failed stage's stderr and the concrete filename or parameter involved. The local run records identify the execution target and stage directories. Capture the effective parameters, run ID and produced files before cleaning them. Keep the environment available if you need to reconnect from another client or replay later.

For remote jobs use the scheduler checks in [the administration guide](/manual/backend/remote-and-hpc/). For request, status and error formats see [the workflow contract](/platform/reference/workflow-contract/).
