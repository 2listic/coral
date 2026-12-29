---
title: Configure SSH, Slurm and MPI
description: Verify remote execution paths, scheduler state and artifact visibility.
---

Begin with [From a laptop to a cluster](/manual/backend/scientific-computing/) for a complete example and downloadable profile.

## Bring up one remote target

1. Confirm the execution account can log in to the target using the SSH configuration intended for Coral. Verify host identity against the infrastructure's published information and use the site's account and key policies.
2. Choose writable work and run directories. Confirm the executable, plugin, input data and required libraries are available on the target. Choose an absolute root on the target and use relative File paths inside the declared directories.
3. Under **Execution environments**, add an environment, choose **SSH** and set its address, account and root directory. Select it as the program’s target and validate a small serial input.
4. Submit a small job. Confirm stdout and one declared output are visible from the desktop. On a batch-only cluster, submit even the first test through the scheduler.

The repository has a [remote setup guide](/platform/guides/remote-setup/), a [standalone SSH example](/platform/guides/run-executable-remote/) and a [Docker and Slurm sandbox example](/platform/guides/run-coral-docker/). Use the cluster's policies and supplied launch tools for actual jobs.

## Identify the machine that owns each path

Each environment in `Hosts` has an absolute `root` on its execution
machine. Two environments can use the same physical host with different
roots, environment variables and scheduling limits. Set individual
overrides under `Hosts.<name>.directories` when the defaults do not match
the installation.

| Directory key         | Default on execution machine | Purpose                                                                                |
| --------------------- | ---------------------------- | -------------------------------------------------------------------------------------- |
| `workdir`             | `{root}/work`                | Persistent inputs and published outputs.                                               |
| `rundir`              | `{root}/runs`                | A separate directory for each run and stage.                                           |
| `workflowdir`         | `{root}/workflows`           | Base for File nodes with this location and default directory for workflow collections. |
| `parameter_directory` | `{root}/parameters`          | Declared parameter resources.                                                          |
| `visualizer_root`     | `{root}`                     | Prefix mapped to the viewer's data root.                                               |

The orchestrator machine owns `General.runs_directory` for run records and
logs. It also reads `ssh.identity_file` and `ssh.known_hosts_file`. Both SSH
paths are optional and must be absolute when supplied.

Use **Workflow locations** to publish collections in the picker. For example,
the following top-level entry exposes the default workflow directory on
`cluster_a` for reading and a second collection for saving. Changing a
collection's `directory` leaves the base for File nodes unchanged.

```json
{
  "workflow_locations": {
    "shared": { "target": "cluster_a", "label": "Shared examples" },
    "projects": {
      "target": "cluster_a",
      "directory": "/scratch/alex/projects",
      "label": "My projects",
      "writable": true
    }
  }
}
```

## Add scheduler and MPI settings

1. Under the execution environment, add a named entry such as `batch` to
   **Slurm profiles** (`slurm_profiles`). Set its `partition`, `nodes` and
   `time_limit` according to site policy. Select `batch` in the program's
   **Slurm profile** (`slurm_profile`). Leaving the program's profile unset
   selects direct execution by default. Check the selection on the placed node.
2. For a parallel executable, enable MPI and choose the number of ranks.
   `mpi.launcher` and `mpi.mpi_processes` belong to the environment.
   The launcher defaults to `mpirun` for direct execution and `srun` under
   Slurm. A serial stage requests one node. A parallel stage requests up to
   the profile's node count, with at most one node per rank.
3. For a **V1 compatible backend** using **CLI**, Slurm can schedule the
   submission command. Coral starts a single `exchange` process. Configure
   parallel work inside the child backend. An **HTTP** endpoint handles
   its own scheduling.
4. Verify that the login node, assigned compute nodes and viewer can see
   the required directories. A path valid for a submission host can fail
   inside a job.

For a pending run, use its saved scheduler job ID with the site's usual monitoring commands. `squeue` shows current jobs. `scontrol show job` gives the pending reason or allocation. `sacct` can show terminal status where accounting is enabled. Reconnect in the desktop by Coral run ID. If cancellation reports failed cleanup, reconcile the scheduler state before retrying.

## Serve scientific outputs

Map the producing host's output root to a directory accessible by the viewer.
Configure `directories.visualizer_root` and, where needed,
`visualizer_url` in the execution environment. Verify a simple dataset before moving to PVD or PVTU
collections. Keep all referenced members available under the mapped tree.
For outputs on different hosts, use a workflow transfer or a deployment
with storage visible to both services.

See the [settings inventory](/manual/reference/orchestrator-settings/) for the full keys and defaults.
