---
title: Use and extend Coral C++
description: Install the native graph runtime, run a graph and expose a scientific library as a plugin.
---

## Run an existing graph

Use a `coral-cpp` executable and a plugin built against the same Coral SDK,
build configuration and compiler-dependent libraries. Start with a packaged
build or [build the matching source](https://github.com/2listic/coral-cpp#build-system-cmake).
If you build the optional deal.II plugin, check that CMake detected the
intended deal.II installation.

Set the binary and plugin paths to their installed absolute paths and select
a graph provided for that plugin.

```sh
"$coral_cpp" --help
"$coral_cpp" --plugin "$plugin" register --registry-path node_types.json
"$coral_cpp" --plugin "$plugin" run "$graph"
```

Open the registry and find a node type used by the graph. Use a fresh output
directory when the graph writes files. If loading fails, check the plugin
path and configuration and use the exact graph variant for that plugin.
If the registry works but the graph reports an unknown type, compare the
saved signatures and the installed registry before changing node IDs.

## Delegate a C++ graph through Coral Platform

Use a build of `coral-cpp` with the v1 `exchange` command. Check discovery
in the execution environment, using the same binary and library as above.

```sh
printf '%s\n' '{"version":1,"operation":"describe"}' |
  CORAL_PLUGIN="$plugin" "$coral_cpp" exchange
```

Look for your operation in `result`, with inputs and outputs keyed by port
ID. Check that `result.__backend.operations` lists `describe`, `validate`,
`submit` and `status`.

In **Backend Settings → Programs**, add a **V1 compatible backend**.
Select the target environment and **CLI** transport. Set **Executable**
to the path of `coral-cpp`. In **Environment variables** add
`CORAL_PLUGIN` with the absolute path of the library, for example a
matching deal.II module. The orchestrator appends `exchange` itself.
Use the child canvas to test a small graph with registered nodes and named
ports. The [program settings](/manual/backend/profiles/#choose-the-program-type)
describe how the orchestrator selects the runtime.

## Author a plugin using the installed SDK

1. Choose a small operation with explicit inputs and outputs. Define how values, references and ownership behave for the types the plugin registers.
2. Build the plugin as a module using the installed CMake package. Use the same shared core and matching Debug or Release configuration as the runtime.
3. Register types and functions and export the plugin ABI from the SDK headers. Use a distinct identifier for each variant and preserve compatible registrations across releases.
4. Register the plugin with the matching CLI and inspect the resulting registry. Exercise one known result through a direct call, a standalone graph and the installed editor profile.

```cmake
find_package(coral CONFIG REQUIRED)
add_library(coral_backend_example MODULE plugin_example.cc)
target_link_libraries(coral_backend_example PRIVATE coral::core)
```

Use the [plugin and registry guide](https://github.com/2listic/coral-cpp#backend-plugins-and-registries)
for the ABI entry points and the [C++ API reference](https://github.com/2listic/coral-cpp#api-reference-user-facing)
for building and serializing typed networks. The repository's deal.II plugin
is a reference for wrapping a library with numerics and file outputs.

## Verify the installed target

Exercise serial execution before MPI. Verify that every rank loads a compatible
environment when the graph uses parallel facilities. In a combined
installation, treat the runtime binary, SDK, plugin, graph and solver output
as separately identifiable artifacts.

## Build the standalone SDK example

The [integer plugin](https://github.com/2listic/coral/tree/main/examples/manual/cpp-plugin)
registers `manual_twice` with an integer input named value and an integer
result. From the platform checkout, set `coral_prefix` to the installed SDK
prefix and build with the same compiler, build type and Coral version as the
CLI. This example uses a release build.

```sh
cmake -S examples/manual/cpp-plugin -B /tmp/coral-manual-cpp-build \
  -DCMAKE_PREFIX_PATH="$coral_prefix" -DCMAKE_BUILD_TYPE=Release
cmake --build /tmp/coral-manual-cpp-build
```

Set `plugin` to the absolute path of the resulting module and register it
with the CLI as above. Inspect the registry for `manual_twice`. In a
delegated graph use an int literal with value 21 as the input and connect the
result to an integer consumer. Check for 42 in the result. If the registry
shows a different signature or cannot load the plugin, first compare the
SDK and runtime version, then the compiler and library search paths.
