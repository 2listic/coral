# Run a C++ graph through the Python orchestrator

Install a compatible deal.II development package and make it discoverable by
CMake. Use a coral-cpp revision with named ports and v1 `exchange`. On
Linux the build also needs the OpenSSL development files. Build the runtime
and plugin together from the Coral checkout.

```sh
git -C coral-cpp submodule update --init --recursive
cmake -S coral-cpp -B coral-cpp/build -DCMAKE_BUILD_TYPE=Release
cmake --build coral-cpp/build --parallel
binary="$PWD/coral-cpp/build/core/coral-cpp"
plugin="$PWD/coral-cpp/build/backends/dealii/libcoral_backend_dealii.so"
printf '%s\n' '{"version":1,"operation":"describe"}' | CORAL_PLUGIN="$plugin" "$binary" exchange
```

The example uses Linux library names. Inspect `result.__backend.operations`
for `describe`, `validate`, `submit` and `status`, then confirm that `result`
includes the node types your graph needs. If the plugin is missing, check deal.II
detection and the build options in [coral-cpp](https://github.com/2listic/coral-cpp).

## Register a delegated stage

1. Connect the [Python orchestrator](../backends/python/README.md) through **Frontend Settings**. Select a writable installation profile. In **Backend Settings → General** choose a persistent run records directory.
2. Under **Execution environments**, add `local` with `connection` set to `Local` and an absolute `root`. The stage directories default to `<root>/runs`. Keep them separate from the orchestrator's records.
3. Under **Programs**, add a **V1 compatible backend**. Set `node_id` to `dealii`, `target` to `local` and `transport` to `CLI`. Set `binary` to the executable path and add `CORAL_PLUGIN` under `environment` with the library path from the previous command. **Check** the draft and **Save to backend settings**.
4. Place the new stage on the root canvas. Open its child canvas and build a small graph using the discovered operations. Start with registered nodes and named ports. Check support for optional features such as file bindings before using them.
5. Return to the root, validate and run. Inspect the stage and child states. The [mesh and scene example](../backends/python/examples/mesh_scene/README.md) illustrates how to hand a file to another stage.

## Parallel applications

Use **General executable** for an MPI solver that needs the orchestrator to
launch ranks. Set `mpi.launcher` on its environment and `mpi_enabled` and
`mpi_processes` on the program. A delegated CLI stage launches one
`exchange` process. Configure any internal parallel execution in the child
backend. See [remote setup](remote-setup.md) for Slurm profiles.
