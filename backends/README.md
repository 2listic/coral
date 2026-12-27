# Workflow backends

Select a backend directory in **Settings → Frontend Settings**. Each
directory has a `bin/coral-backend` launcher for Linux and macOS.

| Directory                            | Purpose                                                                     |
| ------------------------------------ | --------------------------------------------------------------------------- |
| [python](python/README.md)           | Run executables and delegated workflows locally, over SSH or through Slurm. |
| [node](node/README.md)               | Run the same workflows and profiles using the Node.js orchestrator.         |
| [mock](mock/README.md)               | Simulate runs for tests and the browser demo.                               |
| [conformance](conformance/README.md) | Exercise the same public exchanges against each service.                    |

Keep implementation code, examples and implementation-specific tests with
the backend. Add a profile to the shared suite to test a new implementation.
The [workflow contract](../schemas/workflow-contract-v1.md) defines the
messages. The [desktop integration guide](../docs/backend-integration.md)
describes discovery and backend selection.
