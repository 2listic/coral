---
title: coral-python
description: Expose Python functions and types as workflow nodes with a CORAL-compatible CLI.
---

[Install the Python graph runtime](../../manual/components/python/) to run registered functions. In either [orchestrator](../../manual/backend/profiles/), add a **V1 compatible backend** under **Programs**. For CLI transport, select a `coral` installation with named ports and v1 `exchange` support. Set `CORAL_PLUGINS` in the program environment to select installed plugins.

## Usage and examples

- [Install from wheels](https://github.com/2listic/coral-python#installation), [build wheels](https://github.com/2listic/coral-python#building-the-wheels-for-end-users), and [CLI usage](https://github.com/2listic/coral-python#usage)
- [Basic workflows](https://github.com/2listic/coral-python/tree/main/coral-app/examples), [PhiFlow workflows](https://github.com/2listic/coral-python/tree/main/plugins/coral-phiflow/examples), and [py-pde workflows](https://github.com/2listic/coral-python/tree/main/plugins/coral-pypde/examples)

## Development

- [Workspace setup](https://github.com/2listic/coral-python#development-setup) and [test suite guide](https://github.com/2listic/coral-python/blob/main/tests/README.md)
- [Implementation and extension guide](https://github.com/2listic/coral-python/blob/main/docs/ONBOARDING.md) for graph execution, registry generation, and adding plugins
- [Reviewing generated pull requests](https://github.com/2listic/coral-python/blob/main/docs/reviewing-generated-prs.md), [repository conventions](https://github.com/2listic/coral-python/blob/main/CLAUDE.md), and [design notes by issue](https://github.com/2listic/coral-python/tree/main/issues)
