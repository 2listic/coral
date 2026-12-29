---
title: Coral orchestrator settings reference
---

This inventory comes from the Python orchestrator configuration schema and describes the compiled ParameterTree. See [Configure the Coral backend](/manual/backend/profiles/) for the concise source format and [SSH, Slurm and MPI](/manual/backend/remote-and-hpc/) for path ownership.

Required marks structural requirements in the named section. The orchestrator also checks cross-field and runtime conditions, including host and port references. Discovery publishes the applicable schema and the configuration editor displays field help.

## Root

| Setting                 | Required | Meaning                                                                                                |
| ----------------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| `General`               | Yes      | Storage for orchestrator records and concurrency across execution environments.                        |
| `Hosts`                 | Yes      | Local and SSH execution environments with independent directories, MPI defaults and scheduling limits. |
| `workflow_locations`    | —        | Named workflow collections available for browsing, opening and optionally saving.                      |
| `Executables`           | Yes      | Programs available as nodes, with a host, command and graph interface.                                 |
| `Default node settings` | —        | Defaults for built-in nodes. Individual node settings take precedence.                                 |

## General

| Setting               | Required | Meaning                                                                                                                                                                 |
| --------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `runs_directory`      | Yes      | Directory on the orchestrator machine for run records and logs. Local files without a host use its files subdirectory. Each host has a separate rundir for stage files. |
| `max_parallel_stages` | —        | Maximum concurrent stages per run across all hosts. Use 0 for no limit. The default is 8. MPI ranks are configured separately.                                          |

## Directory overrides

| Setting               | Required | Meaning                                     |
| --------------------- | -------- | ------------------------------------------- |
| `workdir`             | —        | Absolute path overriding {root}/work.       |
| `rundir`              | —        | Absolute path overriding {root}/runs.       |
| `workflowdir`         | —        | Absolute path overriding {root}/workflows.  |
| `parameter_directory` | —        | Absolute path overriding {root}/parameters. |
| `visualizer_root`     | —        | Absolute path overriding {root}.            |

## Default node settings

| Setting           | Required | Meaning                                                                 |
| ----------------- | -------- | ----------------------------------------------------------------------- |
| `Parameters`      | —        | Named generators that write solver settings in JSON, PRM or YAML.       |
| `Read JSON field` | —        | JSON Pointer for all variants and allowed values for selection results. |
| `LocalFile`       | —        | Defaults for LocalFile nodes.                                           |
| `RemoteFile`      | —        | Defaults for RemoteFile nodes.                                          |
| `Transfer`        | —        | Default run policy for file transfers.                                  |
| `Selection`       | —        | Choices for new Selection nodes.                                        |
| `bool`            | —        | Initial value and expression for bool nodes.                            |
| `int`             | —        | Initial value and expression for int nodes.                             |
| `unsigned int`    | —        | Initial value and expression for unsigned int nodes.                    |
| `double`          | —        | Initial value and expression for double nodes.                          |
| `string`          | —        | Initial value and expression for string nodes.                          |

## Read JSON field

| Setting             | Required | Meaning                                                                          |
| ------------------- | -------- | -------------------------------------------------------------------------------- |
| `pointer`           | —        | JSON Pointer for all reader variants. Leave empty to read the whole document.    |
| `selection_choices` | —        | Allowed values for the selection reader. A node instance can override this list. |
| `enabled`           | —        | Show this node in the palette. Existing workflows can still run.                 |
| `presets`           | —        | Named variants in this palette family. Omitted values inherit the node defaults. |

## Selection

| Setting   | Required | Meaning                                                                          |
| --------- | -------- | -------------------------------------------------------------------------------- |
| `choices` | —        | JSON array of distinct strings. The first is selected initially.                 |
| `enabled` | —        | Show this node in the palette. Existing workflows can still run.                 |
| `presets` | —        | Named variants in this palette family. Omitted values inherit the node defaults. |

## Transfer

