# Python orchestrator

The Python and [Node.js](../node/README.md) orchestrators share one
configuration schema. A workflow can combine ordinary executables, scripts
and child backends that implement version 1 of the execution service. Each
program runs in a local or SSH execution environment.

## Start the standalone backend

On Linux or macOS, install Python 3.10 or later with `venv` and pip. On Debian or Ubuntu you may need `python3-venv`. Extract `coral-backend.tar.gz`. In **Settings → Frontend Settings → Select backend…**, choose the extracted `coral-backend` directory and click **Save**. Keep the directory in place. Use **Backend Settings** to configure your targets.

To verify discovery without the desktop, run this from the extracted directory or the repository root.

```sh
printf '%s\n' '{"version":1,"operation":"describe"}' | bin/coral-backend exchange
```

The first invocation downloads dependencies with pip into a private virtual environment under `$XDG_CACHE_HOME/coral/python` (default `~/.cache/coral/python`). Later calls reuse it. Look for `"id": "orchestrator"` in the reply. The archive includes the launcher, orchestrator and matching schemas. Coral discovers backend operations through `describe`. The examples below use a full checkout.

## Serve the orchestrator

From the checkout or extracted archive, `tools/coral-serve/coral-serve --backend .`
serves the full local command, including settings changes and execution.
Only pair a trusted client. For a fixed machine profile, run

```sh
tools/coral-serve/coral-serve --configuration machine.json -- bin/coral-backend --service-mode fixed
```

The orchestrator applies the service policy on every `exchange`. It publishes
the permitted operations and enforces them even on direct stdin requests.
Place server options before `--` and orchestrator options after the backend
command. Omitting both policy options exposes the full command.

| Orchestrator arguments before `exchange` | Access                                                                                              |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `--service-mode fixed`                   | Fixed programs, workflow validation and execution, status and results                               |
| `--service-mode demo`                    | Also change the counting mode of the bundled example                                                |
| `--service-mode editable`                | Edit programs, discover nodes and import source. HTTP requires a native server and a loopback page. |
| `--service-mode workflow`                | Trust workflow programs with the execution account's permissions                                    |
| `--permissions FILE`                     | Apply machine directory grants to workflow programs on Linux                                        |

## Run from a checkout

Use Python 3.10 or later on macOS or Linux. Copy the example configuration and
replace the CORAL paths with those of your installation. The example runs a small
CORAL graph. Its **Completed** output triggers **Parameters**, which writes
`parameters.prm`. **CountLines** reads that file through the `document` port and
runs `wc -l`. The stage log should report one line.

```bash
python3 -m venv .ai/orchestrator-venv
source .ai/orchestrator-venv/bin/activate
python -m pip install -r backends/python/requirements.txt

cp backends/python/examples/backend.config.json backend.config.json
orchestrator="$PWD/backends/python/src/orchestrator"
network="$PWD/backends/python/examples/network.json"
"$orchestrator" --configuration backend.config.json register
"$orchestrator" --configuration backend.config.json validate "$network"
"$orchestrator" --configuration backend.config.json run "$network" --touch-dir status
```

`register` writes `node_types.json` in the current directory, or to
`--registry-path`. Each CORAL entry includes the registry returned by that
target's installed plugin. `validate` discovers the current registry and checks
the graph, including declared types and port limits inside delegated graphs,
resources and effective input files. CORAL performs graph construction and the
solver runs its own checks during execution.

`run` waits for completion. `submit` accepts the same arguments and returns a
`run_id` immediately after validation, materialization and worker startup. Use
that ID with `status`, `logs`, `outputs` and `cancel`. `logs` also accepts a
qualified node ID to select one stage. Pass `--limit BYTES` to change the
64 KiB log page size and `--cursor TOKEN` to continue a previous page. Commands return JSON on stdout except
`register`, which writes the registry file. Errors exit nonzero and emit
`{"error":{"code":"…","message":"…"}}` on stderr. Failed synchronous runs include
the ID in the error for subsequent inspection.

