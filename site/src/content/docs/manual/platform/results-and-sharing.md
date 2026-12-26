---
title: Use results and share work
description: Retrieve artifacts, open data in Visualizer and prepare reproducible handoffs.
---

## Retrieve and inspect outputs

A service can publish scalar outputs, logs and files from different stages. Open **Latest run → View latest outputs**, or select the producing stage's widget in **Dashboard**. Check the run ID, producing node and filename. Download the data when you need to use it in another application. Some previews can only read artifacts exposed by the active service.

For VTK data, use the dataset action in Coral if the service supplies a viewer link or the app has a configured Coral Visualizer with access to the data. A file path on your workstation can differ from its location in the viewer. For collection formats such as PVD or PVTU, preserve the referenced files and their relative paths. For a ParaView state, check the capabilities of the installed viewer version and keep the datasets beside the state as required by that workflow.

## Package a reproducible handoff

For a result that someone else must reproduce, retain the workflow and child files, a description of the backend profile, software and plugin versions, input data or checksums, and the command or dashboard settings. Keep the successful run ID, effective parameter files, logs, derived files and a check the recipient can repeat.

When using Remote Server, sign in, save or load the project and verify read or write sharing using a second account. A project, a workflow collection and a directory of run artifacts serve different purposes. Check access to any separate inputs or outputs you reference before asking a collaborator to run the same graph.

Follow the [Visualizer guide](/manual/components/visualizer/) to inspect datasets and the [Remote Server guide](/manual/components/remote-server/) to manage shared projects.