| Setting      | Required | Meaning                                                                          |
| ------------ | -------- | -------------------------------------------------------------------------------- |
| `run_policy` | —        | Reuse matching permanent outputs with if_missing.                                |
| `enabled`    | —        | Show this node in the palette. Existing workflows can still run.                 |
| `presets`    | —        | Named variants in this palette family. Omitted values inherit the node defaults. |

## fileDefaults

| Setting              | Required | Meaning                                                                          |
| -------------------- | -------- | -------------------------------------------------------------------------------- |
| `path`               | —        | Path relative to the selected directory.                                         |
| `input_file`         | —        | The file is read by a stage.                                                     |
| `output_file`        | —        | The file is written by a stage.                                                  |
| `optional`           | —        | Allow the file to be absent.                                                     |
| `workdir_collection` | —        | Subdirectory for reusable generations of outputs.                                |
| `overwrite`          | —        | Replace existing files when publishing to a persistent directory.                |
| `location`           | —        | File lifetime and root directory.                                                |
| `target`             | —        | File target name or auto to infer it from connections.                           |
| `enabled`            | —        | Show this node in the palette. Existing workflows can still run.                 |
| `presets`            | —        | Named variants in this palette family. Omitted values inherit the node defaults. |

## literalDefaults

| Setting         | Required | Meaning                                                                          |
| --------------- | -------- | -------------------------------------------------------------------------------- |
| `initial_value` | —        | Value used when the input is disconnected.                                       |
| `output_value`  | —        | Expression used to compute the typed output.                                     |
| `enabled`       | —        | Show this node in the palette. Existing workflows can still run.                 |
| `units`         | —        | Unit shown in the value help.                                                    |
| `description`   | —        | Explain what the value represents.                                               |
| `minimum`       | —        | Inclusive lower bound for numeric values.                                        |
| `maximum`       | —        | Inclusive upper bound for numeric values.                                        |
| `presets`       | —        | Named variants in this palette family. Omitted values inherit the node defaults. |

## host

| Setting               | Required | Meaning                                                                                  |
| --------------------- | -------- | ---------------------------------------------------------------------------------------- |
| `connection`          | Yes      | Run locally or over SSH.                                                                 |
| `root`                | Yes      | Base for work, runs, workflows, parameters and relative program paths.                   |
| `display_name`        | —        | Host label in the node palette. Leave empty to use the host entry name.                  |
| `address`             | —        | SSH hostname or address. Leave empty for direct local execution.                         |
| `visualizer_url`      | —        | HTTP(S) base URL of the visualizer for this environment.                                 |
| `ssh`                 | —        | Connection parameters for an SSH host.                                                   |
| `mpi`                 | —        | Host defaults for launching stages with multiple ranks.                                  |
| `directories`         | —        | Override individual paths derived from the root directory.                               |
| `environment`         | —        | Environment variables passed to the executable and its MPI launcher.                     |
| `max_parallel_stages` | —        | Additional limit for this environment per run. Omit or set to 0 for no additional limit. |
| `slurm_profiles`      | —        | Named allocations available to this environment.                                         |

## ssh

| Setting            | Required | Meaning                                                                |
| ------------------ | -------- | ---------------------------------------------------------------------- |
| `user`             | —        | Account used to connect to the SSH host.                               |
| `port`             | —        | TCP port of the SSH service.                                           |
| `identity_file`    | —        | Absolute path on the orchestrator machine to the SSH identity file.    |
| `known_hosts_file` | —        | Absolute path on the orchestrator machine to the SSH known-hosts file. |

## mpi

| Setting         | Required | Meaning                                                                                     |
| --------------- | -------- | ------------------------------------------------------------------------------------------- |
| `launcher`      | —        | Launcher command on the host. Defaults to mpirun for direct execution and srun under Slurm. |
| `mpi_processes` | —        | Default MPI rank count for programs.                                                        |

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
| `target`    | Yes      | Default execution environment.                                                               |

## parameterGenerator

