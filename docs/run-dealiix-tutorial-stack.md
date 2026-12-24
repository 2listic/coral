# Run Coral with ImmersX on the dealii-X tutorial stack

The [dealii-X tutorial stack](https://github.com/dealii-X/dealii-X/blob/main/doc/tutorial-containers.md) runs prebuilt images, for Linux AMD64 and ARM64:

| Service            | Image                              | What it runs                                                                                                                                    |
| ------------------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `coral-ssh-slurm`  | `ghcr.io/dealii-x/dealii-x`        | Slurm and an SSH server, on the [ImmersX](https://github.com/luca-heltai/immersx) image: coral-cpp, the ImmersX plugins, and the coral-cpp deal.II backend |
| `coral-visualizer` | `ghcr.io/2listic/coral-visualizer` | the VTK visualizer                                                                                                                              |
| Coral Desktop | [Image selected by the stack](https://github.com/dealii-X/dealii-X/blob/main/compose.yaml) | Coral in a browser through noVNC |

ImmersX reads parameter files through its "Initialize parameters" node, so use this stack to run graphs with parameter-file nodes end to end. Use it with the platform in the browser, or with the desktop app run from this repository. To test changes to coral-cpp from the `coral-cpp/` submodule, use [this repository's stack](run-coral-docker.md) instead, which builds coral-cpp inside its container.

## Prerequisites

A clone of dealii-X, initialized once:

```bash
git clone https://github.com/dealii-X/dealii-X.git
cd dealii-X
./scripts/tutorial-init.sh
```

`tutorial-init.sh` creates the SSH key pair in `.dealiix-tutorial/ssh/` and the `.dealiix-tutorial/shared-data/` folder. The commands below run from the dealii-X folder.

## Coral in the browser

```bash
docker compose pull
docker compose up -d --no-build
```

Open <http://localhost:6080>. Coral starts with the stack's settings, so you can validate a bundled graph without editing Settings, and the examples are in `/opt/dealiix/immersx/coral/examples`. The full description, including release versions, is in dealii-X's [doc/tutorial-containers.md](https://github.com/dealii-X/dealii-X/blob/main/doc/tutorial-containers.md).

## The desktop app on the stack's backend

Start only the backend and the visualizer:

```bash
docker compose pull coral-ssh-slurm coral-visualizer
docker compose up -d --no-build coral-ssh-slurm coral-visualizer
docker compose ps
```

Wait until `docker compose ps` shows `coral-ssh-slurm` as `healthy`. Its SSH server is on host port `2222` and the visualizer on `8008`, the same defaults as this repository's stack. To run both stacks at once, give one of them other ports: `CORAL_SSH_PORT` and `VISUALIZER_PORT` in a `.env` file next to its compose file (see [run-coral-docker.md](run-coral-docker.md#build-and-start-the-containers)).

### Connect the desktop

In **Frontend Settings**, select the Python workflow service command and an absolute backend profile path. Start with the [example profile](../backend/examples/backend.config.json). Open **Backend Settings** to edit the installation. Saving writes the selected profile and refreshes the registry.

Use the [ImmersX profile](../backend/examples/immersx.config.json) as a starting point. Configure the SSH host, identity file and working directories for this stack. The ImmersX 2D target uses `/usr/local/bin/coral-cpp-release` and `/opt/immersx/lib/immersx/coral/libcoral_backend_immersx_2.so`. Set the viewer URL to `http://localhost:8008` in Frontend Settings.

### Other plugins

The `_2` plugin is the 2D one. The backend has more, each selected by its executable target in the backend profile:

| Plugin                  | Coral binary path              | Coral plugin path                                                          |
| ----------------------- | ------------------------------ | -------------------------------------------------------------------------- |
| ImmersX 1D, 3D          | `/usr/local/bin/coral-cpp-release` | `/opt/immersx/lib/immersx/coral/libcoral_backend_immersx_1.so`, `_3.so`    |
| ImmersX 2D, Debug       | `/usr/local/bin/coral-cpp-debug`   | `/opt/immersx-debug/lib/immersx/coral/libcoral_backend_immersx_2_debug.so` |
| coral-cpp deal.II backend | `/usr/local/bin/coral-cpp-release` | `/opt/dealiix/coral/Release/lib/Release/libcoral_backend_dealii.so`        |

To list them:

```bash
docker compose exec coral-ssh-slurm ls /opt/immersx/lib/immersx/coral/ /opt/immersx-debug/lib/immersx/coral/ /opt/dealiix/coral/Release/lib/Release/
```

## Shared data folder

`<dealii-X>/.dealiix-tutorial/shared-data/` is mounted into both containers:

- `coral-ssh-slurm` at `/app/shared-data/`
- `coral-visualizer` at `/deploy/data/`

Parameter files referenced by a graph go here, and each run gets its own folder inside it.

## Try a graph with a parameter file

1. Copy ImmersX's Poisson example from the image into the shared folder:

   ```bash
   docker compose exec coral-ssh-slurm cp /opt/immersx/share/immersx/coral/examples/poisson_2d.json /opt/immersx/share/immersx/coral/examples/poisson_2d.prm /app/shared-data/
   ```

2. In the platform, load [`immersx-poisson-2d-parameter-file.json`](../examples/graphs/immersx-poisson-2d-parameter-file.json) with **Import Graph**. This graph has an explicit binding to the staged `poisson_2d.prm` resource.
3. Use the node's **Configure** gear to inspect the parameter tree and expose fields as inputs or outputs. The example already connects a value to `Domain / Initial refinement`.
4. Run. The run folder in `.dealiix-tutorial/shared-data/` holds a copy of `poisson_2d.prm` with the connected value, and `poisson_2d_used.prm`, which ImmersX writes next to the file it read. The source `poisson_2d.prm` is unchanged.

See [Parameter files in runs](parameter-files-in-runs.md) for file generation and resource editing.

The other ImmersX examples are in `/opt/immersx/share/immersx/coral/examples/` in the backend, each with its parameter file; files ending in `.in` are templates and do not run as they are.

### Ready-made graphs

Two graphs in this repository's [examples/graphs/](../examples/graphs/) already have resource bindings and connections. Stage the parameter files in `<dealii-X>/.dealiix-tutorial/shared-data/` and import the graphs with **Import Graph**. Use `poisson_2d.prm` from step 1 above and copy `refinement.prm` from this repository.

| Graph                                                                                                                 | Parameter files                                                                                   | What it shows                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [immersx-poisson-2d-parameter-file.json](../examples/graphs/immersx-poisson-2d-parameter-file.json)                   | `poisson_2d.prm`                                                                                  | A literal bound to `Initial refinement`                                                                                                                           |
| [immersx-poisson-2d-chained-parameter-files.json](../examples/graphs/immersx-poisson-2d-chained-parameter-files.json) | `poisson_2d.prm`, and [examples/parameters/refinement.prm](../examples/parameters/refinement.prm) | `refinement.prm` exposes `Mesh / Initial refinement` as an output, which feeds `poisson_2d.prm`'s `Initial refinement`; the run copy of `poisson_2d.prm` gets `4` |

## Other versions of the images

Run `docker compose config --images` in the dealii-X checkout to see the exact images and tags.
The [Compose file](https://github.com/dealii-X/dealii-X/blob/main/compose.yaml) lists the Coral Desktop image and its tag variable under the service that publishes port `6080`. Each tag defaults to `main`.

| Service            | Variable               | Published tags                             |
| ------------------ | ---------------------- | ------------------------------------------ |
| `coral-ssh-slurm`  | `DEALIIX_TAG`          | `main`, `vX.Y.Z`, `latest`                 |
| (its ImmersX base) | `IMMERSX_TAG`          | `main`, `vX.Y.Z`, `latest`, `sha-<commit>` |
| `coral-visualizer` | `CORAL_VISUALIZER_TAG` | `main`, `vX.Y.Z`, `latest`, `sha-<commit>` |
| Coral Desktop | See the Compose file above | `main`, `vX.Y.Z`, `latest` |

`sha-<commit>` exists for commits on the default branch. Set the variables in the dealii-X `.env` file, or in front of each `docker compose` command, and keep the same values for every command.

Branches and pull requests are not published: build their images locally under a `local` tag, then select it.

- **Coral Desktop**. From the Coral checkout run `docker build -f docker/platform.Dockerfile -t coral-desktop:local .`. In the dealii-X checkout set the desktop service’s `image` to `coral-desktop:local` in `compose.override.yaml`. Keep the service name from your checkout and verify the tag with `docker compose config --images`.
- **Visualizer**, from a coral-visualizer clone: `docker build -t ghcr.io/2listic/coral-visualizer:local .`, then `CORAL_VISUALIZER_TAG=local`.
- **ImmersX**, from an ImmersX clone: `docker build -t ghcr.io/luca-heltai/immersx:local .`, then, in dealii-X, rebuild the backend on it:

  ```bash
  IMMERSX_TAG=local DEALIIX_TAG=local docker compose build coral-ssh-slurm
  IMMERSX_TAG=local DEALIIX_TAG=local docker compose up -d --no-build
  ```

- **coral-cpp**, from a coral-cpp clone with its submodules: `docker build -t ghcr.io/2listic/coral-cpp:local .`, then build ImmersX on it with `docker build --build-arg CORAL_IMAGE=ghcr.io/2listic/coral-cpp:local -t ghcr.io/luca-heltai/immersx:local .` and continue as for ImmersX.

With a `local` tag, leave out `--pull` on `docker compose build` and do not `docker compose pull` the services you built: both look for the image on GHCR, where `local` does not exist. To pull the others, name them, e.g. `docker compose pull coral-visualizer`.

## Troubleshooting

### Coral cannot reach the backend or the visualizer

Backend discovery fails with `Timed out while waiting for handshake`, or the visualizer window stays empty. On some hosts Docker keeps a firewall rule for each container of a removed network, which blocks a new container that gets the same address. List these rules:

```bash
sudo iptables -t raw -S PREROUTING | grep -E '! -i br-[0-9a-f]+ -j DROP$'
```

A rule whose `br-…` is missing from `ip -br link show type bridge` is left over: remove it by running it with `-A` replaced by `-D` after `sudo iptables -t raw`.

### The visualizer window is empty after a few minutes

The visualizer stops after 5 minutes without a connected browser ([coral-visualizer#49](https://github.com/2listic/coral-visualizer/issues/49)). Start it again with `docker compose up -d --no-build coral-visualizer`.

## Stop the stack

From the dealii-X folder:

```bash
docker compose down
```

The files in `.dealiix-tutorial/` stay for the next start.
