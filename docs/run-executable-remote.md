# Run a Custom Executable Remotely (SSH)

This approach uses the **remote + executable** execution mode to run any deal.II-based program that follows the DealiiX executable contract on a remote machine over SSH — without Coral as an intermediary. Parameter files can be JSON (`.json`) or deal.II-style PRM (`.prm`).

## Prerequisites

Follow [run-coral-docker.md](run-coral-docker.md) to set up the SSH + Slurm containers and confirm the SSH connection works. You do not need Coral built inside the container for this mode — only the SSH server needs to be running.

## Set up the executable on the remote machine

`containers/shared-data/` is mounted into the container at `/app/shared-data/` (see `docker-compose.yml`), so copying files there locally makes them immediately visible inside the container.

Copy the step-70 source files from the repo into a `step-70` subfolder of the shared-data directory:

```bash
# From the repo root
cp examples/executables/step-70/step-70.cc containers/shared-data/step-70/step-70.cc
cp examples/executables/step-70/CMakeLists.txt containers/shared-data/step-70/CMakeLists.txt
```

Then build inside the container:

```bash
docker exec -it coral-ssh-slurm bash -c "
  cd /app/shared-data/step-70 &&
  cmake -B build -DCMAKE_BUILD_TYPE=Release &&
  cmake --build build -j4
"
```

## Configure the app

In **Frontend Settings**, select the Python workflow service command and an absolute backend profile path. Start with the [example profile](../tools/orchestrator/examples/backend.config.json). Open **Backend Settings** to edit the installation. Saving writes the selected profile and refreshes the registry.

Declare the SSH host and its working and run directories in the Python profile. Set the executable target to the absolute path of the binary on that host. Place the stage, edit its configuration in the gear, validate and submit.
