# Test SSH and Slurm in a Docker lab

Use a disposable, isolated development machine. The repository's
[docker-compose.yml](../docker-compose.yml) publishes several ports and uses
root inside the test container. Use a dedicated test key and an empty shared
folder. For a local Python HTTP bridge, use the [Compose instructions](../site/src/content/docs/manual/backend/profiles.md#run-the-python-backend-with-docker-compose)
instead.

## Build and start the containers

Docker copies the checkout into the image. [Update coral-cpp](../README.md#use-the-latest-c-runtime) before building. From a fresh checkout, put the absolute path to the test **public** key in
`SSH_PUB_KEY_PATH` in `.env`. Keep the private key on the orchestrator machine.

```sh
git submodule update --init --recursive coral-visualizer
git submodule update --init --remote -- coral-cpp
git -C coral-cpp submodule update --init --recursive
mkdir -p containers/shared-data
cp .env.example .env
# Edit .env before starting the services.
docker compose up -d --build coral-ssh-slurm coral-visualizer
docker compose ps
docker compose exec coral-ssh-slurm sh -c 'cd /app && cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build --parallel'
docker compose exec coral-ssh-slurm sinfo
```

Verify the container host key, then test `ssh -p 2222 root@localhost sinfo`
with the test identity. The project server is optional. The compute container
sees `containers/shared-data` as `/app/shared-data` and the viewer sees it
as `/deploy/data`. Grant the viewer account read and traversal access to the
test data. Use a dedicated group or ACL for any additional write access.

## Configure the app

<!-- figure: remote-setup-ssh-host | Backend Settings for the disposable Slurm container on port 2222. -->

Save this source as `lab.source.json`. Replace the paths on the orchestrator
and check the binary and plugin inside the container. If you changed
`CORAL_SSH_PORT` or `VISUALIZER_PORT`, adjust the profile and probes too.

```json
{
  "runs_directory": "/home/alex/coral/run-records",
  "Hosts": {
    "slurm-container": {
      "address": "localhost",
      "workdir": "/app/shared-data",
      "rundir": "/app/shared-data/runs",
      "scheduler": "slurm",
      "visualizer_root": "/app/shared-data",
      "visualizer_url": "http://127.0.0.1:8008/",
      "ssh": {
        "user": "root",
        "port": "2222",
        "identity_file": "/home/alex/.ssh/id_ed25519"
      }
    }
  },
  "Executables": {
    "dealii": {
      "target": "slurm-container",
      "node_id": "dealii",
      "binary": "/app/build/core/coral-cpp",
      "plugin": "/app/build/backends/dealii/libcoral_backend_dealii.so"
    }
  }
}
```

```sh
python backends/python/src/orchestrator compile-profile lab.source.json > lab.config.json
```

Use the local Python backend with `lab.config.json` in **Frontend Settings**.
Follow the [delegated stage exercise](run-coral-local.md#register-a-delegated-stage)
using the registered container target and **RemoteFile**. Check the Slurm job
ID and open the declared VTK output in the viewer. Inspect the matching stage
directory under `containers/shared-data/runs`. Stop the lab from the same
checkout with `docker compose stop coral-ssh-slurm coral-visualizer`.
