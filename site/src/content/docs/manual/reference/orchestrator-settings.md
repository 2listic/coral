---
title: Coral orchestrator settings reference
---

This inventory comes from the Python orchestrator configuration schema and describes the compiled ParameterTree. See [Configure the Coral backend](/manual/backend/profiles/) for the concise source format and [SSH, Slurm and MPI](/manual/backend/remote-and-hpc/) for path ownership.

Required marks structural requirements in the named section. The orchestrator also checks cross-field and runtime conditions, including host and port references. Discovery publishes the applicable schema and the configuration editor displays field help.

## Root

| Setting                  | Required | Meaning                                                                                                        |
| ------------------------ | -------- | -------------------------------------------------------------------------------------------------------------- |
| `runs_directory`         | Yes      | Absolute directory on the orchestrator machine for run records and logs.                                       |
| `max_parallel_stages`    | —        | Maximum number of ready workflow stages the orchestrator can run at once. MPI ranks are configured separately. |
| `json_selection_choices` | —        | JSON array of allowed values reported by the JSON selection reader.                                            |
| `Hosts`                  | Yes      | Named execution hosts and their file locations, SSH, scheduler and MPI settings.                               |
| `Executables`            | Yes      | Programs available as nodes, with a host, command and graph interface.                                         |
| `Parameters`             | —        | Named generators that write solver settings in JSON, PRM or YAML.                                              |

## host

| Setting               | Required | Meaning                                                                                   |
| --------------------- | -------- | ----------------------------------------------------------------------------------------- |
| `display_name`        | —        | Host label in the node palette. Leave empty to use the host entry name.                   |
| `address`             | —        | SSH hostname or address. Leave empty for direct local execution.                          |
| `workdir`             | Yes      | Absolute directory on this host for persistent workflow inputs and published outputs.     |
| `rundir`              | Yes      | Absolute directory on this host for stage files, organized by run and node.               |
| `workflowdir`         | —        | Default workflow collection directory on this host and value of {workflowdir}.            |
| `parameter_directory` | —        | Additional directory on this host where declared parameter resources may be opened.       |
| `visualizer_root`     | —        | Host directory shared with the visualizer. Files under it can be opened by relative path. |
| `visualizer_url`      | —        | HTTP(S) base URL of the visualizer for this host. Requires visualizer_root.               |
| `scheduler`           | —        | Use none for direct execution or slurm for scheduled batch jobs.                          |
| `ssh`                 | —        | Connection parameters for an SSH host.                                                    |
| `mpi`                 | —        | Host defaults for launching stages with multiple ranks.                                   |
| `slurm`               | —        | Allocation defaults for this host when scheduler is slurm.                                |
| `workflow_locations`  | —        | Named workflow collections available for browsing, opening and optionally saving.         |

## ssh

| Setting            | Required | Meaning                                                                |
| ------------------ | -------- | ---------------------------------------------------------------------- |
| `user`             | —        | Account used to connect to the SSH host.                               |
| `port`             | —        | TCP port of the SSH service.                                           |
| `identity_file`    | —        | Absolute path on the orchestrator machine to the SSH identity file.    |
| `known_hosts_file` | —        | Absolute path on the orchestrator machine to the SSH known-hosts file. |

## mpi

| Setting      | Required | Meaning                                                                                           |
| ------------ | -------- | ------------------------------------------------------------------------------------------------- |
| `launcher`   | —        | Launcher command on the host. Defaults to mpirun for direct execution and srun under Slurm.       |
| `coral_mode` | —        | Use backend to launch CORAL under MPI, or application to let CORAL start MPI for its application. |

## slurm

| Setting      | Required | Meaning                                                               |
| ------------ | -------- | --------------------------------------------------------------------- |
| `nodes`      | —        | Maximum number of Slurm compute nodes requested for a parallel stage. |
| `partition`  | —        | Slurm partition to request for jobs on this host.                     |
| `time_limit` | —        | Slurm wall-clock limit, such as 01:00:00.                             |

