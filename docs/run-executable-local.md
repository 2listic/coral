# Run a local program with two file ports

Use the bundled [Node.js orchestrator](../backends/node/README.md) to copy one file with
`/bin/cp` on Linux or macOS. This checks argument expansion, input discovery
and output collection before you introduce your solver.

## Register the program

Create writable folders.

```sh
mkdir -p "$HOME/coral-test/work" "$HOME/coral-test/runs" "$HOME/coral-test/records"
printf 'case 01\n' > "$HOME/coral-test/work/input.txt"
```

Save the following as `copy.source.json`. Replace `/home/alex` with your
absolute home path throughout. Use the actual path to `cp` on your machine.

```json
{
  "General": {
    "runs_directory": "/home/alex/coral-test/records"
  },
  "Hosts": {
    "local": {
      "connection": "Local",
      "root": "/home/alex/coral-test"
    }
  },
  "Default node settings": {
    "Parameters": { "Parameters": { "target": "local" } }
  },
  "Executables": {
    "Copy": {
      "kind": "General executable",
      "node_id": "copy",
      "display_name": "Copy",
      "target": "local",
      "binary": "/bin/cp",
      "inputs": {
        "source": {
          "type": "file"
        }
      },
      "outputs": {
        "copy": {
          "type": "file",
          "path": "copy.txt"
        }
      },
      "argv": ["{inputs.source}", "{outputs.copy}"]
    }
  }
}
```

```sh
backend=/usr/lib/coral/resources/node-backend/bin/coral-backend
# macOS: backend=/Applications/Coral.app/Contents/Resources/node-backend/bin/coral-backend
# Source checkout: backend=backends/node/bin/coral-backend
"$backend" compile-profile copy.source.json > copy.config.json
```

The environment uses `<root>/work` for permanent files and `<root>/runs` for
individual stages. The orchestrator keeps its own records under
`General.runs_directory`. The **Programs** section uses the key
`Executables`. A `binary` can also be a PATH command such as `cp` or a path
such as `local/bin/cp` relative to the environment root.

In **Settings → Frontend Settings**, select **Local command**, set
**Backend command** to `builtin:node` and choose `copy.config.json` as the backend
configuration file. Save and find **Copy** in the palette.

## Check the result

1. Place **Copy** and two **LocalFile** nodes. In the first File's gear, set `path` to `input.txt`, location to `workdir` and enable `input_file`. Connect **Read by** to `source`.
2. On the second File, set `path` to `copy.txt`, location to `rundir` and enable `output_file`. Connect `copy` to **Produced by**.
3. Choose **Validate**, then **Run**. Under **Latest run → View latest outputs**, check that `copy.txt` contains `case 01`. A second run gets its own stage directory.

## Substitute a solver

Declare arguments in the order the program expects, with one entry per
argument. For a solver that accepts a parameter filename, declare an input
named `settings` and pass `{inputs.settings}`. Connect **Parameters → LocalFile
→ solver** to generate that file, or supply an existing file directly.
Template generation on a missing file is specific to some programs.

Continue with [file parameters](parameter-files-in-runs.md) or
[repeat the copy over SSH](run-executable-remote.md).