`validate`, `run` and `submit` also accept the workflow document directly as
one JSON argument. Use `--workflow-json "$workflow_json"` in place of the file
path. To embed a child workflow, configure a [V1 compatible backend](#delegated-workflows).
The orchestrator sends a structured request to the child.

## Run workflow programs under directory permissions

To accept programs defined in a trusted workflow, give the orchestrator
a machine-owned permissions file.

```sh
tools/coral-serve/coral-serve --configuration machine.json -- bin/coral-backend --permissions permissions.json
```

The machine owns the execution hosts, run records,
concurrency limit and optional workflow collections. The example machine
has an empty `Executables` section. A workflow supplies its own executable,
arguments, file ports and parameter templates through an embedded
`backend_configuration`. Its target here is `local`. It can omit `Hosts` and
`General` to inherit machine resources. If supplied, hosts and the records
directory must match the machine, and concurrency must respect its limit.
The same check applies to linked profiles. A portable profile obtains
installation-specific fields from the selected machine.

For a trusted execution account, use `--service-mode workflow` in place of
`--permissions FILE`. A paired client can then run arbitrary programs with
the account's normal OS permissions, including access to its credentials
and network. This mode adds no filesystem isolation. On SSH and Slurm
targets the remote account's permissions apply. Use a dedicated account
or container and pair only a page you trust. Both modes leave the machine
configuration private and accept the same v1 workflow profile envelope.
Keep separate run directories for separate trust boundaries.

Both modes expose logs, pause, resume, cancellation and replay in addition
to submission, status and results. Pause affects scheduling. A running
stage may finish while the job drains. Replay checks the recorded resources
and current directory permissions before admission. Workflow files in a
collection are limited to 4 MiB each. The HTTP envelope allows 9 MiB to fit
the workflow and a second copy of its profile.

### Docker quickstart

[Download compose.yaml](https://github.com/2listic/coral/raw/main/public/manual/examples/compose.yaml)
and follow the [Compose and Docker instructions](../../site/src/content/docs/manual/backend/profiles.md#run-the-python-backend-with-docker-compose).
The image includes a machine profile and a fixed directory policy. It mounts
`executables` read-only under `/opt/programs` and gives the backend read/write
access to `work` and `runs`. Stage grants exclude `/runs/records`.

The server accepts up to 16 concurrent exchanges from a trusted paired client.
Each exchange starts a separate orchestrator process. The 180-second timeout stops that direct child.
Descendants and already submitted jobs can continue running.

### Grant semantics and limits

- Use absolute paths on the execution host. Grant read and execute to
  programs, declared scripts and plugins, read to input data and templates,
  and read and write to stage directories. Use existing directories or exact
  runtime files. Grants are additive. Overlapping write and execute rules
  are rejected even through aliases. Only an explicit combined rule permits
  both. Keep grant roots and their parents protected from changes by workflow programs.
- The example trusts **all of /usr** in a disposable image, including shells
  and interpreters. Narrow it to your runtime when needed. Workers also
  need their Python interpreter, libraries, shell, file utilities and
  `/dev/null`. Imported Python plugin names are unsupported. Use explicit
  plugin files. Application environment settings apply inside the guard.
- Directory rules apply to discovery, direct processes and descendants,
  file transfers, archive operations and the Slurm batch script. Hosts
  must share the granted paths. SSH workers need `/usr/bin/python3`.
  [Linux Landlock](https://docs.kernel.org/userspace-api/landlock.html)
  ABI 3 or newer on x86-64 or arm64 is required on each worker. A missing
  grant root or unavailable kernel support blocks the operation. Prefer
  Linux volumes when desktop bind mounts fail the access check.
- Treat a paired page and workflows as trusted to run code within these
  grants. An interpreter can evaluate data it can read. The guard does
  not isolate networking, other services, metadata changes or processes
  started independently by a scheduler or remote MPI daemon. Enforce
  isolation on every worker, use dedicated accounts and keep credentials,
  the policy and run records outside the grants. Use a fresh records
  directory per trust boundary. Restart the bridge to change grants.
- The bridge never accepts machine edits in this mode. Its workflow
  archive exposes only machine collections allowed by the same grants.
  Start the bridge without either flag for the fixed demo.

## Execution service protocol

`orchestrator exchange` reads one request
from stdin and writes one response to stdout. [Protocol v1](../../schemas/execution-service.schema.json)
validates both messages. For example:

```json
{ "version": 1, "operation": "describe" }
```

Replies contain `version` and either `result` or `error`. The service echoes
`operation` after validating the request envelope.
`describe` returns the complete registry. `validate` and `submit` receive the
canonical saved workflow plus the registry's `configuration_digest` and `registry_digest`.
A canonical submission resolves the named ports used by the graph against the live registry. Supply a client-generated `request_key` to recover the same run after a lost reply. A different payload under that key yields `request_conflict`.
SHA-256 hashes the RFC 8785 representation of the configuration tree
and of the registry definitions, including child registries. The
root header itself is outside the registry digest.

A successful `validate` reply includes `nodes` for verified files, evaluated
values and stages whose current inputs and permanent outputs match the reuse
policy. Those stages carry `reused: true`. Stages with work still pending and
absent optional files are omitted. The runner checks the cache again before
using it.

The initial discovery can run without a file argument. It uses
`${XDG_CONFIG_HOME:-$HOME/.config}/dealiix/orchestrator.json` or empty
installation settings if that file does not exist. Python advertises
`configuration_file: true` and also accepts `--configuration CONFIG_FILE`.
Its `configure` operation checks the current digest and saves through the
backend before publishing the refreshed registry.

Settings files for the Python backend carry a `backend` header with
`"id": "orchestrator"` and put the [parameter tree](../../schemas/parameters.schema.json)
under `configuration`. See [the example profile](examples/backend.config.json)
and the [settings schema](../../schemas/backend-settings.schema.json).
Wrap a bare parameter tree in `{"backend":{"id":"orchestrator"},"configuration": ...}`. **Save to backend settings** writes the file selected with `--configuration`. **Save to workflow** attaches the profile to the workflow and leaves the installation file unchanged.
The configuration digest is an
opaque revision in the execution service.
`submit`, `status`, `cancel` and `replay` return run and node states. `status`,
`logs`, `outputs`, `cancel` and `replay` use the returned `run_id`. The wire status exposes
state and diagnostics while the CLI run record retains execution provenance.

Each public status snapshot has a monotonic revision scoped to the run.
For canonical workflows, locate nodes and diagnostics by their `node_path`.
Nodes pruned by a false condition remain observable with state `skipped`.
Their outcome distinguishes the condition itself from a skipped dependency.
A blocked stage and an unproduced file carry the outcomes `blocked` and
`not_produced`, respectively. A checked external input and a bound
Selection are already `succeeded` when a run enters the queue. Output files
follow their producer until the backend checks the actual files. If the
producer fails or is cancelled, a pending output reports `cancelled` with
the diagnostic `not_produced` naming the producer. A File with its own
validation error reports `failed`. For a stage without process output,
`logs` returns the recorded failure message when available. A successful
stage with matching cached outputs reports `reused: true`. An absent optional
file has no terminal state. File diagnostics include the affected File node's
`qualified_id`, including when a required input fails before submission.
An orchestrator group reports the state of its members under the group's own
qualified ID. A failed member makes the group fail. Otherwise, a running or
queued member keeps the group active or queued, respectively. Once all members
with a reported state finish, the group reports cancellation if any of them
were cancelled and success otherwise. A reused member counts as successful.

For canonical runs, pass the producer’s `node_path` from the output listing to
`artifact` with the run ID, name and byte offset. Native runs use `qualified_id`.
The backend reads base64 chunks from the execution target.

### Discover commands on a host

Use [candidate discovery](../../schemas/workflow-contract-v1.md#discover-nodes-to-add-to-a-backend) to draft standalone executable entries. The scope is a configured host name. The default is the first local host, then the first configured host. An empty profile starts with a proposed local host. The backend searches absolute PATH entries for executable files, filtering names by a case-insensitive substring. It returns up to 100 matches. Request at most 32 distinct IDs per inspection.

For SSH hosts the search runs with Python 3 on the SSH host, in its command environment. A Slurm job can have a different PATH or filesystem. Inspection rechecks the chosen paths without launching the commands. An ID identifies a host and path. Replacing the binary at the same path can change what runs.

Discovery does not filter candidates for safety. A shell, interpreter or SSH client can run arbitrary commands with the execution account's permissions. Review the proposed directories, binary paths, fixed `argv` and file ports before applying. Among the restricted service modes, only `--service-mode editable` exposes discovery. For HTTP, use a trusted loopback page and a native server.

### Translate source into a workflow

The optional [source import operation](../../schemas/workflow-contract-v1.md#import-workflow-source) takes the current configuration digest and source text. The Python orchestrator advertises `source_language:bash` and, with a configured coral-python stage, `source_language:python`. The current profile determines the available commands and functions. Registry discovery may contact configured hosts and register plugins. The translator never executes the supplied code. Inspect and validate the returned graph before submitting it.

With [coral-python and the math plugin](#run-a-coral-python-workflow), send the following source using `language: "python"`. If multiple Python targets exist, select one with `options.target` set to its registered type ID.

```python
import math
a = math.sqrt(36)
b = multiply(a, 7)
print_number(b)
```

The translator reads Python syntax and resolves calls against the selected child registry. An import names a registered namespace. It never loads a module from the source. Use literal values, assignments, nested function calls and positional or named arguments. Positional arguments follow the input order reported by the selected coral-python backend. Prefer named arguments when importing order-sensitive operations. If the sequence is missing or inconsistent, supply all arguments by port ID, for example `multiply(a=x, b=7)`. A reused value feeds all its consumers. A call whose result is used must have one output. Data dependencies determine execution order. Unsupported syntax, unknown functions, incompatible port types and ambiguous targets produce diagnostics. Loops, arbitrary expressions, function definitions and control flow are outside this subset.

For `language: "bash"`, see the [registered pipeline and SSH proposal examples](../../tools/workflow-mcp/README.md#bash-on-the-python-orchestrator).

## Configuration and documents

The [saved workflow](../../schemas/workflow-v1.schema.json) contains the
graph, named port signatures and registry scopes. A delegated stage keeps
its child graph in `workflow` and identifies its scope with `registry`.
The child backend publishes its own identity in `__backend`.

The backend profile has a `backend` identity and a `configuration`
[ParameterTree](../../schemas/parameters.schema.json). Discovery publishes
that tree and the [Python configuration schema](configuration.schema.json)
in `__backend`. Loading a profile and configuring the backend both check
the tree, executable host references and argument placeholders.

To author a profile in concise JSON, put the root settings and sections in
`profile.source.json` and compile them before launching the backend.

```sh
backends/python/src/orchestrator compile-profile profile.source.json > backend.config.json
```

In the source JSON, `argv` is an ordered array of text or structured
[arguments](#executable-inputs-outputs-and-arguments). The compiler stores
its entries under consecutive keys starting at `0`.

A minimal source profile for a program available on PATH looks like this.

```json
{
  "General": {
    "runs_directory": "/tmp/coral-demo/records",
    "max_parallel_stages": 8
  },
  "Hosts": {
    "local": { "connection": "Local", "root": "/tmp/coral-demo" }
  },
  "Executables": {
    "Greeting": {
      "kind": "General executable",
      "target": "local",
      "binary": "printf",
      "argv": ["%s", "hello"]
    }
  }
}
```

The editor displays **Execution environments** for `Hosts` and **Programs**
for `Executables`. Keep the JSON keys in files. The root registry lists
callable requests in `__backend.operations`. A node publishes its editable
defaults in `configuration` and a child registry in `value.registry` when
applicable. The saved node configuration contains only explicit overrides,
such as `{"parameters":{"Refinement":"3"}}`. Discovery and resource editing
use full parameter trees with defaults and editor descriptors.

An instance that permits exposure can connect scalar configuration ports.
The orchestrator copies the value into the effective target parameters before
launch. These connections do not introduce run-time scheduling dependencies.
An unconnected exposure uses the instance's own value.

In a saved workflow, a configuration port belongs to the placed node's
`instance_ports.inputs` or `instance_ports.outputs` list. A port such as
`{"port_id":"degree","name":"Degree","type":"int","configuration_path":["Mesh","Degree"]}`
binds the ID `degree` to a configuration leaf. Edges address that ID.
If the field moves to `["Space","Order"]`, update the path and label while
keeping `port_id` and the edges unchanged. A field exposed in both directions
provides its effective input value to downstream nodes. A delegated string
literal with `parameter_resource: true` uses its value as the source file
and resolves the paths inside that file.

**Selection** supplies a value from a finite set. Drag an exposed selection input
onto the canvas to create a connected literal with the same choices. The
workflow instance stores the array in `choices` and the selected string in
`value`. Preflight and submission check that every offered choice is accepted
by the input, even when the current value is accepted by both ports.

The root palette provides `bool`, `int`, `unsigned int`, `double` and
`string` (`std::string`). Set `configuration.value` as the local input. A connection to
the declared `value` input takes precedence. The node evaluates
`configuration.output_value` and sends its typed result through `result`. The expression defaults to
`{value}`. For example, `{input_node1.config.filename}_{value}.pvd` reads
`filename` from the configuration of the directly connected producer.
Booleans allow `|` and scalar `==`, as in
`{value} | {input_node1.config.filename} == "ciao"`. Expressions cannot read
an unconnected node or the runtime output of a solver. The node reports its effective input as
`input_value` and its result as `port_values.result`. JSON readers use
their own declared output ID, `Result`.

**Read JSON field** takes one File input and has variants for double, int,
bool, string and selection. Its gear exposes a JSON Pointer, such as
`/result` or `/results/0/value`. An empty pointer reads the whole document.
In **Default node settings → Read JSON field**, set `pointer` to change the
initial JSON Pointer for all variants. Set `selection_choices` to a JSON
array of distinct nonempty strings, such as `["CG","GMRES","LU"]`. The selection variant publishes these choices on **Result** by default.
An instance can override the list in its `options` setting. Keep the list
compatible with the receiving port.

Connect **Result** to the exposed input of a compatible primitive. The
reader waits for the file and reports its typed result during the run.
For example, the receiving double can use `output_value = {value}`.

### Default node settings

Both orchestrators accept the same optional `Default node settings` section.
For example, the following fragment of a `compile-profile` source declares a
parameter generator and reads the solver name from `{"solver":"GMRES"}`.

```json
{
  "Default node settings": {
    "Parameters": { "Parameters": { "filename": "solver.prm" } },
    "Read JSON field": {
      "pointer": "/solver",
      "selection_choices": ["CG", "GMRES", "LU"]
    }
  }
}
```

Use `LocalFile` and `RemoteFile` for file defaults, `Transfer` for the run
policy and `Selection` for a list of choices with the first selected.
The `bool`, `int`, `unsigned int`, `double` and `string` sections set
`initial_value` and `output_value`. Add `description` and `units` for field
help. On numeric types set `minimum` and `maximum` to bound the input.
The initial value must lie within those bounds. Explicit settings on a
node override its defaults. Where the schema offers `presets`, add a named
set of overrides to offer another variant of the node in the palette. For
example, `"presets": {"Iterations": {"pointer": "/iterations"}}` under
`Read JSON field` adds a variant that starts at that JSON pointer.

Set **Show in palette** (`enabled`) to false to hide a built-in type or
an individual parameter generator. Existing workflows can still use the
node. Configure installed programs under `Executables`.

Profiles with top-level `Parameters`, `json_selection_choices` or
`runs_directory` are rejected. Move generator entries into
`Default node settings.Parameters`, the selection list into
`Default node settings.Read JSON field.selection_choices` and the run
directory into `General`. Update every linked or embedded profile before
opening the workflow. See [migration instructions](../../docs/migrate-v1-ports.md).

### Executable profiles

Choose a **Program type** (`kind`) when adding an entry under **Programs**.
Each `target` names a configured [execution environment](#hosts-and-executables).

| Program type          | What to provide                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------------- |
| General executable    | A `binary`, optional arguments, typed ports and node settings.                                                  |
| V1 compatible backend | A `transport` and either a CLI `binary` or an HTTP `endpoint`. See [delegated workflows](#delegated-workflows). |
| General interpreter   | A `binary`, a `script_source` and any required script settings. See [script sources](#script-sources).          |

`binary` accepts a command found on the execution environment's PATH
(`printf`), an absolute path (`/usr/bin/printf`) or a path relative to the
environment root (`local/bin/printf`). The command must name a real
executable. A shell built-in alone cannot be launched. To locate the
external program in zsh, run `whence -p printf` on the execution machine.

The entry name supplies the default `node_id`. Set an explicit identifier
before renaming a program to preserve its registry key, for example
`orchestrator::immersx::coral`. Use `file_target_id` for a separate, stable
File target name. Set `display_name` for the label, `class_name` for a
class or `palette_section` for a section. The default section is
**Orchestrator**. The execution environment's display name or key supplies
the default subsection. Override it with `palette_subsection`. Use
`overload_group` and `variant_name` for related variants.

A program can offer several installations. For each additional installation,
add a named entry in `environments` with its own `target` and `binary`.
Choose the environment on the placed node. An environment can define
variables under `environment`. Program variables override them, followed by
the selected installation's variables.

| Setting                        | Meaning                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `mpi_enabled`, `mpi_processes` | MPI defaults for programs that support direct parallel launch.                                        |
| `slurm_profile`                | Name of an allocation profile on the selected execution environment.                                  |
| `dependency_ports`             | Enable explicit ordering through **After** and **Completed**.                                         |
| `allow_exclusive`              | Offer a setting to run a stage alone.                                                                 |
| `inputs`, `outputs`            | Declare typed ports on executables or interpreters.                                                   |
| `argv`                         | Arguments in order. The concise source uses an array, and the compiled profile uses numbered entries. |
| `instance_argv`                | Allow a general executable's instance to replace its entire argument array.                           |
| `config`                       | Set nested defaults editable through the node's gear.                                                 |
| `run_policy`                   | Choose `always` or `if_missing` as the initial execution policy.                                      |
| `locked`                       | Hide selected run settings from the instance editor and use their configured values.                  |

For example, `"locked": {"host": true, "run_policy": true}` fixes the
execution environment and policy. You can also lock `mpi_enabled`,
`mpi_processes` and `slurm_profile` where applicable.

### Executable inputs, outputs and arguments

Add the following fields to a target under `Executables` in the source JSON.
Use `"kind": "General executable"`, supply `target` and `binary`, then compile the profile.

```json
{
  "inputs": {
    "filename": { "type": "file" },
    "number_of_cycles": { "type": "int" }
  },
  "outputs": {
    "filename": { "type": "file", "path": "solution.vtk" },
    "result": { "type": "double", "from": { "stdout_json": "/result" } }
  },
  "config": { "solver": { "mode": "default" } },
  "argv": [
    { "source": "Fixed", "argument": "--parameter" },
    { "source": "Input", "argument": "filename" },
    "--output",
    { "source": "Output", "argument": "filename" },
    "--n-cycles",
    "{inputs.number_of_cycles}",
    "--mode",
    { "source": "Parameter", "argument": "solver.mode" }
  ]
}
```

- In **Command arguments**, choose **Text** for a single string or
  **Argument** for a structured entry. `Fixed` supplies text, `Parameter`
  reads a configuration path, and `Input` and `Output` refer to port IDs.
  For example, `{"source":"Input","argument":"filename"}` and
  `"{inputs.filename}"` both pass the same input path.
- Port IDs use letters, digits and underscores and start with a letter or
  underscore. Types are `file`, `int`, `double`, `bool`, `string` and
  `selection`. A `selection` port declares a nonempty `choices` array.
- Connect every declared input. File ports connect through a File node.
  For a produced file, its File node uses the path declared on the output.
  Declared outputs are checked and recorded even without a consumer.
- `{inputs.name}` resolves to the connected scalar value or file path.
  `{outputs.name}` resolves to the path of a declared file output in the
  stage directory. `{config.section.name}` reads the node configuration.
  Each element contributes one argument, including when a value contains
  spaces. The backend reports invalid references during validation.
- Scalar outputs are extracted after a successful exit. `stdout_json`
  is a JSON Pointer into the JSON document written to stdout. With this mode,
  progress and diagnostics can go to stderr. To read a declared output file,
  use `"from": { "file": "report", "json_pointer": "/result" }`.
  The backend checks the type and reports results by port ID in
  `port_values`. Connected stages wait for those values before launch.
- A portless executable can run with no arguments, or with fixed or
  configuration-derived arguments. An omitted or empty `argv` passes no
  arguments. Use `{run_directory}` as a whole argument for the stage directory.

For a program that reads a generated parameter file, declare a File input such
as `settings` and use `{inputs.settings}` in `argv`. Connect the **Parameters**
node's output through a File node to that input. Existing parameter files can
feed the same input directly.

Set `instance_file_ports` to `true` on a standalone executable to enable
the editor's **File ports** section. Each placed node starts with zero
instance ports. Add named inputs and outputs, then connect a File to each
port. The File supplies the path. Use `{input:source}` and
`{output:report}` in arguments to resolve ports named `source` and
`report`. The output enters the run's artifact list when the program writes
the file. Enable `instance_argv` to allow a placed node to replace the
complete argument list.

### Delegated workflows

Set `kind` to `V1 compatible backend`. The stage opens a subnetwork with
the registry returned by the child. The child needs `describe`, `validate`,
`submit` and `status`. Additional operations, such as `cancel`, depend on
what it advertises. A child workflow uses its own backend configuration.
Resolve linked child profiles before submission.

- With `transport` set to `CLI`, the orchestrator runs the specified
  `binary` with the argument `exchange`. It sends one v1 JSON request on
  stdin and reads one JSON reply from stdout. A CLI stage can submit
  through a Slurm profile. Keep the exchange process serial.
- With `transport` set to `HTTP`, specify the complete exchange URL as
  `endpoint`. The orchestrator posts the request directly from a trusted
  installation. The service manages its own execution resources.
  Redirects and parent-side Slurm submission are unavailable.

Here is a CLI entry for a C++ installation. Replace both paths with paths
on the selected machine. This example requires a build that supports
`exchange` with named ports.

```json
{
  "kind": "V1 compatible backend",
  "target": "local",
  "transport": "CLI",
  "binary": "/opt/coral/bin/Release/coral-cpp",
  "environment": {
    "CORAL_PLUGIN": "/opt/coral/lib/Release/libcoral_backend_dealii.so"
  }
}
```

`CORAL_PLUGIN` is read by this C++ runtime. A different backend can use
its own environment variables or no plugin at all. The orchestrator
rejects program fields named `plugin`, `plugin_id` or `python_plugins`.
Check discovery and validation with the actual child installation before
depending on optional file or parameter interfaces.

#### Run a coral-python workflow

Install the CLI and the math plugin. In a checkout of
[coral-python](https://github.com/2listic/coral-python), run
`uv sync --frozen --no-dev --package coral-app --package coral-plugin-math`.
Set the binary in [the example profile](examples/coral-python.config.json)
to that checkout's `.venv/bin/coral`. The absolute path distinguishes the
Python launcher from the C++ launcher. A bare command such as `coral` uses
the execution host's PATH, including the target's environment settings.

Use a coral-python revision that implements named ports and v1 `exchange`.
The example sets `environment.CORAL_PLUGINS` to `math`. Verify that the
selected launcher advertises the expected four operations and the
`print_number` node.

```sh
printf '%s\n' '{"version":1,"operation":"describe"}' | CORAL_PLUGINS=math /opt/coral-python/.venv/bin/coral exchange
```

The discovered child registry uses `coral-python` type matching. Output types
match themselves and their declared base types. An `any` port accepts a
connection in either direction. A `bool` output can feed an `int` or `float`
input, and an `int` can feed a `float`. The reverse conversions are invalid.
C++ spelling aliases apply only in the C++ scope.

Run [the two-node workflow](examples/coral-python.network.json) from this
repository's root.

```sh
backends/python/src/orchestrator --configuration backends/python/examples/coral-python.config.json \
  run backends/python/examples/coral-python.network.json --touch-dir /tmp/coral-python-demo/status
```

The `int` literal feeds `print_number`'s `float` input. The status directory contains `0.succeeded` for the
stage and `0_0.succeeded` and `0_1.succeeded` for its two nodes. Run the
acceptance test from the repository root with the same installation.

```sh
cd backends/python/tests
CORAL_PYTHON_BINARY=/opt/coral-python/.venv/bin/coral \
  PYTHONPATH=../src python -m unittest test_orchestrator.OrchestratorTest.test_coral_python_math
```

### Parameter files as workflow outputs

**Default node settings → Parameters** publishes configurable generators.
The built-in profile used when no settings file exists includes **Parameters**.
It also defines a local environment named `localhost` and adds interpreter
entries for `python3` and `bash` when available on PATH.
For a custom profile, declare each generator explicitly.

1. Set `template` or `schema` in the generator settings to fix that file for
   every instance. Each path is absolute on the selected execution environment.
   The backend publishes **Template** and **JSON Schema** independently. Only
   an empty or omitted path exposes the corresponding optional File input.
   A template produced upstream becomes available when its producer succeeds.
   The schema file must contain a Draft 2020-12 object schema for
   a JSON or YAML output. Its declared properties and defaults populate the
   same configuration editor. Template values and explicit overrides take
   precedence over schema defaults. The backend validates the materialized
   document against the schema before writing it.
2. Open the generator's gear and edit the parameter tree. Saving records
   explicit overrides. Other fields inherit their values from the template
   on each execution. The backend reads PRM, JSON and YAML templates.
3. Connect **Parameter file** to a File. Set its relative `path` and
   `location` in the File's gear. For example, `solver.prm` and `rundir`
   produce a separate PRM for each run. Its extension selects the writer.
   Enable both file roles to connect consumers to the same File.
4. To publish at a fixed path, select `workdir` (or `workflowdir` for the
   workflow collection). An existing destination makes publication fail by
   default. Enable `overwrite` on this File to replace an existing regular
   file after successful generation. Each run keeps its own copy.

With no output connection, the generator writes the registry's `filename`
in its run directory. The default name is `parameters` plus the configured
template's extension, or `parameters.json`. Plain JSON and YAML templates
supply native value types. JSON output from an empty tree uses the deal.II
parameter-tree representation. An entry's `target` selects its execution
host. Use named auxiliary input ports to bind file references such as
`{input:mesh}` inside a template.

### Script sources

A **General interpreter** can use Python, Bash, MATLAB or another
interpreter that accepts a script path. Each entry sets `script_source`.

| Source       | Script passed to the interpreter                                     |
| ------------ | -------------------------------------------------------------------- |
| `Instance`   | A relative path selected in the placed node's `script` field.        |
| `Fixed`      | A relative `script` path configured on the program.                  |
| `Input file` | The file connected to the automatically created `script` input.      |
| `Inline`     | The instance's code, written into the stage directory for execution. |

For `Instance` and `Fixed`, set `script_directory` to an absolute directory
to override the environment root. The interpreter receives the configured
`argv` first, then the script path, then the instance's `arguments` array.
Use `{inputs.name}` or `{outputs.name}` for declared ports and `{input:alias}`
or `{output:alias}` for File ports added to an instance.

### Scheduling

With `dependency_ports` enabled, an edge from **Completed** to **After**
requires a successful predecessor. Independent stages can run concurrently. When both
stages use the same Slurm connection, the orchestrator can submit them together
with `afterok` if the upstream stage has no declared outputs. A stage with
declared outputs must finish the orchestrator's file checks before its
dependents are submitted.

`pause RUN_ID` stops admission of new stages. Running stages finish,
including output checks. For pending Slurm jobs it uses `scontrol hold` and
waits for confirmation before reporting `scheduling.state: paused`. Jobs that
start before Slurm accepts the hold are treated as running and allowed to
finish. `resume RUN_ID` releases the orchestrator's holds with `scontrol release`
and continues the same workflow without rerunning completed stages. Slurm
retains the job ID and dependencies. Queue priority and projected start
time follow cluster policy. Cancellation remains available while paused.

Each run has a private orchestration record with the network, root configuration,
effective inputs, invocation and node states. Each stage gets its own execution
directory on the target, where it writes logs and outputs. The CLI mirrors CORAL
touch markers and emits its own stage markers. Standalone parameter files are
written from the node's effective tree. In saved CORAL graphs, marked parameter
files are copied from the target and simple JSON or PRM bindings are resolved
within each graph level. CORAL child graphs already materialized by another
client can be submitted directly.

The detached worker survives client exit. A host restart interrupts the worker.
A later status request reconciles the recorded run without restarting claimed
stages. If cancellation by both Slurm job ID and recorded name fails during
execution, the run reports `slurm_cleanup_failed`. Check the scheduler before retrying.

## Declared files

The palette includes **LocalFile** and **RemoteFile**. Add one to the root
workflow and edit `path`, `input_file`, `output_file`, `optional`, `location`
and `target`. Use a relative path such as `mesh/mesh.msh`. Connect the
stage's named output to the File's **Produced by** port. Connect the
File's **Read by** port to the stage's matching input. Each File input
accepts one file. Use endpoint IDs from each entry's `port_id` in edges and
group bindings. An entry such as `{"port_id":"flow","id":"flow"}` keeps the
same wires when moved. Configure `mox.csv` on the connected File node.
Discovery advertises editable directions through `dynamic_ports`. Delegated
workflows offer alias inputs and outputs, parameter generators offer alias
inputs alongside the fixed template, and executables with `instance_file_ports`
offer alias inputs and outputs alongside their declared ports.

A file can have one producer and several consumers. Enable both file roles
for an intermediate file.

File configuration fields can be exposed as inputs and outputs. The
orchestrator resolves their connections before assigning files to stages.
An exposed `path` provides the configured relative path as a string.

The `target` option selects a configured working directory and, for
**RemoteFile**, its SSH connection. `auto` uses the producing stage or an
unambiguous consuming stage or target. A **LocalFile** with no suitable
local stage or unique local target uses the `files` subdirectory of the
orchestrator's `General.runs_directory`. If multiple remote targets are plausible,
select one explicitly.

- `workdir` is permanent. An external input resolves relative to its selected
  or inferred working directory. A produced file is written inside the stage's
  run directory first, then published in the producer's working directory
  after the stage and its output checks succeed. Set `overwrite=true` to replace
  an existing regular file. Its default is `false`.
- `rundir` is specific to the run. A producer is required, and all consumers
  use the file in that producer's run directory.
- `workflowdir` uses the collection configured on the execution host.
  Published outputs use the same overwrite setting as `workdir`.
- `auto` chooses `rundir` for a Parameters output and `workdir` otherwise.

### File references

In a delegated graph, choose **Use connected File…** on a string literal.
A named input such as `settings` yields `{input:settings}` and follows
the connected File across path changes. See the [desktop example](../../docs/parameter-files-in-runs.md).

| Placeholder                   | Resolved value                                                             |
| ----------------------------- | -------------------------------------------------------------------------- |
| `{input:inputs/file.csv}`     | The path of the connected input File with declared path `inputs/file.csv`. |
| `{input_dir:inputs/file.csv}` | The parent directory of that connected input.                              |
| `{output:solution.vtu}`       | The fresh output path inside the current stage's run directory.            |

Use these placeholders in executable arguments, parameter values or delegated
CORAL string literals. An input reference matches the relative path of a File
connected to the current stage. An output reference matches the relative path
declared for the current stage, for example `{output:bulk-grid.vtk}`. Before
launch, the Python backend substitutes the absolute path in that stage’s run
directory. Outputs declared by the executable or delegated workflow are
available as references even when they have no downstream File connection.

A producer writes to its stage directory. Consumers read the run copy.
A permanent publication also remains at its configured destination. A generated
file can be shared directly among stages
on the same execution host. Use **Transfer** to copy it to a different path or
host. Use `{outputs.name}` in an executable’s declared `argv` to refer to an
output by port ID. The editor stores these references in the corresponding
[configuration value](../../schemas/workflow-contract-v1.md#elementary-values).

Validation checks required external inputs and verifies that the producer and
consumer relationships are acyclic. Inputs with a producer are checked before
their consumers run. A missing optional file is allowed. A required output
must be created even if the program exits with code zero. If it is missing,
the stage fails and stages depending on it are cancelled.

The default stage policy `always` runs the program. Set `run_policy` to
`if_missing` to reuse a successful stage with permanent outputs. The required
outputs must be readable and their SHA-256 digests must match the run record.
The stage fingerprint includes declared input contents, port and alias bindings,
effective parameters, programs, arguments and target settings. Runs with `rundir` outputs execute
every time. A permanent output with no matching record is preserved and a
new publication to its path fails unless its File explicitly enables `overwrite`.

For a multi-file result, set every output File of a stage to `workdir`
and give them the same relative `workdir_collection` (for example,
`virtual-human-cache/liver-grid`). The stage runs in a fresh
`{workdir}/<collection>/<run-id>/<stage-id>/`. The backend retains the
complete directory, including meshes referenced by a parameter deck, VTK
pieces and partitioned checkpoints. A successful `if_missing` match binds
consumers to the original generation after verifying its directory digest.
Older input variants remain reusable. A blank collection uses the ordinary
single-file publication and overwrite settings.

`replay` uses the saved execution plan and effective parameter documents from
a successful run. New runs record hashes of the executable, plugin, static inputs
and effective parameter files. Replay checks these before accepting a new run
and checks them again before each stage starts. Producers supply fresh values
and files to downstream stages. The original permanent-output policy applies.

`General.max_parallel_stages` limits concurrent stages across all environments in
one run. It defaults to 8. Choose 1 to 128 for a finite limit or 0 to admit
all ready stages. An environment can impose its own per-run limit using
`Hosts.<name>.max_parallel_stages`. Omit this setting or use 0 for no
additional limit. A managed service with a finite limit rejects a workflow
requesting unlimited concurrency. Dependencies, scheduler capacity and
MPI settings still apply. An `exclusive`
stage waits for other active stages in the workflow to finish and runs alone.
Status distinguishes the parallel limit, an exclusive stage and dependency waits.

A submitted run retains its request key and worker ownership in the run store.
After an interrupted exchange, a retry can launch a worker if execution was
never claimed. If a claimed worker dies, status records a terminal outcome on
the same run ID. It preserves completed stages and reports `worker_lost` for
unfinished stages. Locally supervised commands and SSH sessions receive
cancellation when their owner disappears. Slurm admissions record a unique job
name before submission so recovery can request cancellation even if the
submission reply was lost. Status includes a diagnostic if the scheduler
cannot confirm the cleanup request.

The output listing and artifact download use the per-run copy of each
declared result and verify its recorded checksum. Permanent copies in
`workdir` and `workflowdir` can change independently. A missing or altered
recorded result reports `artifact_changed`. Download continuations still
require the revision from the previous page.

## Export a Bash replay

After a successful run, use **Latest run → Export replay script** or save the script from the command line.

```sh
out=$(mktemp -d)
python backends/python/src/orchestrator --configuration "$profile" \
  export-run-bash "$run_id" > "$out/replay.sh"
bash -n "$out/replay.sh"
```

The Python backend records stage dispatches in `commands.jsonl` and saves resolved input files under `inputs/` in the private run directory. The optional `export_run_bash` operation reads this recording by run ID. It needs no current graph. Older runs without a recording, incomplete recordings and scripts over 8 MiB cannot be exported. The HTTP demo bridge and managed profiles keep this operation disabled.

The syntax check does not execute the script. Review it before sharing or executing it. It embeds generated files, explicit environment assignments, command arguments and host paths, which can contain sensitive data. It requires the same programs, external files, SSH access and cached outputs. A command that writes to a fixed path can still change existing files.

Run `bash "$out/replay.sh"` to execute stages sequentially in fresh directories under the original run roots. The printed `Replay directory ID` identifies the new directories. It is not a Coral run ID. Slurm submissions wait for completion. Cache hits reuse their recorded paths. Generated files and scalar arguments keep the recorded values. Bash does not repeat Coral's validation, scheduling, permanent output publication or run tracking. Use **Replay latest run** to have Coral check the inputs and propagate newly computed scalar values.

See [the MCP example](../../tools/workflow-mcp/README.md#export-commands-from-a-successful-run) for export by ID and [the thermal example](examples/thermal-dashboard/README.md#compare-a-bash-replay) for a file comparison.

## Transfer files

Connect **LocalFile** or **RemoteFile** to the **Source file** port of a
**Transfer** node. Connect the **Destination file** port to another
**LocalFile** or **RemoteFile**. For example, a Slurm stage can produce a
`RemoteFile` in its run directory, and a transfer can copy it to a
`LocalFile` in `workdir` for later use.

Copies on the same machine use `cp` when both endpoints are local or share
one SSH connection. Copies between local and remote use `scp`. Between
different SSH connections the orchestrator streams
directly from the source connection into the destination connection through
a pipe, without staging a local file. Each connection uses its configured
port, user, identity and verified host key. The stream passes through the
orchestrator, so the remote hosts need no SSH access to each other. Transfers
run independently of the scheduler used by the producing stage. A destination is checked and published like any other
stage output. A permanent destination is protected by default. Enable `overwrite`
on the destination File to allow replacement. Set the transfer's `run_policy` to `if_missing` to reuse a valid permanent copy.

## Tests

Run the integration tests from the repository root in the Python environment
above. The shared conformance test also uses Node.js and the mock dependencies.

```bash
npm ci --ignore-scripts
PYTHONPATH=backends/python/src python -m unittest discover -s backends/python/tests -v
```

## Contract review

The profile in [examples/immersx.config.json](examples/immersx.config.json)
publishes ImmersX as a scoped CORAL node. Local and remote variants can opt
into the same overload family when their declared interfaces are compatible.
Child registries remain scoped to the concrete variant.

Use stable port IDs in [canonical workflows](../../schemas/workflow-contract-v1.md).
The delegated backend resolves its own native argument positions.
The [mesh and field example](examples/mesh_scene/README.md) uses coral-cpp to
create a disk, Python to populate a point field and Coral Visualizer to open the VTU file.
The [circulation CLI example](examples/circulation/README.md)
generates a native adapter network.

### Workflow locations

Use the top-level `workflow_locations` section to publish collections
that users can browse through the service. Each entry needs a `target`
naming an execution environment. Set an optional `label`, `directory`
(absolute path) and `writable` (default `false`). Omitting `directory`
uses the target's `workflowdir`. Setting `workflowdir` alone publishes no
collection. For example, this fragment publishes a read-only collection.

```json
{
  "workflow_locations": {
    "examples": { "target": "local", "label": "Examples" }
  }
}
```

Collection IDs are unique across the profile. The directory must already exist. Collections
contain top-level regular JSON files up to 4 MiB. Writes use a content revision
and atomically publish a complete file within the collection. For an SSH
collection the backend stages the payload with SCP and checks the expected
revision on the host before publishing it. A conflict preserves the stored
file. The desktop reuses the returned revision on the next save.

`{workflowdir}` refers to the execution host's default workflow directory.
The backend also expands `{workdir}` and `{rundir}` in
arguments, runtime parameters and nested CORAL string values. A parameter
source that must be read during validation can use `{workdir}` or
`{workflowdir}`. File nodes accept these names in `location`, or as a leading
placeholder in `path` such as `{workflowdir}/input.json`.

### Hosts and Executables

**Execution environments** (`Hosts`) describes where programs run. Each
entry has a `connection` of `Local` or `SSH` and an absolute `root` on the
execution machine. For SSH, set `address` and any required `ssh` options.
For local execution omit both fields.

`General.runs_directory` holds the orchestrator's own records on the
machine running the orchestrator. Each execution environment separately
stores stage files in `rundir/<run_id>/<qualified_id>`. Choose a local
stage directory distinct from the records directory. The environment
derives the following defaults from `root`. Override individual paths
under `Hosts.<name>.directories`.

| Field                 | Default             | Purpose                                                         |
| --------------------- | ------------------- | --------------------------------------------------------------- |
| `workdir`             | `<root>/work`       | Permanent inputs and published outputs.                         |
| `rundir`              | `<root>/runs`       | Per-stage files.                                                |
| `workflowdir`         | `<root>/workflows`  | Default path for workflows and the `{workflowdir}` placeholder. |
| `parameter_directory` | `<root>/parameters` | Additional directory for parameter files.                       |
| `visualizer_root`     | `<root>`            | Subtree shared with the viewer.                                 |

The service reports a relative viewing path for artifacts inside the
`visualizer_root` subtree. Set `Hosts.<host>.visualizer_url` to an HTTP(S)
base URL such as `https://viewer.example/coral/` to publish a portable
`viewer_url`. The desktop opens `GET /coral/api/open?file=<encoded-relative-path>`;
the viewer reads the selected PVD or PVTU and its pieces from the shared subtree.
Use a base URL without credentials, query or fragment. The desktop needs network
access to that viewer.

Set `mpi.launcher` on the execution environment for MPI programs. The
default is `mpirun` for direct execution or `srun` for Slurm. Set
`mpi.mpi_processes` for the environment's default rank count.

Define named `slurm_profiles` on the environment, each with optional
`nodes`, `partition` and `time_limit`. Select one by name in a program's
`slurm_profile`. Omitting the selection runs the program directly.
When available, choose a profile or `none` on the instance. Serial
stages request one node. Parallel stages use at most one node per rank.
See [remote setup](../../docs/remote-setup.md).

### Edit existing CORAL parameter files

The read-only `resolve_files` operation previews unsaved graph edits. The Python
adapter interprets connected File configuration and the stage's port declarations.
It resolves a connected template on its File owner's host and directory, parses it
as PRM, JSON or YAML, and returns inherited fields. An upstream-produced template
becomes available at execution. For CORAL it returns token choices and aliases,
including fixed outputs and input-directory references. Desktop clients pass the
configuration digest on every request. See the [protocol contract](../../schemas/workflow-contract-v1.md#connected-file-previews).

The optional `read_parameters` and `write_parameters` operations exchange a JSON parameter tree and revision. The Python adapter resolves the resource ID within its configured target, parses PRM and JSON, and preserves unrelated members of wrapped CORAL requests. The client sends its expected revision on save.

The orchestrator publishes editor descriptors for its parameter trees.
Stage preflight checks connection minima and execution-condition support on imported workflows as well as interactively authored ones.
Within a run, active stages on the same SSH target share a Slurm queue observation per poll interval. After a job leaves the queue the worker reads its exit status and falls back to accounting if necessary.
