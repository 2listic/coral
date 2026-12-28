---
title: From a laptop to a cluster
description: Test a solver locally, submit MPI jobs through Slurm and open results on a GPU server that shares the cluster filesystem.
---

A small flow simulation fits on your laptop. The production mesh already lives
on a cluster, and its solution spans hundreds of files. Keep the editor and
the Python orchestrator on your laptop. Submit the large case through the
cluster login host and let Coral Visualizer on a GPU server read the results
where the solver wrote them.

![The laptop submits through SSH and opens the viewer over HTTPS. Slurm starts MPI ranks that write to scratch. The visualization server reads the same files.](../../../../assets/cluster-workflow.svg)

[Download the example profile source](/manual/examples/flow.source.json).
It registers two installations of an **illustrative** solver, `flow`. Supply
your own binary, arguments, account and paths. For a first test with a
standard utility, [copy a file locally](/platform/guides/run-executable-local/).

The two **Execution environments** (`Hosts`) describe where code runs.
This example uses separate **Programs** (`Executables`) so both solver
installations appear as distinct nodes. The visualization server
needs access to the files and a running Visualizer service. It needs no
solver installation or separate execution target.

## 1. Check the solver locally

Use the same solver version and input format on both machines. Here the
program accepts `--mesh` and `--output`, writes a `flow.pvtu` index and
leaves its VTU pieces beside it. Establish a reference value on a coarse
mesh, such as the outlet flux at the last time step.

1. [Install the Python orchestrator](/manual/backend/profiles/#install-the-python-orchestrator) on the laptop. Create writable local directories for records, inputs and stage files. Put `small.msh` in the local `workdir`.
2. Edit the downloaded JSON. To work offline, keep only `laptop` in `Hosts` and `FlowLocal` in `Executables`. Keep a separate copy of the complete source for the cluster.
3. From an activated backend checkout, compile the edited source into a new profile. In **Settings → Frontend Settings**, select **Local command**, the [backend command](/manual/platform/setup/#choose-and-verify-a-workflow-service) and the compiled configuration file. Save and find the local solver in the palette.

```sh
python backends/python/src/orchestrator compile-profile flow.source.json > flow.config.json
```

4. Connect a **LocalFile** (`workdir`, `small.msh`) to the local solver's `mesh` input. Connect `field` to a **LocalFile** marked as an output with path `flow.pvtu` and location `rundir`. Keep the pieces together in the stage directory.
5. Choose **Validate** and fix any missing inputs. Choose **Run** and check the output against the reference value. Save this small workflow for future comparisons.

## 2. Prepare the cluster and the shared scratch directory

Ask the site for an SSH login host, a Slurm partition, an MPI launcher and a
viewer endpoint reachable from the laptop. The example uses these paths.

| Machine                 | What must be visible there                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Laptop                  | `/home/alex/coral/records` for the orchestrator's run history, plus SSH credentials                                  |
| Login and compute nodes | `/opt/flow/bin/flow` and the same `/scratch/alex/flow/work` and `/scratch/alex/flow/runs` directories                |
| Visualization server    | The same `/scratch/alex/flow` subtree mounted as the viewer data root, typically `/deploy/data` inside the container |

[Check SSH and scheduler access](/platform/guides/remote-setup/) from the
laptop. Within a small allocation, verify the compute nodes can read the
mesh, load the solver's libraries and write to `runs`. Stage the small test
mesh once under `work`. Leave the production mesh on scratch.

Keep your local entries and add the `cluster_a` environment and `FlowCluster` program from the complete source. Compile to
a different configuration file and select it. **Backend Settings** should show
`FlowCluster` targeting `cluster_a` with Slurm profile `batch`. The two programs use distinct IDs, `flow_local` and `flow_cluster`. Existing local nodes continue to target the laptop.

## 3. Submit the small case, then scale up

1. Save a separate copy of the graph. Replace the local solver with the cluster solver and use **RemoteFile** nodes for both files. Leave the target on `auto` for a single unambiguous producer or consumer. Otherwise select the corresponding cluster executable. Keep the same relative paths and port connections.
2. For the first test set `Hosts.cluster_a.slurm_profiles.batch.nodes` to `1` and use a small rank count allowed by the site. Check the placed stage’s MPI settings and validate before submission. **Run** can queue a real allocation. The login host submits the job. Slurm starts the solver on the compute nodes.
3. Compare the same quantity and time step with the local run, allowing for floating-point differences between MPI reductions. Then point the input at the production mesh. The example requests eight ranks across two nodes with `srun` and a 20-minute limit. Adjust all three to the case.
4. Save the **Coral run ID** for **Latest run → Reconnect to run** and the **Slurm job ID** for `squeue`. Keep the orchestrator and its SSH access available to monitor the job and launch dependent stages. Reconnecting the editor needs the original run records.

## 4. Open the field on the visualization server

Set `directories.visualizer_root` to `/scratch/alex/flow` in `cluster_a` and
`visualizer_url` to the site's viewer base URL, here `https://viz.a.example.org/`.
Choose **Latest run → View latest outputs → Open VTK dataset** on `flow.pvtu`.

For example, the solver writes
`/scratch/alex/flow/runs/run-42/3/flow.pvtu`. The backend strips the mapped
root and passes `runs/run-42/3/flow.pvtu` to the viewer's `/api/open` endpoint.
The viewer opens `/deploy/data/runs/run-42/3/flow.pvtu` and the pieces it references.
The two services can use different mount points as long as the relative path
selects the same files.

Check the mesh bounds, field range and piece count. If the index opens but
part of the mesh is missing, check the paths and read permissions of the VTU
pieces from the viewer account. Configure GPU access and server-side rendering
on the [Visualizer host](/manual/components/visualizer/). Confirm that the rendering process uses the intended GPU.

## 5. Decide what crosses the network

| Task                                  | Data movement                                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Submit and monitor                    | The workstation exchanges commands, status, logs and output metadata with the login host.                                      |
| Post-process on the same host         | Connect the producer's `rundir` File to the next stage. Both stages use the same run copy.                                     |
| Inspect a field with shared storage   | The server reads the dataset directly. With remote rendering the client receives the view. No workflow **Transfer** is needed. |
| Bring back a summary                  | Connect **RemoteFile → Transfer → LocalFile** for a small CSV. Previews and downloads also move data to the client.            |
| Copy between distinct SSH connections | **Transfer** streams through the orchestrator. The bytes cross the laptop even without a temporary local file.                 |

For example, [run a post-processor on the cluster](/platform/guides/pipelines/)
and return only `summary.csv` for a local plot. Keep the PVTU dataset on
scratch for interactive inspection.

## 6. Add a second site

Give cluster B its own execution environment, SSH account, scratch paths, Slurm profiles,
launcher and viewer mapping. Register its solver under a distinct `node_id`
and select B for its files. Give it a new viewer URL if the two sites have separate visualization servers. Repeat the small comparison and open one dataset
before scaling up. Keep dependent stages on the same site when possible.
Verify shared storage by reading a test file on both hosts before relying on identical paths.

Record the solver build, mesh version, profile and run IDs with the comparison.
Archive the index **and its pieces** before the site's scratch cleanup deadline.
See [SSH, Slurm and MPI settings](/manual/backend/remote-and-hpc/) for scheduling and recovery.
