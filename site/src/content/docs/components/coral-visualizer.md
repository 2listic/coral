---
title: Coral Visualizer
description: Open VTK meshes and simulation fields in the ParaView-based viewer.
---

[Open a local dataset](../../manual/components/visualizer/) before [configuring a remote viewer](../../manual/backend/scientific-computing/#4-open-the-field-on-the-visualization-server). Keep the dataset index and its referenced files together.

## Setup and operations

- [Conda installation](https://github.com/2listic/coral-visualizer#installation), [Docker](https://github.com/2listic/coral-visualizer#usage-with-docker), and [Apptainer or Singularity](https://github.com/2listic/coral-visualizer#usage-with-apptainersingularity)
- [Dependency matrix](https://github.com/2listic/coral-visualizer#dependency-matrix), [troubleshooting](https://github.com/2listic/coral-visualizer#troubleshooting), and [VTU and ParaView tools](https://github.com/2listic/coral-visualizer#tools)

## Architecture and development

- [UI structure](https://github.com/2listic/coral-visualizer/blob/main/docs/ui_structure.md) and [backend refactoring notes](https://github.com/2listic/coral-visualizer/blob/main/docs/backend_refactor.md)
- [Logic flows](https://github.com/2listic/coral-visualizer/blob/main/docs/logic_flows/logic_flows.md) for [startup and loading](https://github.com/2listic/coral-visualizer/blob/main/docs/logic_flows/startup_load.md), [rendering](https://github.com/2listic/coral-visualizer/blob/main/docs/logic_flows/rendering.md), [color](https://github.com/2listic/coral-visualizer/blob/main/docs/logic_flows/color.md), [filters](https://github.com/2listic/coral-visualizer/blob/main/docs/logic_flows/filters.md), [picking](https://github.com/2listic/coral-visualizer/blob/main/docs/logic_flows/picking.md), and [editing sessions](https://github.com/2listic/coral-visualizer/blob/main/docs/logic_flows/edit_session.md)
- [Tests](https://github.com/2listic/coral-visualizer#tests), [CI](https://github.com/2listic/coral-visualizer#cicd), and [repository conventions](https://github.com/2listic/coral-visualizer/blob/main/CLAUDE.md)
