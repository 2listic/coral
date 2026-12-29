---
title: Glossary
description: The terms used by the platform, runtime and execution guides.
---

| Term                  | Meaning                                                                                                                                                              |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Artifact              | A file or result exposed by a stage for a selected run.                                                                                                              |
| Backend               | A service that publishes the available workflow operations and registry. The Coral execution backend is one implementation.                                          |
| Backend profile       | Configuration of an installation, such as a set of targets and how to launch them.                                                                                   |
| Collection            | A workflow service location from which a user can list or open workflow documents and sometimes write them.                                                          |
| Dashboard             | A saved operator view that exposes selected inputs, run actions and results.                                                                                         |
| Delegated workflow    | A child graph whose execution is handled by a target, possibly with its own registry and runtime.                                                                    |
| Execution environment | A local or SSH entry in `Hosts` with its own root directory, variables and scheduling settings.                                                                      |
| File node             | A workflow binding describing where data lives and its relationship to producers and consumers.                                                                      |
| Group                 | A graph container with a child canvas and explicitly exposed endpoints.                                                                                              |
| Named port            | A stable input or output identity in a node's interface. Its visible label can differ from its ID.                                                                   |
| Plugin                | A library or package that makes runtime types and operations available for registration.                                                                             |
| Program               | An entry in `Executables` that runs a command, interprets a script or delegates a workflow.                                                                          |
| Project               | A stored document managed by Coral Remote Server with project-level permissions.                                                                                     |
| Registry              | A set of available node types and interfaces reported by a workflow service or runtime.                                                                              |
| Run ID                | The service identifier for a submitted workflow and its record. A single run can have several Slurm job IDs.                                                         |
| Scratch directory     | A working area on the cluster. Files may expire under site policy. Check which hosts share it.                                                                       |
| Stage                 | An executable step in a workflow, such as a program launch, parameter file generator, or runtime graph.                                                              |
| Target                | In a program or workflow location, `target` names an execution environment. A File node can select a program by its file target ID or infer it from the connections. |
| Workflow              | A document that describes operations, bindings, connections, settings and optional child workflows or dashboard views.                                               |
