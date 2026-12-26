# Run coral-cpp in Docker (Remote mode with Slurm + SSH)

This approach simulates a remote HPC cluster using Docker containers: one container runs coral-cpp with a Slurm scheduler and an SSH server, another runs the Coral visualizer. Use this to test the **remote + coral** execution mode without real cluster access.

## Prerequisites

A public/private SSH key pair. The public key is injected into the container at runtime; the private key is selected in the app Settings.

## Build and start the containers

[Update the C++ runtime](../README.md#use-the-latest-c-runtime) before building the image. Docker copies the local `coral-cpp` checkout.

Create a `.env` file in the repo root by copying the provided example (`.env` is gitignored):

```bash
cp .env.example .env
```

Edit it if your key is at a different path than `~/.ssh/id_ed25519.pub`.

The SSH server and the visualizer are published on host ports `2222` and `8008`. To run this stack next to another one that uses the same ports, such as the [dealii-X tutorial stack](run-dealiix-tutorial-stack.md), set other ports in `.env`:

```bash
CORAL_SSH_PORT=2223
VISUALIZER_PORT=8009
```

Then use those values for **Port** and the visualizer **URL** in [Configure the app](#configure-the-app), and for `ssh -p` below.

If `docker compose up` fails with `Bind for …:2222 failed: port is already allocated` (or `…:8008`), another stack already uses that port. Set the ports in `.env` as above, then run `docker compose up -d` again: it recreates the containers on the new ports.

Then:

```bash
docker compose up -d
```

To rebuild images (e.g. after updating the `coral-cpp` submodule or changing `Dockerfile.coral`):

```bash
docker compose up -d --build
```

## Set permissions on the shared data directory

The visualizer container runs as `mambauser` (a non-root user baked into the
image) whose UID does not match the host user, so the shared data directory
needs to be world-writable:

```bash
chmod a+w containers/shared-data
```

This only needs to be done once. Without it the visualizer will fail to save
files and will report permission errors in edit mode.

## Build coral-cpp inside the container

Connect via SSH:

```bash
ssh -p 2222 root@localhost
```

Or open a shell directly:

```bash
docker exec -it coral-ssh-slurm bash
```

Then build:

```bash
cd /app
cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build -j4
```

## Configure the app

In **Frontend Settings**, select the Python workflow service command and an absolute backend profile path. Start with the [example profile](../backend/examples/backend.config.json). Open **Backend Settings** to edit the installation. Saving writes the selected profile and refreshes the registry.

Declare the container as an SSH host in the Python profile. Set its work and run directories on that host and point the coral-cpp target to the binary and plugin built in the container.

## Shared data folder

`containers/shared-data/` is mounted into both containers:

- `coral-ssh-slurm` at `/app/shared-data/`
- `coral-visualizer` at `/deploy/data/`

Graph files written by the app and output files (`.vtk`, Slurm logs) produced by coral-cpp are all accessible here. You can inspect them locally or from inside the container:

```bash
docker exec -it coral-ssh-slurm cat /app/shared-data/graph.json
```

## Manual testing

### Generate the node registry

```bash
cd /app
./build/core/coral-cpp --plugin ./build/backends/dealii/libcoral_backend_dealii.so register --registry-path shared-data/registry.json
```

### Run a graph directly

```bash
/app/build/core/coral-cpp --plugin /app/build/backends/dealii/libcoral_backend_dealii.so run /app/shared-data/graph.json --touch-dir node-execution-status
```

### Read a file from outside the container

```bash
ssh -p 2222 root@localhost 'cat /app/shared-data/slurm-1.out'
```

### Test Slurm

```bash
srun whoami
sbatch --wrap="echo Hello from \$(hostname)" --output=hello.out
```

### Test Slurm and coral-cpp together

```bash
sbatch --wrap="/app/build/core/coral-cpp --plugin /app/build/backends/dealii/libcoral_backend_dealii.so run /app/shared-data/graph.json"
```

### Inspect a Slurm job (e.g. job id 2)

```bash
sacct -j 2 -n -X -p -o State,ExitCode,Start,End
```

| Flag | Meaning                            |
| ---- | ---------------------------------- |
| `-j` | job id                             |
| `-n` | no header                          |
| `-X` | exclude steps (top-level job only) |
| `-p` | pipe-delimited output              |
| `-o` | columns to display                 |

### Debug a pending job (e.g. job id 58)

```bash
scontrol show job 58
```

Check the `Reason=` field:

| Reason            | Meaning                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| `Resources`       | Nodes exist but are busy right now — will start once they free up                                               |
| `Dependency`      | Waiting on `--dependency=afterok:<id>` from another job (pipeline stage)                                        |
| `PartitionConfig` | The request can never be satisfied by the partition as defined — e.g. asking for more nodes than are registered |

For `PartitionConfig`, compare the request against what's actually available:

```bash
scontrol show job 58 | grep -E "Partition|NumNodes|NumCPUs|TimeLimit"
sinfo -N -l
scontrol show partition <partition_name> | grep -E "Nodes=|TotalNodes="
```

The single-container test cluster only registers **1 node**, so a job requesting `NumNodes=2` (e.g. an MPI job config with 2 nodes) will sit in `PartitionConfig` forever. Fix by setting the job's node count to `1` in the app's job config, then clear the stuck job and resubmit:

```bash
scancel 58
```

### Debug Slurm controller

```bash
slurmctld -Dvv
```
