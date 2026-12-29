# C++ integration through the workflow service

The [integration job](../../../.github/workflows/conformance.yml) checks out
[coral-cpp](https://github.com/2listic/coral-cpp) separately. When a pull
request changes the submodule, the job tests the proposed commit. Otherwise
it tracks upstream `main`, including on pushes to Coral's `main` and manual
runs. It builds the SDK, the deal.II
plugin and the external test plugin from that checkout. To reproduce it,
start at the Coral root with a Python environment, Node 22 and these
paths to the installed SDK and the compiled external plugin on Linux.
The runtime must support `exchange` with a v1 named-port registry.

```sh
export PYTHON="$(command -v python3)"
"$PYTHON" -m pip install -r backends/python/requirements.txt
npm ci --ignore-scripts
npm run build:mcp
export CORAL_CPP_BINARY="$PWD/sdk/bin/Debug/coral-cpp"
export CORAL_DEALII_PLUGIN="$PWD/sdk/lib/Debug/libcoral_backend_dealii.so"
export CORAL_CONTRACT_PLUGIN="$PWD/build-contract/libcontract.so"
npm run test:conformance:cpp
```

[Ports](ports.cjs) tests typed edges against both installed plugins using
a temporary profile. It checks the registry, submits a workflow, reconnects
to its status and tries missing and incompatible providers. The shared
[delegated adapter suite](../adapters/adapters.cjs) also runs on deal.II.

## Test discovery and execution through MCP

[The MCP test](mcp.cjs) creates a temporary profile with a single local executable,
a CLI transport and the plugin path in `environment.CORAL_PLUGIN`. The standard Coral server reads the registry
through the orchestrator. There is no separate C++ MCP server or
per-operation tool registration.

1. `describe_node` returns the delegated stage's `child_scope`.
   `search_nodes` lists operations in that scope. Abstract types and
   output-only types remain available for type checking.
2. `add_workflow_node` inserts the stage. Its instance ID supplies the
   editing `path`. Use the type scope for discovery and the instance
   path for editing.
3. `connect_workflow_ports` links the literal 7 to an input with local
   fallback 11. The connected value enters `math.scale` with factor 3.
   The product feeds both `twice` and `math.apply`. The latter reads
   a multiplier constructed with factor 2. Each path ends at its own
   `check` node.
4. `validate_workflow`, `submit_workflow` and `inspect_workflow_run`
   verify execution. A successful check requires 7 × 3 × 2 = 42.
   Using the fallback would produce 11 × 3 × 2 = 66.

For a new application, first identify its entry point, inputs, outputs
and a small reproducible reference run. Register wrappers around the
actual operations, build the plugin, configure the target and use this
same discovery sequence. Replace the numerical assertion with a comparison
against the reference output, including tolerances where appropriate.
This procedure still requires a C++ adapter and a configured executable.
