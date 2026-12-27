# Run a C++ graph through the Python orchestrator

Install a compatible deal.II development package and make it discoverable by
CMake. From the Coral checkout, update coral-cpp from its main branch and build the runtime and plugin together. Leave the updated submodule revision unstaged.

```sh
git submodule update --init --remote -- coral-cpp
git -C coral-cpp submodule update --init --recursive
cmake -S coral-cpp -B coral-cpp/build -DCMAKE_BUILD_TYPE=Release
cmake --build coral-cpp/build --parallel
coral-cpp/build/core/coral-cpp -p coral-cpp/build/backends/dealii/libcoral_backend_dealii.so register
```

The example uses Linux library names. Verify the generated registry contains
the operations your graph needs. If the plugin is missing, check deal.II
detection and the build options in [coral-cpp](https://github.com/2listic/coral-cpp).

## Register a delegated stage

1. Connect the [Python orchestrator](../backends/python/README.md) through **Frontend Settings**. Select a writable installation profile. In **Backend Settings**, create a local host with an empty address and absolute `workdir` and `rundir` paths.
2. Add an executable with `node_id` set to `dealii` and `target` set to that host's name. Set `binary` and `plugin` to the absolute paths used by the registration command. Check and **Save to backend settings**.
3. Place the new stage on the root canvas. Open its child canvas and build a small graph with the registered operations. For a file writer, [bind the output at the stage boundary](parameter-files-in-runs.md).
4. Return to the root, validate and run. Check the stage log and the declared output. The [mesh and scene example](../backends/python/examples/mesh_scene/README.md) shows a complete handoff.

## Enable MPI when the runtime supports it

Set `mpi.launcher` on the host and `mpi_enabled` and `mpi_processes` on
the executable. Check overrides on the placed stage. The default
`mpi.coral_mode` of `backend` launches the runtime under MPI. Choose
`application` when the delegated application launches its own parallel
work. Check rank counts with a small case before scaling up.
