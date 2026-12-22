---
title: Use and extend Coral Python
description: Install the Python runtime, discover plugins, execute a graph and publish your own operation.
---

## Run an existing graph

Use Python 3.12 or later and the wheels from the matching Coral Python build.
Install into a dedicated environment. Obtain `coral-app`, `coral-core` and
the wheels for the plugins you will use from the same package set.

```sh
python -m pip install --find-links dist coral-app
coral plugins
coral register
coral run path/to/workflow.json
```

Check one of the packaged [collection examples](https://github.com/2listic/coral-python/tree/main/coral-app/examples/collections).
To select plugins, put the `-p` option before the subcommand. For example,
after installing the math and string plugins run `coral -p math,string register`.
The CLI uses Python entry-point discovery in the active environment. The
repository includes heavier plugins for PhiFlow and py-pde with their own
dependencies. Start with an example from the plugin's matching revision.

Use the [wheel and source-install guide](https://github.com/2listic/coral-python#installation)
for building the wheels yourself. Isolate progress files with `--touch-dir`
when running more than one case. The runtime can report per-node progress via
files in that directory.

## Connect it to a workflow service

Point the installed target at the virtual environment's absolute `coral`
launcher, or the `coral-py` helper when using a compatible source workspace.
Set the Python plugin names. Confirm that registration from that target
returns the same plugin list as your terminal. Import a matching child graph
and map file or parameter bindings through the parent. A service can use
Coral Python and Coral C++ in different targets.

Coral Python evaluates typed Python graphs. The Python orchestrator coordinates
stages and can also launch a standalone script. Use an ordinary executable
target when a program only needs arguments and files.

## Publish a Python plugin

- Put the implementation and its dependencies in one package. Register a typed operation using the entry-point pattern in the [plugin onboarding guide](https://github.com/2listic/coral-python/blob/main/docs/ONBOARDING.md).
- Test the function with representative Python inputs and compare those results with a graph that invokes the registered node. Expose predictable output types.
- Build a wheel and install it into a fresh environment with the host runtime. Check `coral plugins`, the registry and a sample graph before configuring the desktop profile.
- Include a small example and note any platform-dependent dependencies in the plugin's own guide.
