# Use a parameter file in a workflow

## Pass a generated file to CORAL

The Python workflow service supplies the **Parameters** generator. Other registries may expose different configurable nodes. For example, to give a CORAL solver a file called `case.prm`:

1. Add **Parameters**. Open its gear and enter the parameters. To start from an existing PRM, JSON or YAML file, connect a File to **Template**. The gear stores your overrides. The backend reads the template on the execution host.
2. Connect **Parameter file** to **Produced by** on a File. In the File's gear set `path` to `case.prm`, enable `output_file` for the producer and `input_file` for consumers. Choose `rundir` for a per-run file or `workdir` for a persistent one. The filename extension selects the output format. For a fixed persistent path, `overwrite` permits replacing an existing file after successful generation.
3. On the CORAL stage, add a named input File port with ID `settings`. Connect **Read by** on the File to this port.
4. Open the CORAL subnetwork. Add a string, choose **Use connected File… → Input · settings — case.prm**, and wire its output to the solver's filename input. The string contains `{input:settings}`. The Python adapter resolves it to the file's path on the execution host. Changing the File's path on the parent canvas updates the solver input on the next run.

For a CORAL writer, add a named **output** File port, wire it to a File's **Produced by**, and choose the output in the writer's filename string. The backend publishes the result after the stage succeeds. A string containing an unresolved reference shows a warning on the child canvas.

## Pass one value

For a value supplied by the parent workflow, expose the matching input from the child node's gear and connect a compatible literal or configuration output on the parent canvas. This works for individual entries of an explicitly bound parameter resource as well.

For JSON generated during execution, **Read JSON field** extracts a typed value by JSON Pointer. For example, `/result` reads the number in `{"result": 2.5}`. Its **Result** can feed a run-time primitive input. The Python backend resolves forwarded CORAL configuration inputs before execution. To use an upstream run-time result in CORAL, pass the generated file through a File port and read it in the delegated graph.

## Open a workflow with an existing parameter binding

The gear still opens a string with an explicit `parameter_bindings` resource in a saved workflow. The Python CORAL adapter applies connected values to a per-run copy. A bare string ending in `.prm` or `.json` is an ordinary filename. Use **Parameters** to author a new parameter file.
