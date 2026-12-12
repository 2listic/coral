---
title: Development guide
description: Find the platform's development, architecture, testing, and release documentation.
---

See the [repository README](https://github.com/2listic/dealiiX-platform/blob/main/README.md) for the complete development instructions.

## Editor development

- [Development setup and build commands](https://github.com/2listic/dealiiX-platform#development), [linting and formatting](https://github.com/2listic/dealiiX-platform#linting-and-formatting), and [TypeScript configuration](https://github.com/2listic/dealiiX-platform#typescript)
- [Electron and Svelte debugging](https://github.com/2listic/dealiiX-platform#debugging), [settings presets](https://github.com/2listic/dealiiX-platform#settings-presets), and [application architecture](https://github.com/2listic/dealiiX-platform/blob/main/CLAUDE.md#architecture)
- [Overloaded nodes](../reference/unified-node/) for the canvas behavior, port definitions, and overload resolution

## Backend integration and tests

- [Workflow contract v1](../reference/workflow-contract/) and [schemas, examples, and field-by-field reference](../reference/schemas/)
- [JavaScript protocol mock](../reference/protocol-mock/) for local contract checks and the example workflow
- [Backend integration](../reference/backend-integration/) for the subprocess protocol and advertised capabilities
- [Python orchestrator](../reference/python-orchestrator/) for installation profiles, run controls, scheduling, and file handling
- [Unit and end-to-end tests](https://github.com/2listic/dealiiX-platform#testing) for the editor and its integration with Coral Remote Server

## Contributing and releasing

- [Repository conventions](https://github.com/2listic/dealiiX-platform/blob/main/CLAUDE.md#code-conventions) and [pull request template](https://github.com/2listic/dealiiX-platform/blob/main/.github/PULL_REQUEST_TEMPLATE.md)
- [Packaging](https://github.com/2listic/dealiiX-platform#packaging) and [CI and release procedure](https://github.com/2listic/dealiiX-platform#cicd)
- [Changelog](../releases/changelog/) and [changelog format](https://github.com/2listic/dealiiX-platform/blob/main/docs/changelog-template.md)
- [Documentation site development](https://github.com/2listic/dealiiX-platform/blob/main/site/README.md)
