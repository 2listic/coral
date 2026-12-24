# Remote setup guide

Connect Coral Desktop to a remote host running the coral-cpp and Slurm containers.

## Architecture

The local desktop opens an SSH tunnel through the remote host's native SSH service on port `22`. That tunnel exposes the services below on the local machine.

| Local endpoint   | Service on the remote host                                                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `localhost:2222` | `coral-ssh-slurm` container, whose SSH service listens on port `22` and is published as host port `2222`. Slurm and `/app/build/core/coral-cpp` run inside this container. |
| `localhost:8008` | Coral Visualizer HTTP service.                                                                                                                                             |
| `localhost:8080` | Optional Coral Remote Server HTTP service.                                                                                                                                 |

The tunnel runs as a regular user for safety — even if the SSH key is compromised,
access is limited to that user's privileges on the host. The Electron app SSHes
into the container as `root` through the tunnel, but that risk is contained inside Docker.

## Prerequisites

- Docker installed and your user in the `docker` group on the remote machine
- Your SSH public key in `/home/<remote-user>/.ssh/authorized_keys` on the remote machine (for the tunnel)
- Your SSH public key copied to `/home/<remote-user>/.ssh/<yourname>_id_ed25519.pub` on the remote machine (for the container)

## Step 1 — clone the repository on the remote machine

Clone the public repository and its submodules.

```bash
git clone --recursive https://github.com/2listic/coral.git
```

The `--recursive` flag is required to also fetch the `coral` and other submodules.
If you forgot it, run this afterwards:

```bash
git submodule update --init --recursive
```

## Step 2 — copy your public key to the remote machine

```bash
scp ~/.ssh/id_ed25519.pub <remote-user>@<remote-host>:~/.ssh/<yourname>_id_ed25519.pub
```

Then on the remote machine, append it to the user's `authorized_keys`:

```bash
cat ~/.ssh/<yourname>_id_ed25519.pub >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

## Step 3 — create a `.env` file on the remote machine

The SSH public key path is machine-specific, so it is configured via a `.env`
file that is gitignored and must be created on each machine. Copy the provided
example and set the correct path:

```bash
cp .env.example .env
# then edit .env and set SSH_PUB_KEY_PATH to the actual path, e.g.:
# SSH_PUB_KEY_PATH=/home/<remote-user>/.ssh/<yourname>_id_ed25519.pub
```

## Step 4 — set permissions on the shared data directory

The visualizer container runs as `mambauser` (a non-root user baked into the
image) whose UID does not match the remote user, so the shared data directory
needs to be group- or world-writable:

```bash
chmod a+w containers/shared-data
```

This only needs to be done once. Without it the visualizer will fail to save
files and will report permission errors in edit mode.

## Step 5 — build and start the containers

```bash
docker compose up -d --build
```

## Step 6 — build coral-cpp inside the container

This takes several minutes the first time:

```bash
ssh -p 2222 root@localhost 'cd /app && cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build'
```

## Step 7 — open the SSH tunnel on your local machine

Keep this session open while using the app. Specifying the user explicitly overrides
any `User` rule you may have in `~/.ssh/config` for this host:

```bash
ssh -L 2222:localhost:2222 -L 8008:localhost:8008 -L 8080:localhost:8080 <remote-user>@<remote-host>
```

## Step 8 — configure the Electron app

In **Frontend Settings**, select the workflow service and the profile for
this installation. If you use the [Python orchestrator](../backend/README.md),
open **Backend Settings** and expand the host entry under **Hosts**. Through
the tunnel the ports match the local stack, so use these values:

| Field             | Value                                                   |
| ----------------- | ------------------------------------------------------- |
| Address           | `localhost`                                             |
| SSH port          | `2222`                                                  |
| User              | `root`                                                  |
| Identity file     | `~/.ssh/id_ed25519` (your local private key)            |
| Host workdir      | `/app/shared-data`                                      |
| Coral binary path | `/app/build/core/coral-cpp`                             |
| Coral plugin path | `/app/build/backends/dealii/libcoral_backend_dealii.so` |

<!-- figure: remote-setup-ssh-host | Backend Settings showing a Slurm container reached through the local SSH tunnel on port 2222. -->

Save and check that the registry shows the expected target. Open a small
workflow and use **Run → Validate graph** before submitting.

## Verification checklist

```bash
# Tunnel is up and container SSH works
ssh -p 2222 root@localhost 'echo hello'

# Slurm is healthy inside the container
ssh -p 2222 root@localhost 'sinfo'

# CORAL binary exists
ssh -p 2222 root@localhost '/app/build/core/coral-cpp --help'

# Visualizer is reachable
curl http://localhost:8008
```
