---
title: coral-python
description: Expose Python functions and types as workflow nodes with a CORAL-compatible CLI.
---

The Python implementation provides a typed graph runtime in `coral-core` and the `coral` CLI through `coral-app`. Plugins register nodes through Python package entry points. The repository includes examples using PhiFlow and py-pde, as well as math and string plugins.

## Choose a setup

- **Run from wheels.** With Python 3.12 or newer and the project wheels in `dist/`, run `python -m pip install --find-links dist coral-app` in your environment. Install any plugin wheels the graph needs from the same directory.
- **Develop from source.** Clone [coral-python](https://github.com/2listic/coral-python), run `uv sync` in the checkout, and use `uv run coral --help` to check the CLI.

Run `coral register` to generate the registry and `coral run path/to/workflow.json` to execute a graph. Put `-p` and a comma-separated list of plugin names before the subcommand when selecting specific plugins.

## Connect Coral Desktop

In the Python orchestrator profile, set the target’s `binary` to the absolute path of the installed `coral` executable. Set `python_plugins` to a comma-separated list of plugin names. Follow [Run a coral-python workflow](../../platform/reference/python-orchestrator/#run-a-coral-python-workflow) to try the math plugin.

## Usage and examples

- [Install from wheels](https://github.com/2listic/coral-python#installation), [build wheels](https://github.com/2listic/coral-python#building-the-wheels-for-end-users), and [CLI usage](https://github.com/2listic/coral-python#usage)
- [Basic workflows](https://github.com/2listic/coral-python/tree/main/coral-app/examples), [PhiFlow workflows](https://github.com/2listic/coral-python/tree/main/plugins/coral-phiflow/examples), and [py-pde workflows](https://github.com/2listic/coral-python/tree/main/plugins/coral-pypde/examples)

## Development

- [Workspace setup](https://github.com/2listic/coral-python#development-setup) and [test suite guide](https://github.com/2listic/coral-python/blob/main/tests/README.md)
- [Implementation and extension guide](https://github.com/2listic/coral-python/blob/main/docs/ONBOARDING.md) for graph execution, registry generation, and adding plugins
- [Reviewing generated pull requests](https://github.com/2listic/coral-python/blob/main/docs/reviewing-generated-prs.md), [repository conventions](https://github.com/2listic/coral-python/blob/main/CLAUDE.md), and [design notes by issue](https://github.com/2listic/coral-python/tree/main/issues)