| Setting            | Required | Meaning                                                                                                                                              |
| ------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `target`           | —        | Name of the configured host where this generator writes its output.                                                                                  |
| `template`         | —        | Absolute path to a JSON, PRM or YAML template on the execution environment. Leave empty to expose the Template input.                                |
| `schema`           | —        | Absolute path to a JSON Schema Draft 2020-12 file on the execution environment for JSON or YAML output. Leave empty to expose the JSON Schema input. |
| `filename`         | —        | Name and format of the file produced by the generator, such as simulation.yaml.                                                                      |
| `run_policy`       | —        | Run always or reuse matching outputs with if_missing.                                                                                                |
| `dependency_ports` | —        | Publish After and Completed ports to express ordering without passing data.                                                                          |
| `enabled`          | —        | Show this node in the palette. Existing workflows can still run.                                                                                     |

## executable

| Setting               | Required | Meaning                                                                                        |
| --------------------- | -------- | ---------------------------------------------------------------------------------------------- |
| `kind`                | Yes      | Choose what this program runs.                                                                 |
| `target`              | Yes      | Default execution environment.                                                                 |
| `binary`              | —        | Command on PATH, absolute path, or path relative to the environment root.                      |
| `node_id`             | —        | Stable registry ID. Defaults to the program key.                                               |
| `file_target_id`      | —        | Alternate stable name by which File nodes can select this target.                              |
| `display_name`        | —        | Name shown for this executable in the palette.                                                 |
| `palette_section`     | —        | Top-level palette section for this node.                                                       |
| `palette_subsection`  | —        | Palette subgroup, overriding the host label used by default.                                   |
| `class_name`          | —        | Class used to organize this executable in the registry and palette.                            |
| `overload_group`      | —        | Name of the overload family containing this implementation.                                    |
| `variant_name`        | —        | Label shown for this implementation within its overload family.                                |
| `mpi_enabled`         | —        | Enable MPI by default for new instances of this executable.                                    |
| `mpi_processes`       | —        | Default number of MPI ranks requested for this executable.                                     |
| `allow_exclusive`     | —        | Allow an instance to request exclusive execution on its target.                                |
| `dependency_ports`    | —        | Publish After and Completed ports to express ordering without passing data.                    |
| `script_directory`    | —        | Absolute directory on the target containing scripts that this executable can run.              |
| `argv`                | —        | Ordered arguments numbered from zero. Add text or choose a parameter, input or output by name. |
| `environment`         | —        | Environment variables passed to the executable and its MPI launcher.                           |
| `instance_file_ports` | —        | Allow each instance to declare its own file inputs and outputs.                                |
| `instance_argv`       | —        | Allow each instance to replace the entire default argument list.                               |
| `inputs`              | —        | Typed file and scalar inputs declared by this executable.                                      |
| `outputs`             | —        | Typed file and scalar results reported by this executable.                                     |
| `config`              | —        | Default nested settings editable in the instance configuration.                                |
| `slurm_profile`       | —        | Name of a Slurm profile in the selected environment. Omit for direct execution.                |
| `environments`        | —        | Other installations of this program.                                                           |
| `script`              | —        | Fixed script path relative to the script directory.                                            |
| `script_source`       | —        | Choose where to read the script.                                                               |
| `endpoint`            | —        | URL of the HTTP exchange endpoint.                                                             |
| `transport`           | —        | Invoke a CLI with exchange or use a server.                                                    |
| `locked`              | —        | Prevent changes to selected run settings on individual nodes.                                  |
| `run_policy`          | —        | Reuse outputs only when inputs and program settings match.                                     |

## port

| Setting   | Required | Meaning                                                                      |
| --------- | -------- | ---------------------------------------------------------------------------- |
| `type`    | Yes      | Type of data accepted or produced by this port.                              |
| `path`    | —        | Path of a file produced by this output, relative to the stage run directory. |
| `choices` | —        | JSON array of allowed strings for a selection port.                          |
| `from`    | —        | Location of the JSON value returned by a scalar output.                      |
