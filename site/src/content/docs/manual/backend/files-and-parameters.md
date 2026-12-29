---
title: Connect files and generate parameters
description: Declare producer and consumer ports, choose paths and stage per-run parameter files.
---

## Model each file deliberately

Place a File node that matches where the data lives. Set a relative path, choose a target and mark the roles the file serves. Connect the producer's output to **Produced by** and **Read by** to each consumer's file input. A generated intermediate normally needs both roles. An input read from an existing file has no producer. Each File has at most one producer.

| Location      | When to use it                                                                                                             |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `rundir`      | Generated files isolated to one submission. The producing stage owns the file and consumers use that copy.                 |
| `workdir`     | Existing inputs and permanent published outputs. For outputs, the program writes a run copy before successful publication. |
| `workflowdir` | Data relative to the environment’s `directories.workflowdir`. A separate picker collection can point elsewhere.            |
| `auto`        | The backend selects a default from the stage and resource kind. Check the resolved path if the choice matters.             |

Choose a unique filename for permanent outputs or explicitly select the overwrite policy where replacing an existing file is desired. Mark an input optional only when the program can run without it. Use a **Transfer** stage when the producer and consumer need different hosts or paths. Preview connected resources and check permissions on the actual owner.

## Match argument syntax to the port declaration

| Reference                               | Where it applies                                                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `{inputs.mesh}` or `{outputs.solution}` | Named ports declared by an executable's profile.                                                                         |
| `{input:settings}` or `{output:report}` | A file alias or path reference resolved for the placed stage. The editor can offer valid tokens for a delegated runtime. |
| `{config.solver.mode}`                  | A value in the instance configuration tree.                                                                              |

Choose **Use connected File…** on an eligible string inside a delegated graph. Record the generated argument in the workflow. That binding follows the chosen file even if the File node's path changes. For an executable that offers ordered file inputs, review each named slot after adding or moving a path.

## Generate a parameter file for each run

In **Backend Settings → Default node settings → Parameters**, add a
generator named `Parameters` if the profile has none. Give additional
generators distinct names. Set a target to write the file on a specific
environment. Set **Template** or **JSON Schema** to an absolute path on that
machine to fix the file for every instance. Each empty or omitted path
leaves its own File input available. Use `filename` to select a JSON, PRM
or YAML output file. A JSON Schema requires JSON or YAML output.

1. Place **Parameters**. Set defaults or connect an existing PRM, JSON or YAML template and edit overrides in the gear.
2. Connect its output to a File with a suitable extension. Enable the producer and consumer roles. Use `rundir` for a per-run copy. Connect the File to the receiving program or delegated graph.
3. In the program's argument array or the graph's connected string, refer to that specific port. If the **JSON Schema** input is available, connect a schema file and check the diagnostic for an invalid value.
4. Read the resulting parameter file from the run directory to confirm what the program received. For a node with a parameter resource, use the gear to inspect its effective values.

Use [Parameter files in runs](/platform/guides/parameter-files/) for worked examples and the [file reference rules](/platform/reference/python-orchestrator/#file-references) for all supported token forms.
