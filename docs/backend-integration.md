# Integrating a backend with the desktop

Start with `describe` to populate the editor. Add `validate`, `submit` and `status` for a backend that runs workflows. The backend owns placement, scheduling, MPI, storage and execution policy. The desktop builds its UI from the registry and advertised operations.

## Implement the integration in four steps

| Step                        | What the backend must provide                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Exchange messages**    | For the desktop's subprocess transport, read one JSON request from stdin and write one final reply to stdout. Use numeric `version: 1` and echo `operation`. Return either `result` or a structured `error` with `code` and `message`. Send process logs to stderr. Start the command as `backend exchange` and send `{"version":1,"operation":"describe"}`.                                                                                                                                                                                                                                                      |
| **2. Publish the registry** | Return `__backend` with the service identity, supported `operations` and `registry_digest`. Publish `configuration_digest` as an empty string when the service omits `configure`. A configurable service publishes its editable tree and revision. Advertise `configuration_file: true` only if you accept `--configuration CONFIG_FILE`. Give each node type a stable ID within its scope and declare its ports, directions, types and connection limits. A `configuration` template enables the node editor. A delegated node exposes its child registry in `value.registry` so the desktop can open its graph. |
| **3. Validate and submit**  | Accept the canonical workflow with the revisions from discovery. Resolve named endpoints against the live scoped registry and check features, types, directions, connection limits and cycles at every depth, including delegated graphs. `validate` starts no execution. `submit` retains the accepted snapshot and returns a run ID. A repeated `request_key` for the same request returns the same run ID. Reusing the key for different inputs yields a conflict.                                                                                                                                             |
| **4. Report execution**     | Let a new exchange process read `status` with the run ID. Number snapshots with a monotonic run-scoped revision. Report each node’s phase, outcome and snapshot path. Attach diagnostics to the affected node when possible. Keep terminal outcomes stable so the desktop can reopen a known run.                                                                                                                                                                                                                                                                                                                 |

## Publish a selection input

These two entries belong to the same registry. Dropping the solver’s Method input on the canvas creates a literal with `choices: ["CG", "GMRES"]`. The user edits the instance’s `value` from the dropdown.

```json
{
  "solve": {
    "type": "solve",
    "inputs": {
      "method": {
        "name": "Method",
        "type": "selection",
        "choices": ["CG", "GMRES"]
      }
    },
    "outputs": {}
  },
  "choose": {
    "type": "choose",
    "selection_source": true,
    "value": "CG",
    "inputs": {},
    "outputs": {
      "result": { "name": "Choice", "type": "selection", "choices": ["CG"] }
    }
  }
}
```

Check the output domain against the input domain in both `validate` and `submit`. An instance offering just `["CG"]` is compatible. One offering `["CG", "LU"]` fails even if the user selected `CG`.

In the editor, drag a selection input onto the canvas to create a selector
with the same choices. To start from the palette, add **Selection**, open
its gear, edit the choices and selected value, and save. The dropdown on
the canvas then changes the selected value within that list.

For a node with an open configuration section, add a parameter in its gear,
choose **Selection input…** beside the parameter, enter the accepted choices
and default value, then apply and save. The workflow records the domain in
`configuration_exposures` on that input. Values such as `"4"` and `"5"`
remain strings. Every choice offered by a connected selector must be
accepted by each consumer.

## Expose node configuration

Publish a `configuration` template whenever a node has editable fields. The
same gear opens that JSON parameter tree on every node type. Declare both the owner (`target_type`) and opaque ID (`resource_id`) in
`parameter_resource`. Offer `read_parameters` and `write_parameters` when the values are
stored in a backend-owned file. Keep file parsing and serialization in the
backend.

Set `configuration_exposable` to offer configuration fields as ports. The backend interprets instance values and owns any files they produce.

For partial discovery, include each omitted type and its diagnostic in
`__backend.unavailable_targets`. The desktop keeps the available palette
entries and displays each diagnostic.

Advertise `resolve_files` to preview connected resources on an incomplete
graph. The desktop follows group connections and sends the stage type, stable
port IDs, instance declarations and each peer's opaque configuration. For nodes with
`configuration_preview: true`, return optional `inherited_configuration` fields
and a human-readable `message` for the gear. For a
delegated stage, return ready-to-insert `{token, label}` choices and the
complete list of valid tokens. The optional registry `file_references`
delimiters let the editor flag unknown references. Clients store the chosen
token verbatim. See the [request and response contract](../schemas/workflow-contract-v1.md).

## Advertise the operations you support

| Desktop feature                | What to expose                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Results and logs**           | `outputs` and `artifact` let the desktop list and open results by run and producer. Return `artifact_revision` in the listing and keep it stable across chunk reads. Provide `viewer_url` for direct access to a complete dataset on a viewer host. Return paginated `logs` with `next_cursor`. Associate each canonical log or output listing with the producer’s `node_path`.                                                                                |
| **Bash export**                | Advertise `export_run_bash` only when the client may read recorded commands. Accept a successful run's `run_id` and return the same ID and a nonempty `script`. Report a diagnostic for an unavailable recording. Export must leave run state unchanged and submit no jobs.                                                                                                                                                                                    |
| **Run controls**               | Advertise `cancel`, `pause`, `resume` and `replay` individually. Report the resulting state through `status`. Replay creates a new run from the recorded inputs and binding rules.                                                                                                                                                                                                                                                                             |
| **Editing and shared storage** | Advertise `configure` to enable the root settings editor. Apply saves against the expected configuration revision and return the updated registry. Advertise workflow collection and parameter resource operations independently. Use opaque resource IDs and enforce the expected revision on writes. Publish workflow writes atomically and return the committed revision for subsequent saves. The backend chooses the storage and transfer implementation. |
| **Partial execution**          | If supported, return `partial_execution_available` with the unavailable node paths and a consent token. The desktop offers Proceed or Abort. Start partial work only after receiving that token for the same submission.                                                                                                                                                                                                                                       |

## Verify in the desktop

- Load the registry and check that the palette, configuration editor and ports reflect its declarations.
- Save, reopen, validate and submit the same graph. Retry the submission with the same key and reconnect with the returned run ID.
- Exercise every advertised optional operation, including stale revisions and unavailable results where applicable.

[Contract and behavior](../schemas/workflow-contract-v1.md) · [Wire schemas and examples](../schemas/README.md)
