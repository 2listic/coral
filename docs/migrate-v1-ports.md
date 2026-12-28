# Port pre-release v1 workflows and orchestrator profiles

Use this checklist for files written before the current v1 contract, including
the [configuration port change](https://github.com/2listic/coral/pull/389).
Both revisions use `"version": 1`. Inspect the fields, saved signatures and
endpoint prefixes. Keep the version number. Migration is explicit and the
orchestrators reject obsolete configuration keys.

## Inventory the files first

1. Keep the original and its directory structure. Find concise profile sources,
   compiled profiles, workflow `backend_configuration` objects, paths to
   external profiles, embedded children and linked workflows. Check generators,
   deployment scripts, tests and tutorial assets for copies of the old shape.
2. Update the generator first. Regenerate derived examples on a copy. For a
   hand-edited compiled profile, move each entire ParameterTree leaf, preserving
   its value, default, documentation, editor and pattern. Keep the outer
   `backend` and `configuration` fields. A concise profile instead uses plain
   values and has no wrapper.
3. Convert each scope independently, starting with children. Preserve logical
   node IDs, registry scopes, unrelated ports, dashboard selectors, links and
   extensions. A child runs with its own profile. Never fill gaps by copying a
   parent's paths, credentials or limits. For a portable profile retain the
   machine-specific omissions. Preserve `General.max_parallel_stages` if
   specified, but omit `General.runs_directory`. The destination supplies
   its run records directory and may enforce a smaller concurrency limit.
4. Work with the [shared schema](../backends/python/configuration.schema.json).
   Display labels in the editor can differ from file keys. The following
   mappings apply to the orchestrator only. Query independent backends for
   their own schema.

## Convert the backend settings

| Previous location or behavior | Destination and checks                                                                                                                                                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root `runs_directory`         | `General.runs_directory` on the orchestrator machine. Keep this separate from each local stage directory.                                                                                                                                                                    |
| Root `max_parallel_stages`    | `General.max_parallel_stages`. Omission means 8. Zero removes this limit. Environment limits, dependencies, exclusivity and service limits still apply.                                                                                                                      |
| `Hosts.<id>`                  | Keep the key and ID. **Execution environments** requires `connection` set to `Local` or `SSH` and an absolute `root`. For SSH retain `address` and `ssh` options. Remove empty local addresses and SSH options.                                                              |
| Host path fields              | Move explicit `workdir`, `rundir`, `workflowdir`, `parameter_directory` and `visualizer_root` under `directories`. Defaults under the root are `work`, `runs`, `workflows`, `parameters` and the root itself. Preserve old absolute paths explicitly if the defaults differ. |
| Host `workflow_locations`     | Move named entries to root `workflow_locations`. Set each `target` to an environment ID and preserve label, directory and write access. An omitted directory uses the environment's workflow directory. Resolve duplicate IDs and update their references.                   |
| Host `scheduler`, `slurm`     | Move allocation options to `Hosts.<id>.slurm_profiles.<name>`. Set `slurm_profile` on the programs that used the scheduler. Keep MPI launcher and rank defaults under `mpi`. Remove obsolete `coral_mode`.                                                                   |
| Root `Parameters`             | Move the entire generator map to `Default node settings.Parameters`, keeping the generator IDs, templates, targets and names.                                                                                                                                                |
| Root `json_selection_choices` | Move the array to `Default node settings.Read JSON field.selection_choices`. An individual selection reader may supply `configuration.options`. Recheck every connected selection input's domain.                                                                            |

Keep `Executables` as the key for **Programs**. Preserve `node_id` when a
workflow already depends on the type. Without an explicit ID the name of the
section determines the type. Set `target` to the default execution environment.
For additional installations add entries under `environments`, each with its
own target and binary. Recheck file references after renaming an environment
or program.

Keep explicit instance values when they differ from the intended default.
To inherit a default, omit the corresponding override. For a named variant,
look up the new type in `describe` after defining the preset. Save that
type and its live port signature. Display names can change and several
variants can share the same name.

| How the old program ran          | Required conversion                                                                                                                                                                                                                                                                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A command with arguments         | Set `kind` to `General executable`. A bare command searches PATH on the execution environment. A relative path containing a slash resolves under its root. Absolute paths remain absolute. Keep argument order and named port references.                                                                                                    |
| An interpreter invoking a script | Set `kind` to `General interpreter`. Choose `script_source` from `Instance`, `Fixed`, `Input file` and `Inline`. Use `script_directory` only for paths. Fixed mode requires `script`. Remove any redundant script token from `argv`.                                                                                                         |
| A nested backend                 | Use `V1 compatible backend`. CLI requires `transport: CLI` and an exchange-capable binary. HTTP requires `transport: HTTP` and the complete `endpoint`. Remove old command arguments, program ports, `plugin`, `plugin_id`, `python_plugin` and `python_plugins`. Check the child registry with `describe` before rebuilding the subnetwork. |

For a C++ plugin set the child process environment variable `CORAL_PLUGIN` to
the plugin path. For a Python plugin use `CORAL_PLUGINS` with the installed
plugin names. Verify the child advertises `describe`, `validate`, `submit` and
`status`. Only invoke optional operations the child advertises. Avoid launching
multiple MPI copies of the exchange process. Review any old per-stage MPI
settings with the child backend. Stop and report the missing capability when
a child cannot represent the original workflow.

### Example of a concise profile

An old profile might include the following fields.

```json
{
  "runs_directory": "/tmp/coral/records",
  "max_parallel_stages": 4,
  "Hosts": {
    "local": { "workdir": "/tmp/coral/work", "rundir": "/tmp/coral/runs" }
  },
  "Executables": {
    "Print": {
      "target": "local",
      "node_id": "Print",
      "binary": "/usr/bin/printf",
      "argv": ["hello"]
    }
  },
  "Parameters": { "Deck": {} },
  "json_selection_choices": ["CG", "LU"]
}
```

Save the converted source as `profile.source.json`. Both execution paths
already match the defaults derived from the chosen root.

```json
{
  "General": {
    "runs_directory": "/tmp/coral/records",
    "max_parallel_stages": 4
  },
  "Hosts": { "local": { "connection": "Local", "root": "/tmp/coral" } },
  "Executables": {
    "Print": {
      "kind": "General executable",
      "target": "local",
      "node_id": "Print",
      "binary": "/usr/bin/printf",
      "argv": [{ "source": "Fixed", "argument": "hello" }]
    }
  },
  "Default node settings": {
    "Parameters": { "Deck": {} },
    "Read JSON field": { "selection_choices": ["CG", "LU"] }
  }
}
```

Compile the concise source with either orchestrator. From the repository root,
compare the parsed outputs when both are available.

```sh
python3 backends/python/src/orchestrator compile-profile profile.source.json > python.profile.json
node backends/node/src/main.mjs compile-profile profile.source.json > node.profile.json
python3 -c 'import json; assert json.load(open("python.profile.json")) == json.load(open("node.profile.json"))'
```

Use **Check** on a draft for field diagnostics. Inspect the live `describe`
response for unavailable programs. Use its configuration and registry digests
for validation. Resolve every unknown or ambiguous port against the installed
backend. If the only available graph has numeric port indices, obtain the
matching native registry in its declared argument order. Sorting the JSON
keys of a named signature can silently swap arguments.

## Convert the nodes

| Old representation                  | Current representation                                                                                                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `configuration_exposures.exposures` | Keep the inline `configuration`. Move the exposed fields into `instance_ports`.                                                                                               |
| `parameter_bindings.exposures`      | Keep the resource name in `value`. Set `parameter_resource: true` on the registered node, even for an empty exposure list, unless the registry already declares the resource. |
| `input: true` or `output: true`     | Append one entry to `instance_ports.inputs` or `instance_ports.outputs` respectively. If both are true, add both entries.                                                     |
| `path`                              | Copy the entire array into `configuration_path`. Keep the type and any selection choices. Use the leaf label for `name`.                                                      |
| Primitive scalar value              | Use its declared input `value` and output `result`. Do not add a configuration port for that value.                                                                           |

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
const { validator } = require('./schemas/validator.cjs')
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
