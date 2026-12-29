# Run the same program over SSH

Start with the [local copy test](run-executable-local.md) and a host that
permits short direct jobs. On a cluster that requires allocation, use
[Slurm](remote-setup.md) even for a test.

1. From the orchestrator machine, verify the host key and sign in with the intended account. On the host, create writable `work` and `runs` directories. Put `input.txt` under `work` and check the absolute path to `cp`.
2. Duplicate `copy.source.json`. Keep `General.runs_directory` on the orchestrator. Replace the value of `Hosts` with the following object, changing the example values.

```json
{
  "lab": {
    "connection": "SSH",
    "root": "/scratch/alex",
    "address": "lab.example.org",
    "ssh": { "user": "alex", "port": "22" }
  }
}
```

3. Set `Executables.Copy.target` to `lab` and `binary` to the remote program path. Set `Default node settings.Parameters.Parameters.target` to `lab` as well. Keep the ports and `argv`. Compile to a new file and select it in **Frontend Settings**. The desktop still starts the local orchestrator.
4. Build the copy graph with **RemoteFile** nodes in place of **LocalFile**. Choose the remote target, keep the same relative paths and file roles, validate and run. Check `copy.txt` under the remote stage's run directory.

For a file that starts on the laptop, retain the original local environment alongside `lab` and add **LocalFile → Transfer → RemoteFile**
and enable both roles on the intermediate file. Reuse an existing remote input
directly when repeating the computation. See [multi-stage workflows](run-pipelines.md).
