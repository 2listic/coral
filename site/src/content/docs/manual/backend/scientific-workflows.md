---
title: Compose scientific workflows
description: Delegate runtime graphs, connect standalone solvers and verify multi-stage scientific examples.
---

## Choose an example from small to integrated

| Exercise | What it demonstrates | What to verify |
| --- | --- | --- |
| [Thermal inspection](/manual/backend/thermal-dashboard/) | Local file input, parallelisable analysis stages, CSV and image previews | Profile equality when only detection settings change, and the expected retained areas. |
| [Run coral-cpp locally](/platform/guides/run-coral-local/) | Launching the C++ runtime with the deal.II plugin | Registry discovery and output from a small graph under the selected plugin. |
| [Run a standalone executable](/platform/guides/run-executable-local/) | Two file ports and a local copy with `/bin/cp` | Compare the input and output text. |
| [From a laptop to a cluster](/manual/backend/scientific-computing/) | Two solver installations, MPI and Slurm, shared GPU viewer | Compare a coarse solution and inspect a remote PVTU dataset. |
| [ImmersX tutorial stack](/platform/guides/tutorial-stack/) | Poisson, parameter edits, Slurm and Visualizer | The refinement used by the solver and the resulting dataset. |
| [Mesh, field and ParaView scene](/platform/guides/python-mesh-scene/) | A mesh output feeding field generation and scene creation | Mesh and array consistency and a scene that opens with its dataset in a new directory. |
| [Poisson on an edited mesh](/platform/guides/poisson-lab/) | Pass a deal.II mesh to ImmersX and edit boundary IDs and point fields in Visualizer | Compare the 2D and 3D solutions at the same x coordinate. |
| [Run a Lethe cavity with Docker](/platform/guides/lethe-cavity/) | Set viscosity and refinement in a generated PRM using dashboard controls | Compare the 64 and 256 cell meshes. |
| [Load a 4C solid from YAML with Docker](/platform/guides/fourc-solid/) | Change a surface pressure while preserving the original VTU mesh and material data | Compare the final displacement at two pressures. |
| [Reduced circulation example](/platform/guides/circulation-example/) | Transfer from MOX input to MetricFlowX, then a scalar pressure handoff | Correct units, prepared input files and a short validation of the transfer. |

## Delegate a runtime graph

Install the runtime and plugin on the execution host. Register their combination as a target. Open its child canvas to import or author the runtime graph. For each value or File used by another stage, provide an explicit binding to the parent. For two runtimes, connect stages through types the orchestrator exposes or use declared file outputs. Check that the receiving program reads the expected format and units.

## Validate scientific output in stages

Run the smallest supported input on each target before composing the full workflow. Inspect each intermediate, check which program produced it and record reference values or a numerical tolerance where appropriate. Vary one input at a time. For a large run, keep the exact image tags or digests and solver builds alongside the saved workflow.

The manual examples test workflow and data-handling behavior. Use the scientific package's verification and validation material to assess the validity of a physical model or a numerical result for your application.
