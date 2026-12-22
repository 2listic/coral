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
"$coral_cpp" --plugin "$plugin" register node_types.json
"$coral_cpp" --plugin "$plugin" run "$graph"
```

Open the registry and find a node type used by the graph. Use a fresh output
directory when the graph writes files. If loading fails, check the plugin
path and configuration and use the exact graph variant for that plugin.
If the registry works but the graph reports an unknown type, compare the
saved signatures and the installed registry before changing node IDs.

To run through Coral Platform, declare the installed launcher and plugin in
a target of the chosen workflow service. The [local runtime walkthrough](/platform/guides/run-coral-local/)
describes the Coral execution backend. Use that service's delegated stage to
open the child canvas. Bind the input and output files at the boundary before
connecting other stages.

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
