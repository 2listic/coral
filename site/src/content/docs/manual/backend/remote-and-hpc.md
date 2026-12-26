---
title: Configure SSH, Slurm and MPI
description: Verify remote execution paths, scheduler state and artifact visibility.
---

Begin with [From a laptop to a cluster](/manual/backend/scientific-computing/) for a complete example and downloadable profile.

## Bring up one remote target

1. Confirm the execution account can log in to the target using the SSH configuration intended for Coral. Verify host identity against the infrastructure's published information and use the site's account and key policies.
2. Choose writable work and run directories. Confirm the executable, plugin, input data and required libraries are available on the target. Use absolute target paths in the profile and relative File paths inside declared roots.
3. Add a host section with its address, SSH settings and directory mappings. Register the target from that host and validate a small serial input.
4. Submit a small job. Confirm stdout and one declared output are visible from the desktop. On a batch-only cluster, submit even the first test through the scheduler.

The repository has a [remote setup guide](/platform/guides/remote-setup/), a [standalone SSH example](/platform/guides/run-executable-remote/) and a [Docker and Slurm sandbox example](/platform/guides/run-coral-docker/). Use the cluster's policies and supplied launch tools for actual jobs.

## Identify the machine that owns each path

`ssh.identity_file` and `ssh.known_hosts_file` are optional absolute paths on
the orchestrator machine. `Hosts.<host>.parameter_directory` optionally adds a
directory for declared parameter resources on the execution host. The
orchestrator keeps metadata in its own local `runs_directory`. The host’s
`rundir` contains per-stage files and its `workdir` contains persistent data.
Use the [settings reference](/manual/reference/orchestrator-settings/) to verify
the exact keys.

## Add scheduler and MPI settings

| Setting                              | Check                                                                                                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scheduler`                          | Use `slurm` for batch allocation. Use a separate host profile for direct SSH if you support both modes.                                                  |
| Partition, node count and time limit | Choose values accepted by the cluster for the account and case size. Inspect the Slurm reason when a job is pending.                                     |
| MPI launcher and ranks               | The default launcher is `mpirun` on direct hosts and `srun` under Slurm. Serial stages request one node. Parallel stages use at most one node per rank.                       |
| CORAL MPI mode                       | Match how the application expects MPI to be launched. Consult the profile reference before changing launch ownership.                                    |
| Shared paths                         | Check that the login node, assigned compute nodes and viewer can see the required directories. A path valid for a submission host can fail inside a job. |

For a pending run, use its saved scheduler job ID with the site's usual monitoring commands. `squeue` shows current jobs. `scontrol show job` gives the pending reason or allocation. `sacct` can show terminal status where accounting is enabled. Reconnect in the desktop by Coral run ID. If cancellation reports failed cleanup, reconcile the scheduler state before retrying.

## Serve scientific outputs

Map the producing host's output root to a directory accessible by the viewer.
Configure `visualizer_root` and, where needed, the service's viewer URL under
the host settings. Verify a simple dataset before moving to PVD or PVTU
collections. Keep all referenced members available under the mapped tree.
For outputs on different hosts, use a workflow transfer or a deployment
with storage visible to both services.

See [host and scheduler settings](/platform/reference/python-orchestrator/#hosts-and-executables) for the full keys and defaults.
