---
title: Try Coral in a browser
description: Run a simulated workflow, inspect a saved file offline or connect a v1 backend.
---

## Run the simulated example

Open the [live demo](/demo/) with **Browser mock**. Choose **Examples →
Generate samples**. Drag each output to empty canvas space. Create a
**Double** for **Sample mean** and an **Integer** for **Sample count**.

Open **Dashboard editor** and drag the two exposed outputs into **Sample
statistics**. Switch to **Dashboard** and choose **Start run**. Look for
a mean of 0.5 and a count of 5. Removing a connected output node from the
graph also removes its readout.

In **Sample analysis**, move the threshold and run twice. Compare the sample
statistics. The map and CSV show a prepared thermal scan and remain the same.
To compute them from a new file, follow the [thermal inspection exercise](/manual/backend/thermal-dashboard/).

The **ImmersX Coupled Poisson** mock exercise checks graph structure only.
For a real solver, use the [ImmersX tutorial cluster](/platform/guides/tutorial-stack/).

## Inspect a workflow before activating it

Use **Inspect offline** to read the graph with its saved port signatures.
**Import Graph** also opens a workflow with embedded settings offline.
Reading a file from a backend collection still contacts that service.
Review the paths, programs and profile before choosing **Activate workflow**.
Discovery can run registration commands. Saving during inspection downloads
a local copy. Activate before updating a file in the backend collection.

## Connect a real service

With a local v1 backend, run `tools/coral-serve/coral-serve --backend DIR`.
Open the link printed by the server, check the loopback port and choose
**Connect**. A paired page has the same access as a direct client of that
backend. See [Serve a local backend over HTTP](/platform/reference/backend-integration/#serve-a-local-backend-over-http).

- **On this computer**, follow the [Docker Compose exercise](/manual/backend/profiles/#run-the-python-backend-with-docker-compose). Use the link printed by the bridge and confirm the loopback destination before connecting.
- **On another machine**, select **Settings → Frontend Settings → Remote HTTPS backend**, enter the HTTPS exchange URL and session token supplied by the operator and choose **Connect**. Files and commands resolve on the backend's hosts.

Save your work before switching services. For local orchestration of a
remote cluster, use [Coral Desktop with the Python orchestrator](/manual/backend/scientific-computing/).
