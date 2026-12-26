# Migrate pre-release v1 configuration ports

Temporary migration note for [#389](https://github.com/2listic/coral/pull/389).
Both revisions use `"version": 1`. Identify old documents by the fields and
endpoint prefixes below. Coral rejects them on import. Conversion is explicit.

## Work on a copy

Export remote projects with the old client before upgrading. Keep the original
JSON and any linked workflows together. Convert each linked file and each
embedded workflow, starting with the children. Keep node IDs, registry scopes,
unrelated ports, edges, parameters and extensions intact. Publish the converted
copy under a new name until you have verified it.

## Convert the nodes

| Old representation                  | Current representation                                                                                                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `configuration_exposures.exposures` | Keep the inline `configuration`. Move the exposed fields into `instance_ports`.                                                                                               |
| `parameter_bindings.exposures`      | Keep the resource name in `value`. Set `parameter_resource: true` on the registered node, even for an empty exposure list, unless the registry already declares the resource. |
| `input: true` or `output: true`     | Append one entry to `instance_ports.inputs` or `instance_ports.outputs` respectively. If both are true, add both entries.                                                     |
| `path`                              | Copy the entire array into `configuration_path`. Keep the type and any selection choices. Use the leaf label for `name`.                                                      |
| Primitive scalar value              | Use its declared input `value` and output `result`. Do not add a configuration port for that value.                                                                             |

Assign a unique `port_id` per node and direction. Include declared ports and
existing instance ports in the uniqueness check. For example, use
`initial_refinement`, then `initial_refinement_2` on collision. Leave dynamic
family members without a configuration path unchanged. Record the mapping
from node, direction and full path to ID before removing the two old fields.

For example, replace this resource node fragment

```json
{
  "value": "refinement.prm",
  "parameter_bindings": {
    "exposures": [
      {
        "path": ["Mesh", "Initial refinement"],
        "type": "string",
        "input": false,
        "output": true
      }
    ]
  }
}
```

with this fragment

```json
{
  "value": "refinement.prm",
  "parameter_resource": true,
  "instance_ports": {
    "outputs": [
      {
        "port_id": "initial_refinement",
        "name": "Initial refinement",
        "type": "string",
        "configuration_path": ["Mesh", "Initial refinement"]
      }
    ]
  }
}
```

## Reconnect the edges and bindings

1. Strip `parameter-output-` from a source or `parameter-input-` from a target.
   URL-decode the remaining text once and parse the JSON array. For example,
   `parameter-output-%5B%22Mesh%22%2C%22Initial%20refinement%22%5D`
   identifies the path in the example above.
2. Look up the ID using the endpoint's node, direction and decoded path.
   Stop on a missing or ambiguous match. Never drop the edge.
3. In a saved workflow, replace `source.port` or `target.port` with that ID.
   Update child endpoints in group and delegated-stage bindings as well.
   Preserve the public group or stage port names referenced by the parent.
   In a native network, replace `source_handle` or `target_handle`. Leave
   ordinary numeric port indices unchanged.
4. If the backend also renamed a field, update its configuration and all
   matching `configuration_path` entries. Keep the port ID. Dashboard widgets
   use `node_path` and `configuration_path` directly, so update their
   selectors separately. An ID cannot infer a new path from an old one.

## Verify the result

Check the [converted Poisson example](../examples/graphs/immersx-poisson-2d-chained-parameter-files.json)
and the [configuration port contract](../schemas/workflow-contract-v1.md#configuration-ports).
From a checkout with `npm ci` completed, check the copy against the appropriate
schema without starting a backend.

```sh
node - ./converted.json <<'NODE'
const { readFileSync } = require('node:fs')
const { validator } = require('./test_files/conformance/schemas.cjs')
const doc = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const validate = validator('registries' in doc ? 'workflow-v1' : 'network')
if (!validate(doc)) {
  console.error(validate.errors)
  process.exitCode = 1
}
NODE
```

Open the copy with the intended backend and profile. Compare edge counts,
group bindings and dashboard fields with the original. Validate the graph,
save it under a new name and reopen it. Replace the original only after
confirming that all connections still resolve.