## workflowLocation

| Setting     | Required | Meaning                                                                                      |
| ----------- | -------- | -------------------------------------------------------------------------------------------- |
| `directory` | —        | Absolute directory on this host containing workflow files. Defaults to the host workflowdir. |
| `label`     | —        | Name shown for this collection in the workflow picker.                                       |
| `writable`  | —        | Allow saving and updating workflows in this collection. The default is read-only.            |

## parameterGenerator

| Setting            | Required | Meaning                                                                                             |
| ------------------ | -------- | --------------------------------------------------------------------------------------------------- |
| `target`           | —        | Name of the configured host where this generator writes its output.                                 |
| `template`         | —        | Absolute path on the target to a JSON, PRM or YAML template. Leave empty for a blank configuration. |
| `filename`         | —        | Name and format of the file produced by the generator, such as simulation.yaml.                     |
| `dependency_ports` | —        | Publish After and Completed ports to express ordering without passing data.                         |

## executable

| Setting               | Required | Meaning                                                                                                                     |
| --------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------- |
| `target`              | Yes      | Execution host configured in the Hosts section.                                                                             |
| `binary`              | Yes      | Absolute path on the selected host to the executable. A coral-python target also accepts a command on PATH.                 |
| `python_plugins`      | —        | Comma-separated coral-python plugin names for -p, for example math,string. Omit the native plugin library and MPI settings. |
| `node_id`             | Yes      | Stable registry identifier for the node. Keep it unchanged when renaming the entry.                                         |
| `file_target_id`      | —        | Alternate stable name by which File nodes can select this target.                                                           |
| `display_name`        | —        | Name shown for this executable in the palette.                                                                              |
| `palette_section`     | —        | Top-level palette section for this node.                                                                                    |
| `palette_subsection`  | —        | Palette subgroup, overriding the host label used by default.                                                                |
| `class_name`          | —        | Class used to organize this executable in the registry and palette.                                                         |
| `overload_group`      | —        | Name of the overload family containing this implementation.                                                                 |
| `variant_name`        | —        | Label shown for this implementation within its overload family.                                                             |
| `plugin`              | —        | Absolute path to the CORAL plugin on the selected host.                                                                     |
| `plugin_id`           | —        | Logical plugin identity reported for the executable scope.                                                                  |
| `mpi_enabled`         | —        | Enable MPI by default for new instances of this executable.                                                                 |
| `mpi_processes`       | —        | Default number of MPI ranks requested for this executable.                                                                  |
| `allow_exclusive`     | —        | Allow an instance to request exclusive execution on its target.                                                             |
| `dependency_ports`    | —        | Publish After and Completed ports to express ordering without passing data.                                                 |
| `script_directory`    | —        | Absolute directory on the target containing scripts that this executable can run.                                           |
| `argv`                | —        | Ordered arguments numbered consecutively from zero, one string per argument.                                                |
| `environment`         | —        | Environment variables passed to the executable and its MPI launcher.                                                        |
| `instance_file_ports` | —        | Allow each instance to declare its own file inputs and outputs.                                                             |
| `instance_argv`       | —        | Allow each instance to replace the entire default argument list.                                                            |
| `inputs`              | —        | Typed file and scalar inputs declared by this executable.                                                                   |
| `outputs`             | —        | Typed file and scalar results reported by this executable.                                                                  |
| `config`              | —        | Default nested settings editable in the instance configuration.                                                             |

## port

| Setting   | Required | Meaning                                                                      |
| --------- | -------- | ---------------------------------------------------------------------------- |
| `type`    | Yes      | Type of data accepted or produced by this port.                              |
| `path`    | —        | Path of a file produced by this output, relative to the stage run directory. |
| `choices` | —        | JSON array of allowed strings for a selection port.                          |
| `from`    | —        | Location of the JSON value returned by a scalar output.                      |
