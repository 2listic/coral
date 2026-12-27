# Connect stages across machines

Build one workflow in the graph editor. The Python orchestrator schedules
each stage when its dependencies are satisfied.

1. Choose a solver and a post-processor registered on the same cluster. Connect the solver's declared output to **Produced by** on a **RemoteFile**. Select `rundir` and enable both input and output roles.
2. Connect **Read by** to the post-processor. Have it produce a small report such as `summary.csv`. Connect that output to a second **RemoteFile** with both roles.
3. For a local copy, connect the report to **Transfer → Source file**. Connect **Destination file** to a **LocalFile** marked as an output. Choose a writable local target and a new filename in `workdir`.
4. Save, validate and run. Follow the stage log and compare the local CSV to the remote report. The full solver dataset stays on the cluster.

Use a dependency port to impose ordering when stages exchange no data.
Independent branches can run concurrently within the backend's limits.

[Scientific computing walkthrough](../site/src/content/docs/manual/backend/scientific-computing.md) · [File handoffs](parameter-files-in-runs.md) · [Python backend reference](../backends/python/README.md)
