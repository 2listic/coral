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

Use a Coral Python build with the v1 `exchange` command and named ports.
With the math plugin installed, probe the same launcher that the service
will use.

```sh
printf '%s\n' '{"version":1,"operation":"describe"}' |
  CORAL_PLUGINS=math coral exchange
```

Look for `coral-python` in `result.__backend.id` and for `print_number`
in the registry. In **Backend Settings → Programs**, add a **V1 compatible
backend**. Choose the execution environment and **CLI** transport. Set
**Executable** to the virtual environment's absolute `coral` path. Under
**Environment variables** add `CORAL_PLUGINS` with the value `math`.
After saving, place the delegated node, open its child canvas and connect
an integer literal to the `value` input of `print_number`. Validate the
workflow and check the child node states after running it.

Coral Python evaluates typed Python graphs. The Python orchestrator
coordinates stages. For an ordinary script, add a **General interpreter**
and select the Python executable and [script source](/manual/backend/profiles/#choose-the-program-type).

## Publish a Python plugin

- Put the implementation and its dependencies in one package. Register a typed operation using the entry-point pattern in the [plugin onboarding guide](https://github.com/2listic/coral-python/blob/main/docs/ONBOARDING.md).
- Test the function with representative Python inputs and compare those results with a graph that invokes the registered node. Expose predictable output types.
- Build a wheel and install it into a fresh environment with the host runtime. Check `coral plugins`, the registry and a sample graph before configuring the desktop profile.
- Include a small example and note any platform-dependent dependencies in the plugin's own guide.

## Install an independent plugin

In the environment with the matching Coral Python packages installed, run
this from the platform checkout.

```sh
python -m pip install --no-deps ./examples/manual/python-plugin
coral plugins
coral -p manual_scale register
coral -p manual_scale run examples/manual/scale-21.json --touch-dir "$(mktemp -d)"
python -c 'from manual_scale import manual_twice; assert manual_twice(21) == 42'
```

The [example package](https://github.com/2listic/coral/tree/main/examples/manual/python-plugin)
uses the `coral.plugins` entry-point group and registers the typed function
`manual_twice`. Check its input and result types in the generated registry and confirm that the sample graph returns 42.
Set `CORAL_PLUGINS` to `manual_scale` for the delegated program and use
the same virtual environment as the CLI. In a delegated graph pass the
literal 21 and check for 42 at an integer consumer. If discovery works in
the terminal only, check which launcher the service uses and its installed
entry points.
