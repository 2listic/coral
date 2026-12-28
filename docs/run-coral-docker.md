# Test SSH and Slurm in a Docker lab

Use a disposable, isolated development machine. The repository's
[docker-compose.yml](../docker-compose.yml) publishes several ports and uses
root inside the test container. Use a dedicated test key and an empty shared
folder. For a local Python HTTP bridge, use the [Compose instructions](../site/src/content/docs/manual/backend/profiles.md#run-the-python-backend-with-docker-compose)
instead.

## Build and start the containers

Docker copies the checkout into the image. Choose a [coral-cpp build](../README.md#use-the-latest-c-runtime)
with named ports and v1 `exchange` before building the image. From a fresh checkout, put the absolute path to the test **public** key in
`SSH_PUB_KEY_PATH` in `.env`. Keep the private key on the orchestrator machine.

```sh
git submodule update --init --recursive coral-visualizer
git -C coral-cpp submodule update --init --recursive
mkdir -p containers/shared-data
cp .env.example .env
# Edit .env before starting the services.
docker compose up -d --build coral-ssh-slurm coral-visualizer
docker compose ps
docker compose exec coral-ssh-slurm sh -c 'cd /app && cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build --parallel'
docker compose exec coral-ssh-slurm sinfo
printf '%s\n' '{"version":1,"operation":"describe"}' | docker compose exec -T \
  -e CORAL_PLUGIN=/app/build/backends/dealii/libcoral_backend_dealii.so \
  coral-ssh-slurm /app/build/core/coral-cpp exchange
```

Verify the container host key, then test `ssh -p 2222 root@localhost sinfo`
with the test identity. The project server is optional. The compute container
sees `containers/shared-data` as `/app/shared-data` and the viewer sees it
as `/deploy/data`. Grant the viewer account read and traversal access to the
test data. Use a dedicated group or ACL for any additional write access.

## Configure the app

<!-- figure: remote-setup-ssh-host | Backend Settings for the disposable Slurm container on port 2222. -->

Save this source as `lab.source.json`. Replace the paths on the orchestrator
and confirm that the container's `describe` reply lists the expected
deal.II nodes and all four required operations. The named Slurm profile
runs the serial CLI submission inside the allocation. If you changed
`CORAL_SSH_PORT` or `VISUALIZER_PORT`, adjust the profile and probes too.

```json
{
  "General": {
    "runs_directory": "/home/alex/coral/run-records"
  },
  "Hosts": {
    "slurm-container": {
      "visualizer_url": "http://127.0.0.1:8008/",
      "ssh": {
        "user": "root",
        "port": "2222",
        "identity_file": "/home/alex/.ssh/id_ed25519"
      },
      "connection": "SSH",
      "root": "/app/shared-data",
      "directories": {
        "workdir": "/app/shared-data",
        "rundir": "/app/shared-data/runs",
        "visualizer_root": "/app/shared-data"
      },
      "address": "localhost",
      "slurm_profiles": {
        "batch": {}
      }
    }
  },
  "workflow_locations": {},
  "Executables": {
    "dealii": {
      "target": "slurm-container",
      "node_id": "dealii",
      "binary": "/app/build/core/coral-cpp",
      "environment": {
        "CORAL_PLUGIN": "/app/build/backends/dealii/libcoral_backend_dealii.so"
      },
      "slurm_profile": "batch",
      "kind": "V1 compatible backend",
      "transport": "CLI"
    }
  }
}
```

```sh
python backends/python/src/orchestrator compile-profile lab.source.json > lab.config.json
```

Use the local Python backend with `lab.config.json` in **Frontend Settings**.
Follow the [delegated stage exercise](run-coral-local.md#register-a-delegated-stage)
using the registered container target. Check the Slurm job ID and child
status. For a graph that writes VTK, use **RemoteFile** and open its
declared output in the viewer. Inspect the matching stage
directory under `containers/shared-data/runs`. Stop the lab from the same
checkout with `docker compose stop coral-ssh-slurm coral-visualizer`.
