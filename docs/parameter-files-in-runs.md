# Use a parameter file in a workflow

## Pass a generated file to CORAL

Both orchestrators include **Parameters** in a fresh profile. In a custom
profile, add a generator under **Default node settings → Parameters** and
select the execution environment. The following steps assume a delegated
solver that supports connected files. For an ordinary executable, declare
a File input named `settings` and pass `{inputs.settings}` in `argv` instead
of entering a child canvas.

A generator can fix **Template** and **JSON Schema** independently. Set
the corresponding absolute path on its execution environment to use that
file for every instance. Leave the path empty to expose the input on the
node. A schema applies to JSON or YAML output.

To give a solver a file called `case.prm`, follow these steps.

1. Add **Parameters**. Open its gear and enter the parameters. If **Template** is available, you can connect an existing PRM, JSON or YAML file. The gear stores your overrides. The backend reads the template on the execution host.
2. Connect **Parameter file** to **Produced by** on a File. In the File's gear set `path` to `case.prm`, enable `output_file` for the producer and `input_file` for consumers. Choose `rundir` for a per-run file or `workdir` for a persistent one. The filename extension selects the output format. For a fixed persistent path, `overwrite` permits replacing an existing file after successful generation.
3. On the CORAL stage, add a named input File port with ID `settings`. Connect **Read by** on the File to this port.
4. Open the CORAL subnetwork. Add a string, choose **Use connected File… → Input · settings — case.prm**, and wire its output to the solver's filename input. The string contains `{input:settings}`. The Python adapter resolves it to the file's path on the execution host. Changing the File's path on the parent canvas updates the solver input on the next run.

For a CORAL writer, add a named **output** File port, wire it to a File's **Produced by**, and choose the output in the writer's filename string. The backend publishes the result after the stage succeeds. A string containing an unresolved reference shows a warning on the child canvas.

## Pass one value

For a value supplied by the parent workflow, expose the matching input from the child node's gear and connect a compatible literal or configuration output on the parent canvas. This works for individual entries of an explicitly bound parameter resource as well.

For JSON generated during execution, **Read JSON field** extracts a typed value by JSON Pointer. Set the initial pointer and selection choices under **Default node settings → Read JSON field**. For example, `/result` reads the number in `{"result": 2.5}`. Its **Result** can feed a run-time primitive input. The Python backend resolves forwarded CORAL configuration inputs before execution. To use an upstream run-time result in CORAL, pass the generated file through a File port and read it in the delegated graph.

## Open a workflow with an existing parameter binding

When the child accepts parameter resources and instance ports, the gear opens a string marked `parameter_resource: true` in a saved workflow. The Python CORAL adapter applies connected values to a per-run copy. A bare string ending in `.prm` or `.json` is an ordinary filename. Use **Parameters** to author a new parameter file.

## Expose a field as a named port

A configuration port has a stable ID and a separate path to its field. For example, exposing **Initial refinement** on a parameter file creates this input.

```json
{
  "instance_ports": {
    "inputs": [
      {
        "port_id": "initial_refinement",
        "name": "Initial refinement",
        "type": "string",
        "configuration_path": [
          "ImmersX Coral Poisson",
          "Domain",
          "Initial refinement"
        ]
      }
    ]
  }
}
```

Connect an edge to `initial_refinement`. If another input already uses that ID, the new port gets a suffix such as `_2`. When moving or renaming the field, update its path and retain the saved ID. Dashboard field references use paths, so update those references when the field moves. Expose a result in `instance_ports.outputs` using the same structure. A primitive already has a `value` input and a `result` output. During a run, `result` follows a connected input while the saved local value stays unchanged.

The [single-file](../examples/graphs/immersx-poisson-2d-parameter-file.json) and [chained](../examples/graphs/immersx-poisson-2d-chained-parameter-files.json) examples show both directions.
