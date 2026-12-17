# Run Coral Locally (no Docker, no SSH)

This approach runs the **local + coral** execution mode directly on your machine without Docker, SSH, or Slurm. Serial and single-host MPI runs are supported; MPI uses `mpirun`.

## Install deal.II

```bash
sudo apt install libdeal.ii-dev
```

For a newer version of deal.II:

```bash
sudo add-apt-repository ppa:ginggs/deal.ii-9.7.1-backports
sudo apt update
sudo apt install libdeal.ii-dev
```

## Clone and build Coral

From the Coral checkout, build the [Coral C++](https://github.com/2listic/coral-cpp) submodule:

```bash
cmake -S coral -B coral/build -DCMAKE_BUILD_TYPE=Release
cmake --build coral/build -j4
```

After the build you should have:

- `coral/build/core/coral` — the Coral CLI binary
- `coral/build/backends/dealii/libcoral_backend_dealii.so` — the deal.II plugin

## Configure the app

In **Frontend Settings**, select the Python workflow service command and an absolute backend profile path. Start with the [example profile](../backend/examples/backend.config.json). Open **Backend Settings** to edit the installation. Saving writes the selected profile and refreshes the registry.

Declare a local host with writable work and run directories and a CORAL target with the absolute binary and plugin paths from the build above. Place the delegated stage and open its child canvas.

## Manual testing

### Generate the node registry

```bash
./coral/build/core/coral -p ./coral/build/backends/dealii/libcoral_backend_dealii.so register
```

### Run a graph

```bash
./coral/build/core/coral -p ./coral/build/backends/dealii/libcoral_backend_dealii.so run graph.json --touch-dir nodes-exec-status/1
```

### Run locally with MPI

Install an MPI implementation that provides `mpirun`, then enable **Use MPI** in
the Run dialog and set the number of **Processes**. Coral receives the MPI plugin
configuration automatically. The equivalent command is:

```bash
mpirun -np 4 ./coral/build/core/coral \
  -p ./coral/build/backends/dealii/libcoral_backend_dealii.so \
  run graph.json --touch-dir nodes-exec-status/1
```

If the MPI launcher requires additional flags, configure them under Settings →
Execution → local → MPI launcher.
