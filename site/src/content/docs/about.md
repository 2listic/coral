---
title: About Coral
description: Coral turns C++ and Python code, executables, and multi-stage pipelines into visual workflows that teams can build, run, and share.
---

**Coral is a visual workspace for the software your team already uses.** Connect functions, scripts, and executables into a graph. Give your collaborators a dashboard to choose inputs, run the workflow, and inspect its results.

## From code to a reusable workflow

| What you bring | What Coral adds |
| --- | --- |
| C++ functions or Python operations | Typed nodes that authors can connect in the editor |
| Existing command-line programs | Stages with declared arguments, inputs, and outputs |
| A sequence of processing steps | A workflow that shows how values and files move between stages |
| A workflow people need to run repeatedly | A dashboard with the selected inputs, run controls, and results |

The editor gets its available nodes and run actions from the connected service. The [Coral execution backend](../manual/backend/profiles/) coordinates local commands, language runtimes, and remote jobs. Teams can also [integrate another execution service](../manual/extend/backend-contract/) through the workflow contract.

## Explore two applications

- **Post-process measurements.** The [thermal inspection example](../manual/backend/thermal-dashboard/) takes a CSV scan through four Python stages and exposes a chart, a heat map, and detection controls in a dashboard.
- **Run a scientific simulation.** The [ImmersX and deal.II example](../platform/guides/tutorial-stack/) connects finite-element simulation, Slurm execution, and result inspection in Coral Visualizer.

## Built by Dualistic

Coral is a product from [Dualistic](https://www.dualistic.it/). The [dealii-X project](https://www.dealii-x.eu/) supported the development of Coral for scientific computing. That work is represented in the [ImmersX tutorial](../platform/guides/tutorial-stack/) and the [project acknowledgments](../#acknowledgments).

Explore the [Coral components](../components/) and the [user manual](../manual/) to choose the right setup. The platform is distributed under the [MIT license](https://github.com/2listic/coral/blob/main/LICENSE). For contributions or bug reports, use the [Coral repository](https://github.com/2listic/coral) or the repository of the component you use.
