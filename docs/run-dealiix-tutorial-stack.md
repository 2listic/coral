# Use the dealii-X tutorial cluster with Coral Desktop

Use this exercise for ImmersX after checking [SSH and Slurm](remote-setup.md).
The [dealii-X stack](https://github.com/dealii-X/dealii-X/blob/main/doc/tutorial-containers.md)
supplies the runtime and viewer. Run the Python orchestrator on the workstation
with Coral Desktop. Record the image versions and match the ImmersX plugin to
the workflow before comparing results.

## Start the services

```sh
git clone https://github.com/dealii-X/dealii-X.git
cd dealii-X
./scripts/tutorial-init.sh
docker compose config --images
docker compose pull coral-ssh-slurm coral-visualizer
docker compose up -d --no-build coral-ssh-slurm coral-visualizer
docker compose ps
```

Wait for the SSH service to be healthy. With the defaults, the workstation
reaches SSH on `localhost:2222` and the viewer on `http://localhost:8008/`.
Stop any other lab using these ports. The optional noVNC service on port
6080 displays a containerized desktop. Its viewer preset alone cannot
configure the workflow backend. Paths and credentials for that session
must be accessible inside the appropriate containers.

## Connect the workstation

Use a copy of the [ImmersX profile](../backends/python/examples/immersx.config.json)
with the [Python orchestrator](../backends/python/README.md). In **Frontend Settings**
choose the local command and that profile. Check these values against your
stack in **Backend Settings**.

- In **General**, keep `runs_directory` on the workstation outside the shared folder. Under **Execution environments**, add an environment named `stack`. Set `connection` to `SSH`, `address` to `localhost`, `root` to `/app/shared-data` and `ssh.port` to `2222`. Set `ssh.user` to the stack account and `ssh.identity_file` to the absolute path of the matching private key under `.dealiix-tutorial/ssh/` on the workstation.
- Set `directories.workdir` to `/app/shared-data` and `visualizer_url` to the viewer endpoint. The root supplies the default `directories.visualizer_root` and `directories.rundir` resolves to `/app/shared-data/runs`. The workstation sees the same subtree under `.dealiix-tutorial/shared-data/`.
- Under **Programs**, edit the existing ImmersX entry. Keep its `node_id`. Choose **V1 compatible backend**, `target` set to `stack` and `transport` set to `CLI`. For ImmersX 2D check `binary` (`/usr/local/bin/coral-cpp-release`) and `environment.CORAL_PLUGIN` (`/opt/immersx/lib/immersx/coral/libcoral_backend_immersx_2.so`) inside the compute container. To use Slurm, add a named `slurm_profiles` entry on `stack` and select it through `slurm_profile` on the program.
- Verify that the installed runtime supports [v1 exchange](run-coral-local.md) with the selected plugin. The examples below also need parameter resources and instance ports inside the child workflow. Validate those interfaces with the actual container image before running. A child limited to registered nodes with fixed ports cannot run these examples unchanged.

## Try a graph with a parameter file

1. Copy ImmersX's Poisson example from the image into the shared folder:

   ```bash
   docker compose exec coral-ssh-slurm cp /opt/immersx/share/immersx/coral/examples/poisson_2d.json /opt/immersx/share/immersx/coral/examples/poisson_2d.prm /app/shared-data/
   ```

2. In the platform, load [`immersx-poisson-2d-parameter-file.json`](../examples/graphs/immersx-poisson-2d-parameter-file.json) with **Import Graph**. This graph has an explicit binding to the staged `poisson_2d.prm` resource.
3. Use the node's **Configure** gear to inspect the parameter tree and expose fields as inputs or outputs. The example already connects a value to `Domain / Initial refinement`.
4. Validate and run. The run folder in `.dealiix-tutorial/shared-data/` holds a copy of `poisson_2d.prm` with the connected value, and `poisson_2d_used.prm`, which ImmersX writes next to the file it read. The source `poisson_2d.prm` is unchanged.

See [Parameter files in runs](parameter-files-in-runs.md) for file generation and resource editing.

The other ImmersX examples are in `/opt/immersx/share/immersx/coral/examples/` in the backend, each with its parameter file; files ending in `.in` are templates and do not run as they are.

### Ready-made graphs

Two graphs in this repository's [examples/graphs/](../examples/graphs/) already have resource bindings and connections. Stage the parameter files in `<dealii-X>/.dealiix-tutorial/shared-data/` and import the graphs with **Import Graph**. Use `poisson_2d.prm` from step 1 above and copy `refinement.prm` from this repository.

| Graph                                                                                                                 | Parameter files                                                                                   | What it shows                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [immersx-poisson-2d-parameter-file.json](../examples/graphs/immersx-poisson-2d-parameter-file.json)                   | `poisson_2d.prm`                                                                                  | A literal bound to `Initial refinement`                                                                                                                           |
| [immersx-poisson-2d-chained-parameter-files.json](../examples/graphs/immersx-poisson-2d-chained-parameter-files.json) | `poisson_2d.prm`, and [examples/parameters/refinement.prm](../examples/parameters/refinement.prm) | `refinement.prm` exposes `Mesh / Initial refinement` as an output, which feeds `poisson_2d.prm`'s `Initial refinement`. The run copy of `poisson_2d.prm` gets `4` |

## Stop the lab

Once jobs have finished, run `docker compose stop coral-ssh-slurm coral-visualizer`
from the dealii-X checkout. Keep the shared files if you want to inspect them later.
