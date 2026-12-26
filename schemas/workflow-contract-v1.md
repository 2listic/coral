# Workflow contract v1

The contract defines the documents and messages exchanged by a workflow editor
and a backend. The backend owns execution, including target selection,
placement, scheduling, MPI, caching, recovery and file storage. The backend may
declare execution controls such as exclusivity, run policy and MPI ranks as
optional parameters in a stage's configuration schema. The editor handles
those controls like any other declared parameter.

Saved workflows, execution requests, replies and registry progress messages carry the JSON number `1` in `version`. Backend and plugin versions in identity records are implementation-defined strings.

The frontend and MCP are editors and protocol clients. For execution, they
send requests to the selected backend and report its replies. Only that
backend resolves programs or functions, chooses hosts, and runs commands.
An unsupported operation or failed exchange never authorizes a client-side
fallback. The same workflow can resolve differently with another backend
configuration or environment.

## Terms (non-normative)

| Term | Where to find the rule |
| --- | --- |
| Registry scope | The namespace in which a node type ID and its port definitions are resolved. A delegated stage supplies a child registry; a transparent group does not. See [Type IDs and ports](#type-ids-and-ports) and [Validate and submit](#validate-and-submit). |
| Transparent group | A saved group that exposes child endpoints and keeps the surrounding registry scope. It can contain a graph or [link to another document](#linked-subnetworks). |
| Root profile | The active backend configuration for the whole workflow. It owns the run store and run-wide limits even when a child supplies a linked profile. See [Backend configuration association](#backend-configuration-association) and [Linked subnetworks](#linked-subnetworks). |
| Linked profile | A backend configuration supplied by a linked group for the nodes inside that group. The closest enclosing linked profile takes precedence. See [Linked subnetworks](#linked-subnetworks). |
| Portable profile | An embedded configuration that takes machine-specific resources from the destination installation. See [Backend configuration association](#backend-configuration-association). |
| Digest | An opaque identity of discovered configuration or registry content, used to detect a change since discovery. See [Operations and configuration](#operations-and-configuration). |
| Revision | A value scoped to the thing being observed or edited, such as a run snapshot or a linked file. A run's numeric revision orders its snapshots; a file's opaque revision guards a write. Neither substitutes for a configuration digest. See [Observe and control](#observe-and-control) and [Linked subnetworks](#linked-subnetworks). |
| `node_path` | An array of logical node IDs from the root to a node. Use it to match a canonical snapshot or diagnostic to the canvas. See [Observe and control](#observe-and-control). |
| `qualified_id` | A backend-local identifier for a stage. Unlike `node_path`, it is opaque to the client and is not a portable identifier. See [Results and editing](#results-and-editing). |

## Discovery

### Operations and configuration

`describe` returns the registry, whose `__backend` header identifies the service, its operations, registry scopes and current digests. A successful `configure` checks the supplied `configuration_digest`, saves the new tree and returns updated discovery data. The backend owns persistence. Without `configure`, the root settings control is unavailable. Node configuration is declared separately and saved with each workflow instance.

A service that advertises both `configure` in `__backend.operations` and
`configure_validation` in `__backend.features` accepts a check of the same
draft with `validate_only: true`. Clients must omit this flag on save and
must never send a check to a backend without this capability. A check uses
the same revision and validation rules as a save. It must leave the profile,
filesystem and active registry unchanged. A stale digest is still a request
error. A valid draft returns `{"valid":true,"problems":[]}` in `result`.
An invalid draft returns `valid: false` and one or more problems. Each has
a readable `message` and a `path` of configuration keys such as
`["Hosts","local","rundir"]`. Omit the terminal leaf property `value`.
Use an empty path for a problem concerning the whole draft. The client
keeps the draft open and shows the problems at their paths. A check never
replaces discovery or exempts a later save from validation.

**Check and Save (non-normative):**

```text
describe -> current configuration and digest
  |
  +-- Check, if advertised
  |     configure(draft, digest, validate_only: true)
  |       -> valid/problems; profile and registry unchanged
  |
  +-- Save to backend settings
  |     configure(draft, digest), without validate_only
  |       -> write settings; return updated discovery
  |
  +-- Save to workflow, when available
        -> activate the embedded profile and save the workflow

A stale configuration digest calls for a fresh read before retrying.
A successful Check does not bypass validation on Save.
```

[Example discovery reply](examples/describe-reply.json): see the
configuration digest and operation list in its backend header.

To try the [Check request](examples/configure-check.json) on a service
that advertises validation, call `describe` first. Replace the illustrative
`configuration_digest` with `result.__backend.configuration_digest` from
that reply. Start with the same reply's complete `result.__backend.configuration`
and edit a field supported by that backend. Keep `validate_only: true`.
Sending the example digest unchanged can return `stale_configuration`.
Compare a [successful check](examples/configure-check-reply.json)
with the [field error](examples/configure-check-problem.json) for a negative
refinement count. Neither reply replaces the registry. See the
[backend integration guide](../docs/backend-integration.md) for deployment.

A registry header or node definition with `configuration` may also publish
`configuration_schema`, a JSON Schema Draft 2020-12 document. It applies to
that complete [parameter tree](parameters.schema.json), including nested
sections and leaf objects. Leaf values remain strings on the wire. The
published configuration must satisfy both schemas. The frontend must validate
the complete configuration against both schemas before accepting an imported
or edited configuration. For workflow instances that store overrides, validate
the effective tree after applying the overrides to the template. With no
`configuration_schema`, the general parameter-tree schema is the only
frontend schema constraint. The backend validates the received parameter tree
against its published configuration schema before applying semantic checks.
Report all schema failures together in the existing `invalid_configuration`
message, with the path of each affected entry and the failing rule's
description when available. Run semantic checks only on a schema-valid tree.
These checks cover constraints such as uniqueness across sections and
references between sibling entries that the published rules cannot express.

For sections with user-defined names, editors apply the section's
`propertyNames` rule when adding, duplicating or renaming an entry. Its
`description` explains valid names. If a section allows the reserved metadata
key `__extra`, its name rule must accept that key too. Editors continue
to reserve it for metadata.

A string-valued leaf's `value` schema can use the optional editor extension
`x-coral-keys-of`. Its array of path segments addresses a section from the
root of the effective ParameterTree. The editor offers that section's
current property names, excluding `__extra`, as the available values. It
updates the choices from the active draft and checks the chosen key when
validating the configuration. A missing or empty section supplies no choices.
For server-side checks, the backend validates the reference against the
same document.

Editors show a configuration schema's annotations as help for the entry they describe: the entry's `title` names it, its `description` says what it is for, and its `value` schema's `description` and first string in `examples` give the form of the value and an example. A leaf's own `documentation` takes precedence over the entry's `description`. Annotations of the general parameter-tree schema describe the tree format, not the entry, and are not shown as help.

An optional fixed-name property can use `x-coral-group`, a string label for
its group in the settings editor. Editors list absent properties allowed by
the current draft in place, with their descriptions. Groups and fields follow
their first occurrence in schema property order, with ungrouped fields last.
Selecting a field inserts the usual schema-seeded draft entry. Entries with
user-defined names still use the add menu. This annotation does not affect
validation or the configuration format.

When a discovery reply is structurally valid but its root configuration
fails its published schema, the client must reject the reply and report a
diagnostic identifying the invalid configuration. When a node template
fails its published schema, the client must omit that node from the available
definitions, report a diagnostic for its type in that scope, and keep the
other valid definitions available. A delegated registry with an invalid
root configuration makes its enclosing node unavailable. A backend that
detects an invalid node template during discovery may omit it and report
the reason in `unavailable_targets`.

A client calls only operations it implements and the service advertises. Discovery itself is always available. Unknown optional operations are safe to ignore.

When streaming discovery, the backend reports cumulative `completed` and `total` in the same units. A single discovery step may publish several nodes. The count cannot decrease or exceed `total`. The final reply is authoritative.

### Discover nodes to add to a backend

`describe` answers “What can I use now?” Two optional operations answer “What could I add?” and “How would I enable it?” A backend can offer a C++ function, a remote service, a workflow or a command. Only the backend knows how to find and configure these candidates. A client must never interpret a candidate ID as a program or probe the client's own machine.

1. Read `__backend.operations` and `configuration_digest` from `describe`. A backend offering candidate discovery advertises `discover_nodes`, `inspect_discovered_nodes` and `configure` together. Existing services can omit both new operations.
2. Call `discover_nodes` with that digest. Optional `scope` selects a backend-defined context such as a host or a plugin collection. Optional `query` narrows the search. The backend chooses a default context and returns its `scope`, available `scopes` and `candidates`. Each has an opaque `id`, a `label` and optional `description`. An empty list is valid. When `truncated` is true, narrow the query.
3. Pass the returned `scope`, the original digest and one or more distinct `candidate_ids` to `inspect_discovered_nodes`. The backend rechecks availability and returns readable `instructions` and **one complete proposed configuration tree** for the selection. Preserve unrelated settings. Fail the whole request if a candidate is missing or ambiguous. Neither operation saves settings, executes a workflow or changes the active registry.
4. Review the diff against the original configuration and check the draft against the published schema. Use `validate_only` when the active profile advertises `configure_validation`. After explicit approval, apply the draft to its intended destination.
   - For backend settings, send `configure` with the original configuration digest and the reviewed tree.
   - For a profile stored in the workflow, verify that the workflow and configuration revisions are still current. Send `describe` with the reviewed profile in the envelope’s `backend_profile` field. On success, use that profile for subsequent exchanges and save it with the workflow. This leaves the backend’s own settings unchanged.

   In both cases, use the returned registry to decide which types can be placed on the canvas. Candidate IDs never become workflow node IDs by implication.

Each backend decides which candidates to expose. The Python orchestrator searches the selected host's PATH without filtering for safety. It can offer shells, interpreters and SSH clients. Review the selected binaries, arguments and execution account before applying a draft.

For example, a backend can offer the C++ function `geometry::area` from a library. The following requests and result fragments use `D` as shorthand for the actual configuration digest.

```json
{
  "version": 1,
  "operation": "discover_nodes",
  "configuration_digest": "D",
  "query": "area"
}
```

```json
{
  "scope": "geometry",
  "scopes": ["geometry"],
  "candidates": [
    {
      "id": "f17",
      "label": "Area",
      "description": "Compute the area of a mesh"
    }
  ]
}
```

```json
{
  "version": 1,
  "operation": "inspect_discovered_nodes",
  "configuration_digest": "D",
  "scope": "geometry",
  "candidate_ids": ["f17"]
}
```

```json
{
  "instructions": "Enable the area function in the geometry library.",
  "configuration": {
    "Functions": {
      "Area": {
        "value": "geometry::area",
        "default_value": "",
        "documentation": "Function to expose",
        "pattern": "[Anything]",
        "pattern_description": "[Anything]"
      }
    }
  }
}
```

The Python orchestrator can instead resolve a command in the selected host's environment and propose a host and executable definition. The client follows exactly the same steps. A candidate is scoped to the backend and configuration that offered it. A changed configuration returns `stale_configuration`. A missing candidate returns `stale_candidate`. Rediscover before retrying. An unchanged profile does not guarantee an unchanged execution environment.

See the [discovery request](examples/discover-nodes.json) for a query at root scope.

### Import workflow source

A backend may advertise `import_workflow_source` in `operations` and identify
its supported languages with feature IDs such as `source_language:mock`.
Send the original `source` text and the active `configuration_digest`.
The optional `language` selects a backend-defined language. Omit it to use
the backend default. Optional `arguments` are ordered strings and `options`
maps backend-specific option names to strings.

The backend translates the source into a saved v1 workflow in `document`
and returns the original configuration digest. It may include a registry
digest, input and output filenames, notes, and proposed configuration
additions in `edits`. Each addition has action `add`, a path of section
and entry names, and the proposed parameter subtree in `entry`.
Review those additions before applying them. Import never executes the supplied code,
saves settings or submits the workflow. The client must forward the text
unchanged and propagate diagnostics, including `unsupported_language`.

The [Bash import request](examples/import-source.json) asks for a proposed workflow.

### Launching the backend

The first subprocess discovery uses `backend exchange` with no configuration option. When that reply's `__backend` declares `configuration_file`, a client with a selected file discovers and uses that installation through `backend --configuration CONFIG_FILE exchange`. Otherwise it uses `backend exchange` for all operations. Discovery with the file keeps the same `__backend.id` and still declares `configuration_file`; a client refuses a reply that does not.

### Unavailable targets

When some configured targets cannot be discovered, the service may return
the available nodes and an `__backend.unavailable_targets` object mapping
each omitted type ID to a diagnostic. Clients can display these diagnostics
alongside the available palette.

### Type IDs and ports

Each registry key identifies one node type within its scope. IDs are
case-sensitive. An overload has its own ID. Discovery rejects a repeated
`type` inside a definition. A registered or delegated workflow instance
stores that ID as `type`. A transparent group binds endpoints in its
parent scope. Use `extensions` for namespaced metadata. Unknown top-level
definition fields are invalid.

The keys of `inputs` and `outputs` identify ports within one direction.
Their `name` fields are display labels. Use each port's `type` and optional
`bases` for [type matching](#type-matching). The `selection` type also
requires domain checks. An output that forwards an input identifies it
by `passthrough_input`. Native argument indices stay inside the adapter.

Constructors, literals and function results use ordinary output ports.
Coral C++ and Coral Python default to `result`. Other IDs, including
`self`, work only when explicitly declared. A client never derives a
value's type, storage cost or lifetime from a port ID. For example, an
edge from a mesh constructor carries the mesh's declared type. The
backend can keep the actual mesh in memory and pass it by reference.

Compare the [published registry](examples/registry.json) with the [executable registry](examples/registry-executables.json).

### Selection ports

A registry scope that offers selection inputs declares a selection source for the editor. Dragging a selection input onto the canvas creates and connects a registered `selection_source: true` literal in the same scope. The instance copies the destination choices and starts with a member as its editable `value`. Such a definition has one selection output and no inputs. The workflow saves the instance's `choices` and `value`; editing the value preserves the domain. Ordinary selection outputs publish their fixed domain directly on the port. A selection input accepts only a selection output whose **entire offered domain is a subset** of its accepted domain. Order does not affect compatibility. Both preflight and submission check this rule using the actual endpoints, including across transparent groups. For example, an output offering `["CG","LU"]` cannot feed an input accepting `["CG","GMRES"]`, even when `value` is `"CG"`.

### Connection limits and groups

Apply the [published port limits](reference/registry.schema.md) to each connected endpoint.
Each direction of a pass-through has its own ID, label, cardinality and runtime metadata.
A group binds to a child endpoint by logical node ID, direction and port ID.
Multiple ports may have identical labels. Count connections at the underlying endpoint across group boundaries.
A producer with `max_connections: 2` and one internal consumer can expose one
additional connection. Each enclosing group's internal consumers reduce the
remaining capacity available to its parent.
Both validate and submit reject a missing minimum connection or a `run_when` on a node that does not advertise it.
An instance configuration input accepts one connection. Its output
can feed any number of inputs. A list-valued input receives one list per
connection. To assemble independent values into one ordered list, use a stage
which declares how its inputs are ordered.

### Type matching

Public type IDs match exactly by default. A backend can publish accepted base types on its outputs.
A scope that advertises `__backend.type_matching: "coral-cpp"` also matches native C++ types that differ only in spelling: whitespace, `const`, the ABI namespaces `__cxx11::` and `__1::`, `std::basic_string<char, …>` read as `std::string`, and `, std::monostate` in a template argument list. `coral-cpp` converts no values: an `int` output does not feed an `unsigned int` or `double` input.
A scope that advertises `__backend.type_matching: "coral-python"` accepts the same public type ID, a declared base type, or `any` at either endpoint. Numeric values can widen from `bool` to `int` or `float`, and from `int` to `float`. Other IDs retain their Python spelling, including `str`. These rules apply only inside that scope.
A definition's optional `scalar` selects its literal editor independently of its type ID.

### Parameter editors

A parameter leaf can describe its editor in JSON, for example
`"editor": {"kind":"integer","minimum":1,"maximum":32,"port_type":"mesh-count"}`.
The controls are `text`, `boolean`, `integer`, `number` and `selection` (with ordered `choices`).
Unknown kinds use a text editor and preserve the original string.
An explicit descriptor takes precedence over native pattern hints. The backend validates submitted values.

### Gear and capabilities

The editor offers a gear when the definition supplies instance port families or a `configuration` template and opens a delegated workflow using its embedded registry. The optional boolean capabilities default to false. `configuration_exposable` allows configuration ports, `workflow_inputs` allows a delegated stage to expose child inputs, `supports_run_when` offers a stage execution condition, and `hidden` hides the type from the palette. Service requests are listed only in `__backend.operations`.

A backend offers only the authoring features its definitions declare, and a client offers each one only where it is declared. The following are optional: a `dynamic_ports` family with `binding: "name"` (saved as `instance_ports`), the `path` and `alias` File bindings (saved as `file_inputs` and `file_outputs`), a registry-declared `parameter_resource`, configuration previews, and the `resolve_files`, `read_parameters` and `write_parameters` operations. An entry in `instance_ports` without `configuration_path` requires a declared name family in its direction. An empty list is equivalent to an omitted direction.

The editor derives these controls from capabilities. A backend can provide a node for managing settings under any type ID, or omit it. No type name, filename or stage parameter enables a control. Discovery templates carry editor hints and program defaults. A canonical instance stores explicit settings in `configuration`, without copying the template or inherited values. Edits to a parameter tree change `value` and preserve `default_value`.

### Connected File previews

The optional `resolve_files` operation previews authoring state without requiring a
runnable graph. Send `target_type`, the current `configuration_digest` and
`connections`. Build the [connection lists](reference/execution-service.schema.md) from both sides of the target. Follow transparent
group bindings. Pass each peer's `type` and opaque configuration tree. Set
`bound` when its configuration can be supplied by an enclosing graph. Include
the stage's instance `file_inputs` and `file_outputs` if present.

A configurable node may declare `configuration_preview: true`. When the service
offers `resolve_files`, the editor can request inherited configuration fields and
a display message for the current connections. The backend interprets the
connections. The editor displays inherited fields alongside explicit values.
Explicit values take precedence. Saving preserves explicit settings, changes
and exposed fields without turning other inherited values into overrides.
With no preview the editor still edits the instance configuration.

A preview with `inherited_configuration` may include a connection-specific
`configuration_schema`. It applies to the complete effective ParameterTree
after merging inherited fields and explicit overrides, in addition to the
general ParameterTree schema and any registry configuration schema. Resolve
the current connections again when the template changes. The backend
validates against the template used for the run, including templates produced
by upstream stages.

For a delegated node, `file_references.file_type` identifies the participating
ports. The service returns `choices` (objects with `token` and `label`) and
`valid` (all accepted token strings, including aliases). The editor inserts
the selected token verbatim. The registry's `inputs`, `outputs` and optional
`input_directory` templates delimit references the editor can check against
`valid`. The backend owns target selection, path resolution and substitution.
When this operation is unavailable the desktop supports ordinary string editing
and explicit parameter overrides.

A primitive may declare a typed `configuration.value` and a string
`configuration.output_value`. A connected `value` input takes precedence
over the local value. Neither port needs an instance declaration.
The backend evaluates the expression once its inputs are available. It
reports the effective input in `input_value` and the typed results in
`port_values`, keyed by declared output ID. For example, a successful
integer primitive can report `{"input_value": 21, "port_values": {"result": 42}}`.
An absent key means no result was reported. Preserve zero, false and
empty strings. A client never
presents a value for a connected input that its backend has not reported for
the current workflow. It may identify the connected source instead. Expression references are restricted to the effective
input and the effective configuration of the node connected to it.

Discovery and parameter-resource reads expose the same editor hints for the same field. A backend may offer `read_parameters` and `write_parameters`. The client sends an opaque `resource_id`, the owning `target_type` and the configuration revision. Reading returns a JSON [parameter tree](parameters.schema.json) and an opaque revision. Writing sends the edited tree and its expected revision. A stale write fails and leaves the current resource intact. A node definition may declare `parameter_resource: {target_type, resource_id}`. Pass both fields verbatim; the visible node and the resource owner can have different types. For a saved literal explicitly marked with `parameter_resource: true`, even when no field is exposed, its value is the resource ID and the nearest enclosing delegated stage is its owner. Transparent groups preserve that ownership. Clients use the same node configuration entry point for inline values and declared resources. A filename extension carries no editing semantics.

## Saved workflow

The [saved workflow schema](workflow-v1.schema.json) describes the canonical
graph. Each graph refers to a registry scope. Persist the public signatures
of the types used in that scope so the editor can display the graph offline.
The editor and MCP tools generate these signatures from discovery. Include
the dynamic family for every direction with instance file ports. At validation
and submission, resolve each used endpoint against the live scoped registry.
Reject missing and incompatible ports. A saved signature cannot authorize
execution, supply new capabilities or override the current implementation.
If a target is unavailable, its signature supports inspection and structural
checks only.
Each endpoint names a stable port ID within its direction. The adapter maps
IDs to native indices. An added optional port or a reordered definition
leaves graphs using compatible ports executable.

[Example saved workflow](examples/workflow-v1.json): the graph carries its
registry scope, type signatures and stable endpoint IDs.

A node may advertise `path_source` to offer a path from an exposed configuration field. Clients use the declared path and preset when placing it.

### Backend configuration association

A workflow can carry `backend_configuration`. A file reference stores a path
relative to the workflow file, the expected backend identity and the
configuration digest published by discovery. An embedded profile uses the
backend settings schema. Coral resolves the profile before using it, and
requires a choice when an external profile is missing or its digest changed.
Choosing **Open for inspection** opens the workflow with the profile
unresolved: validation and submission stay unavailable until it is resolved.
A workflow with no association uses the desktop backend profile.

Services that advertise `workflow_configuration` accept an exchange envelope
with the ordinary `request` and a `backend_profile`. The latter applies to that
exchange. In Coral, **Save to backend settings** writes to the file selected
in Frontend Settings. **Save to workflow** embeds the configuration in the
open workflow and saves that workflow. An empty file setting leaves
**Save to workflow** as the available destination on services that support
workflow configuration. In a portable Orchestrator
profile, run directories, host settings, executable and plugin paths,
environment variables, and parameter template paths come from the destination
backend profile.

**Opening a workflow in Coral (non-normative):**

```text
Open workflow
  |
  +-- No backend_configuration -> use the desktop profile
  |
  +-- Embedded profile -> resolve against the selected backend
  |     +-- Resolution failed -> ask how to proceed (see below)
  |
  +-- Referenced profile -> resolve path relative to the workflow file
          |
          +-- Identity and digest match -> attach saved profile
          +-- Missing or changed -> ask how to proceed:
              use updated profile (if found), locate another file,
              open for inspection, use a matching desktop backend, or cancel

Open for inspection leaves validation and submission unavailable.
Choosing the desktop backend does not skip workflow validation.
```

An embedded profile can also require a recovery choice if the selected
backend cannot resolve it. Using the desktop backend for a saved association
requires a matching backend identity. See [linked profile scope](#linked-subnetworks)
for the settings used after resolution.

### Linked subnetworks

A transparent group can carry `link.path` in place of its `workflow`. Resolve
the relative path against the file containing the group. A linked file with a
single transparent group exports that group's public ports. A plain workflow
file exposes an empty interface. Parent placement and edges belong to the
parent document. Port IDs identify the connections on either kind of group.

The editor reads each referenced document before opening the graph and writes
the referenced file atomically with an expected revision after local edits.
When the on-disk revision changes the editor refreshes the link or reports a
conflict if it has overlapping edits. The execution client expands all links
before validation or submission and records their node paths and revisions in
`extensions.linked_workflow_revisions` in the resolved snapshot. Export can
embed linked graphs. A saved parent with links stores their paths and public
bindings in place of the expanded graphs.

When a linked group supplies a backend profile, a resolved execution snapshot
requires the `linked_workflow_profiles` feature and carries
`extensions.linked_workflow_profiles`. Each entry contains the expanded
transparent group's `node_path`, its backend settings `document` and, for an
external profile, its expected `digest`. Profile paths must resolve to distinct
transparent groups. Each node uses the profile of its nearest enclosing linked
group, so sibling linked groups can define the same target and host names with
different values. A portable child uses the
destination installation's resources. The root profile owns the run store
and the run-wide scheduling limits.

**Resolving links and profile scope (non-normative):**

```text
Saved parent holds links and public bindings
  -> read and expand linked workflows
  -> record each link's node_path and revision in the resolved snapshot
  -> record linked profiles for groups that supply them
  -> validate or submit the resolved snapshot

root profile            owns the run store and run-wide limits
|-- root stage          uses the root profile
|-- linked group A      supplies profile A
|   |-- stage           uses profile A
|   |-- group, no profile
|   |   `-- stage       still uses profile A
|   `-- linked group B  supplies profile B
|       `-- stage       uses profile B, not profile A
`-- linked group C      may supply its own profile, independent of A and B
```

In the [expanded workflow](examples/linked-profiles.json), the sibling
groups “coarse” and “fine” each contain a node named “generate”. The two
[linked profiles](#terms-non-normative) set the initial refinement to 1 and 3
respectively. This example illustrates the document shape. It uses a
fictional backend and has no machine-specific paths.

### Optional ports on a placed node

New profiles use individually named File ports. A target may declare static ports, and an instance may add ports from a declared family. The aggregate File port is transitional. Readers may reject pre-freeze aggregate connections with the same diagnostic.

Publish `dynamic_ports.inputs`, `dynamic_ports.outputs`, or both to offer
editable ports in the gear of a registered or delegated node. Apply each direction independently, using its [family definition](reference/registry.schema.md) to build the gear controls.
Other static ports remain available. A family may list
static endpoint IDs in `replace` to replace an aggregate when individual
ports are present.

| Binding | Saved instance field                  | Meaning                                        |
| ------- | ------------------------------------- | ---------------------------------------------- |
| `name`  | `instance_ports.inputs` or `.outputs` | Named ports of the declared wire type          |
| `path`  | `file_inputs` or `file_outputs`       | Ordered relative paths checked by the adapter  |
| `alias` | `file_inputs` or `file_outputs`       | Named file roles bound to connected File nodes |

For example, `"dynamic_ports": {"inputs": {"type": "double", "label": "Measurement", "binding": "name"}}`
offers numeric inputs. A placed node saves
`"instance_ports": {"inputs": [{"port_id": "sensor-a", "name": "Inlet pressure", "type": "double"}]}`.
Edges and group bindings refer to `sensor-a`. Order and display name can change
independently. The saved type is checked against discovery before execution.

File entries use `{"port_id":"arterial-trace","path":"arteries.csv"}` or
`{"port_id":"volume","id":"mesh"}`. Both forms require a stable `port_id`.
Clients retain the ID when renaming, reordering or editing a file entry. Discovery may publish required file
entries as defaults. The backend interprets their binding to executable
arguments. Optional families and defaults are also included in saved
signatures so a client can open a workflow offline.

The dynamic entries in each direction use one representation matching their family. An alias identifies a role by `id`, a path names a relative file, and a named port records its declared wire type. A member ID is unique within its direction, including retained static ports.

### Configuration ports

A node instance exposes a field from its configuration or parameter resource
through a named input, output or both. For example, a stage can accept an
override and publish its effective refinement level.

```json
{
  "instance_ports": {
    "inputs": [
      {
        "port_id": "initial_refinement",
        "name": "Initial refinement",
        "type": "int",
        "configuration_path": ["Domain", "Initial refinement"]
      }
    ],
    "outputs": [
      {
        "port_id": "levels",
        "name": "Effective levels",
        "type": "int",
        "configuration_path": ["Domain", "Initial refinement"]
      }
    ]
  }
}
```

A nonempty `configuration_path` identifies the leaf. The path distinguishes
these entries from members of a dynamic family in the same list. Each leaf
can occur once per direction. The two directions must agree on type and,
for `selection`, on `choices`. An incoming edge overrides the stored field
for this run. An outgoing edge reads the resulting value.

Allocate the ID when exposing a field. The editor derives a snake_case ID
from the leaf name and appends `_2`, `_3` and so on to avoid collisions
with declared or instance ports in that direction. When moving or renaming
a leaf, update its path and retain the ID.
Edges and bindings use that ID. The editor preserves the ID when editing
the path of an existing exposure. A backend schema change requires an
explicit path migration. Coral cannot infer the new leaf from the ID.
Dashboard selectors use `node_path` and `configuration_path` directly and
must be updated separately when a path changes.
Native imports use the same IDs in `source_handle` and `target_handle`.
Saved workflows reject `configuration_exposures`, `parameter_bindings` and
the former path-encoded handles.

A group binds its inputs and outputs to immediate child endpoints. A delegated stage may also bind child inputs when it advertises that capability. A connection to a child input
the stage does not bind is invalid. A delegated stage declares the registry
scope of its embedded workflow.

A backend that supports sharing an unlimited output can resolve an external
group binding to a child output already used inside the group. Apply any
declared connection limit to the resolved endpoint across group boundaries.

Save explicit static settings and seeds, and the bindings that supply values.
Resolve inherited values and connected static values when preparing the workflow.
Values may be elementary values, strings, lists or dictionaries. The consumer
interprets the value against its declared type and constraints.
Each node has a sibling-unique identity: its explicit `id` or its graph key.
Edges use that identity. Paths are arrays of identities from the root, for
example `["2", "pressure_out"]`. Status, diagnostics and artifact lookups
resolve those paths within the immutable run snapshot.

The extension object carries optional application metadata.
A workflow lists execution dependencies in `required_features`. Discovery
publishes the supported feature IDs in `__backend.features`. An
unsupported requirement prevents submission and is reported to the client.
An extension payload without a required feature must be safe to ignore
during execution. Backend-specific target IDs, when carried by a stage,
are opaque to the editor.

The [schema index](README.md) identifies which wire formats the reference
implementations currently exercise. Update schema, clients and fixtures
together during pre-freeze development.

### Conditional execution

A registry definition can advertise `supports_run_when: true` for a registered
or delegated stage with a configuration template. The stage gear offers
**Only run when**. Enabling it selects one configuration leaf by its path
and a string to compare for equality. The editor offers the accepted values
for a selection and `true` or `false` for a boolean. Free-text fields use the
literal text entered. The editor also allows an existing condition to be
edited or removed after import.

Save writes the condition on the **stage instance**. For example, the
pilot check stores `"run_when": {"path":["parameters","runselection"],"equals":"pilot"}`.
Path elements are the exact configuration keys, including spaces or punctuation.
Turning the control off and saving removes `run_when`. Its absence makes the
stage eligible in either simulation mode. A backend can declare `run_policy` as an ordinary stage configuration parameter.

At planning time the backend resolves connected configuration values and
compares the effective leaf to `equals` using exact string equality. A mismatch
excludes the stage and consumers that depend on it, including through file
edges and transparent group boundaries. Independent stages remain eligible.
The saved workflow stays intact. The backend applies its configured execution policy to eligible stages.

### Elementary values

An elementary node declares a `value` input port with
`configuration_path: ["value"]`. The port accepts the type advertised by that
node, including native elementary types such as `std::vector<double>`. An
input with a `configuration_path` is optional: its configuration leaf is the
value when the input is unconnected. The ordinary output retains its
registered type.

A connection into an input with a `configuration_path` MUST come from a literal, a configuration output or an output marked `runtime_value`. A configuration output declares a `configuration_path` on the registry or instance port. Validate and submit reject any other source.

An output marked `runtime_value` becomes available when its stage succeeds. The backend MUST make it available before an input connected to it is consumed; how it schedules and materializes the value is the backend's choice. Preflight leaves those values unresolved. Run status reports the produced value in the producer's `port_values` and the connected primitive's input in `input_value`.

The [portable workflow](examples/portable-workflow.json) stores an integer literal with a named `result` output.

## Validate and submit

A subprocess `exchange` reads one JSON request from stdin and writes one JSON
reply to stdout. Application failures have structured diagnostic replies.
Startup and transport failures without a usable reply exit nonzero.

`validate` checks the graph without starting an execution. The editor may
check connections before sending the graph. Schema validation checks the document shape. Semantic validation resolves each logical scope against the live registry. A delegated stage must have an embedded registry. Transparent groups use the surrounding scope. Both `validate` and `submit` perform these checks before accepting a run. The backend remains authoritative
for scope, endpoint existence, direction, type compatibility, connection
limits and cycles at every depth, including delegated graphs. Check static
value bindings and runtime dependencies separately. A produced File can
supply its configured path to its producer while depending on that producer
for its contents.

A successful preflight guarantees the existence, direction, declared type
compatibility and cardinality of every connection. A structural failure
prevents an accepted run. Checks that need the contents of a runtime result
happen during execution and report their diagnostics in the run snapshot.
Diagnostics carry a code and a message, with the node path when available.
A service that offers partial execution returns a `partial_execution_available` diagnostic
from `validate` or `submit` before starting work. Its message explains the limitation.
`partial.unavailable` lists the snapshot paths of all nodes that cannot run, including
dependents. The frontend shows the warning and offers **Proceed** or **Abort**.
Abort ends the interaction locally. Proceed submits the same graph with
`accept_partial` set to the opaque `partial.token`. The token binds consent to the
graph, revisions and unavailable set. A changed offer requires fresh consent.
Services reject unrecognized tokens before starting work. On acceptance the backend
runs feasible work and reports an attributable terminal outcome for each excluded node.

`submit` accepts a saved workflow against the declared configuration and
registry revisions, and returns a run ID. The backend retains the snapshot
used by that run. A stale configuration yields a conflict. For a refreshed registry, check the
used types and connections against their saved signatures. A client-supplied
`request_key` returns the original run ID for a retry of the same
request and reports a conflict if its key is reused for different inputs.
Keys are scoped to the service run store and survive a service restart for
the lifetime of the retained run. Persist the key locally before sending. On
an interrupted exchange, reopening the same workflow and submitting the same
request recovers the accepted run. After an acknowledgement, a new submission
gets a new key.

See the [resolved graph](examples/linked-profiles.json) for the document supplied as `network` and the [shared validation scenarios](../test_files/conformance/scenarios.cjs) for backend checks.

## Observe and control

Discovery-only services implement `describe`. Execution services also
provide `validate`, `submit` and `status` by run ID. Services advertise optional requests such as `configure`, `cancel` and `replay` individually.
Run history and long polling are tracked in [#244](https://github.com/2listic/coral/issues/244). A client saves,
opens, validates and submits the same canonical workflow document.

Use the run ID for status, logs, controls and outputs. A status snapshot
has an integer `revision` scoped to its run ID. A change to observable state
advances the revision, including changes to nodes, diagnostics and scheduling.
Apply a snapshot only if it is newer than the one displayed. Once a run is
terminal its phase is final. In a canonical run, match nodes and diagnostics
to the canvas using the exact `node_path` array. The keys of listing maps and backend-local identifiers are opaque. Preserve path segments verbatim, including punctuation. Report the logical path in preflight errors as soon as the node is known. A failed state
includes an attributable diagnostic when available. Run phase distinguishes
queued, active and terminal outcomes. A terminal snapshot is stable.
A transport failure leaves the last known state in place.

| Node observation                 | Wire representation                                  |
| -------------------------------- | ---------------------------------------------------- |
| Condition evaluated false        | `state: skipped`, `outcome: condition_false`         |
| Required branch skipped          | `state: skipped`, `outcome: dependency_skipped`      |
| Excluded by accepted preflight   | `outcome: excluded`                                  |
| Dependency failed                | `outcome: blocked`, with the cause in the diagnostic |
| Producer could not supply a file | `outcome: not_produced`                              |
| Cached results verified          | `state: succeeded`, `reused: true`                   |

Discovery advertises optional controls and their input requirements.
`cancel` requests cancellation of a run. Its acknowledgement is distinct
from observing a terminal `cancelled` state. `pause` and `resume` keep the
run ID. A cancellation request takes precedence over concurrent pause or resume requests. Subsequent controls preserve a terminal outcome. An authorized client can reconnect to
an existing run regardless of which client submitted it.

**Run and scheduling states (non-normative)**

```text
Run state, same run_id
  queued -> running -> succeeded or failed
     |         |
     +---------+-- cancel requested -> observe status until terminal
                                        (cancelled if cancellation took effect)

Scheduling within a live run
  active -> pause -> draining -> paused
    ^                              |
    +-------- resuming <- resume --+

A poll can skip intermediate states. A terminal run stays terminal.
```

In this [paused snapshot](examples/paused-status.json), `state` is still
`running`. The scheduler has paused admission. Compare the run revision
with the last snapshot for that run and use `scheduling.revision` to follow
changes to admission. The [control scenarios](../test_files/conformance/controls.cjs)
exercise cancellation during a pause.

`replay`, when offered, creates a new run from the recorded graph, static
inputs and runtime binding rules. If the backend cannot recover equivalent
inputs or execution context, it reports replay unavailable. Replayed
producers supply their new outputs to consumers. Random choices can yield
different outputs when the saved inputs leave them unconstrained.

When advertised, `export_run_bash` accepts a successful run's `run_id` and
returns the same `run_id` and a nonempty Bash `script`. Export leaves the
run unchanged and starts no work. If the recording is unavailable, the
backend returns a diagnostic. Clients must treat the script as untrusted
executable content and leave execution to the user.

## Results and editing

A reported output identifies its run, producing node and artifact. Within one run and producer, each artifact name identifies exactly one result. Different producers can publish the same name. The backend resolves the reference. The frontend can choose an available viewer
from the declared format. The backend reports unavailable results and known
changes to historical contents. A known mismatch may be shown as a warning
while the file remains accessible. For a canonical run, output and log listings map record keys to snapshot paths
in `node_paths`. A `logs` request returns a [bounded page](reference/execution-service.schema.md). Pass
the opaque cursor unchanged with the same run ID for the following page.
A non-null cursor must be usable as the next request cursor and advance the reader. A null cursor means the reader reached the end of the currently available
logs. One producer's text may continue on the next page. An artifact read can address its producer by `node_path`.
A listing can include an opaque `artifact_revision`. Send it with the first
read to detect replacement between selection and download. Every `artifact`
reply includes its revision. Pass it back on every continuation with
`offset > 0`. A changed revision yields `artifact_changed`.
A result can include `viewer_url`, an absolute HTTP(S) GET URL for the dataset
in a viewer that can access all its members. Clients open the URL as supplied.
For a collection (for example PVD → PVTU → VTU), the viewer resolves relative
member references on its storage. Downloading the entry file returns that
single file. A `view_path` may alternatively address a desktop-configured
viewer sharing the backend's data directory.
Discard accumulated bytes and restart at offset zero to read the current version.

If the backend offers shared editing, a write addresses a document or
member and carries its expected revision. A competing write yields a
conflict and the editor keeps the unsaved draft. An in-place save uses the
original collection and workflow name and adopts the new revision from the
reply. The backend chooses the transport and publishes the file atomically.

| Resource              | Revision used by the client                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------- |
| Service configuration | `configuration_digest` from discovery scopes configuration edits and resource requests.                       |
| Registry              | `registry_digest` identifies the observed definitions. Saved graphs additionally carry their used signatures. |
| Stored workflow       | `expected_revision` matches the revision from read or write. Use `null` to create.                            |
| Parameter tree        | `expected_revision` matches the resource revision returned by read or write.                                  |
| Artifact bytes        | `artifact_revision` from the first chunk protects all continuation reads.                                     |
| Run controls          | `scheduling.revision` orders reported scheduling changes. Cancellation takes precedence.                      |

In the [output listing](examples/output-list.json), use `node_paths` to find the producer and pass `artifact_revision` on the first read. The [dashboard example](examples/dashboard-v1.json) shows how a view refers to results.

## Acceptance

Exercise the same public request scenarios against the JavaScript mock and
Python backend. Run the local [mesh and scene example](../backend/examples/mesh_scene/README.md)
through CORAL and Python. From the desktop, build a graph from declared
capabilities, reconnect to its run and open the dataset and scene. Verify a
real upstream-to-ImmersX handoff in the Virtual Human integration.

Use the [shared conformance suite](../test_files/conformance/README.md) to compare implementations against the same requests.
