// Retain the shape of the desktop presets shipped in docker/presets.
// Execution targets are resolved by the selected workflow service.
export const MPI_LAUNCHER_KINDS = ['srun', 'mpirun'] as const

export type MpiLauncherKind = (typeof MPI_LAUNCHER_KINDS)[number]

/**
 * How a target launches MPI ranks.
 */
export type MpiLauncherSettings = {
  /**
   * `srun` inherits the Slurm allocation and registers a real job step;
   * `mpirun` is for targets with no Slurm allocation to inherit.
   */
  kind: MpiLauncherKind
  /**
   * Extra launcher flags — e.g. `--mpi=pmix` to override the cluster's
   * MpiDefault, or `--allow-run-as-root` for local mpirun as root.
   */
  extraArgs?: string
}

export type ExecutionTargetSettings = {
  coralBinaryPath: string
  coralPluginPath: string
  executablePath: string
  parametersFileName: string
  workingDirectory: string
  mpiLauncher: MpiLauncherSettings
}

export type RemoteExecutionSettings = ExecutionTargetSettings & {
  host: string
  port: number
  username: string
  sshKeyPath: string
}

export type ExecutionSettings = {
  local: ExecutionTargetSettings
  remote: RemoteExecutionSettings
}

export type AppSettings = {
  urlVisualizer: string
  urlRemoteServer: string
  execution: ExecutionSettings
}

const defaultExecutionTargetSettings = (): ExecutionTargetSettings => ({
  coralBinaryPath: '',
  coralPluginPath: '',
  executablePath: '',
  parametersFileName: 'parameters.json',
  workingDirectory: '',
  // No Slurm allocation to inherit locally, so srun has nothing to launch through.
  mpiLauncher: { kind: 'mpirun' },
})

// Values true of any installation; a deployment's own (the dev Docker stack,
// the tutorial image) come from a preset file in docker/presets/.
export const createDefaultSettings = (): AppSettings => ({
  urlVisualizer: '',
  urlRemoteServer: '',
  execution: {
    local: defaultExecutionTargetSettings(),
    remote: {
      ...defaultExecutionTargetSettings(),
      host: '',
      port: 22,
      username: '',
      sshKeyPath: '',
      mpiLauncher: { kind: 'srun' },
    },
  },
})

/**
 * Checks whether a value loaded from disk has the expected AppSettings structure.
 * Returns false for any malformed or legacy-format data.
 *
 * @param value - The raw value read from the electron store.
 * @returns True if the value is a structurally valid AppSettings.
 */
export const isValidAppSettings = (value: unknown): value is AppSettings => {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  if (!v.execution || typeof v.execution !== 'object') return false
  const exec = v.execution as Record<string, unknown>
  if (!exec.local || typeof exec.local !== 'object') return false
  if (!exec.remote || typeof exec.remote !== 'object') return false
  return true
}
