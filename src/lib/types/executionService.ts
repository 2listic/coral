import type { editorSource } from '../../../protocol/workflow.mjs'
import type { BackendIdentity, InstanceFilePorts, Network } from './nodeTypes'
import type { BackendSettingsDocument, SettingsTarget } from './settingsFile'
import type { ParameterTree } from './parameterTypes'
import type { ConfigurationSectionRename } from '../parameters/parameterSectionRename'

export const executionVersion = 1 as const

export type WorkflowDocument = Pick<
  Network,
  'backend' | 'workflow' | 'extensions' | typeof editorSource
> &
  Partial<Pick<Network, 'author' | 'date_time_utc'>> & { version?: 1 }

export type BackendAssociation =
  | { path: string; backend: SettingsTarget; digest: string }
  | BackendSettingsDocument

export type WorkflowProfile = {
  document: BackendSettingsDocument
  registry: RegistryDocument
  file?: string
}

export type SavedWorkflow = {
  backend_configuration?: BackendAssociation
  version: 1
  registry: string
  registries: Record<string, unknown>
  extensions?: Network['extensions']
  workflow: { nodes: Record<string, unknown>; edges: Record<string, unknown> }
}
export type WireWorkflow = WorkflowDocument | SavedWorkflow

export type WorkflowLocation = { id: string; label: string; writable: boolean }
export type WorkflowEntry = { name: string; revision: string }
export type WorkflowSource = WorkflowEntry & {
  location_id: string
  configuration_digest: string
}
export type LocalWorkflowTarget = { directory: string; fileName: string }
export type LocalWorkflowSource = LocalWorkflowTarget & { revision: string }
export type SavedWorkflowOrigin =
  | { kind: 'local'; source: LocalWorkflowSource }
  | { kind: 'archive'; source: WorkflowSource }
type ArchiveRequest = Pick<
  WorkflowSource,
  'location_id' | 'configuration_digest'
>

export type RegistryDocument = Record<string, unknown> & {
  __backend: BackendIdentity & {
    configuration?: ParameterTree
    configuration_schema?: import('./parameterTypes').ConfigurationSchema
    features?: string[]
    unavailable_targets?: Record<string, string>
    configuration_section_renames?: ConfigurationSectionRename[]
    configuration_digest: string
    configuration_file?: true
    workflow_configuration?: true
    registry_digest: string
    workflow_locations?: WorkflowLocation[]
  }
}

export type ParameterSource = {
  target_type: string
  resource_id: string
  configuration_digest: string
}
type ConnectedPeer = {
  type: string
  configuration?: ParameterTree
  bound?: boolean
}
export type FileConnections = InstanceFilePorts & {
  inputs: Record<string, ConnectedPeer[]>
  outputs: Record<string, ConnectedPeer[]>
}
export type ResolvedFiles = {
  message?: string
  inherited_configuration?: ParameterTree
  configuration_schema?: import('./parameterTypes').ConfigurationSchema
  choices?: { token: string; label: string }[]
  valid?: string[]
}

export type DashboardInputFile = {
  path: string
  target: string
  location: string
  type: string
  label: string
  linked_profile?: import('../../../protocol/linkedWorkflows').LinkedWorkflowFile['backend_profile']
}

export type DashboardInputFileStatus = 'available' | 'missing' | 'unavailable'

export type ParameterRevision = { revision: string }

export type RegistryProgress = {
  version: typeof executionVersion
  backend: BackendIdentity
  completed: number
  total: number
  nodes: Record<string, unknown>
}

export type ExecutionDiagnostic = {
  partial?: { token: string; unavailable: string[][] }
  code: string
  message: string
  run_id?: string
  node_path?: string[]
  qualified_id?: string
}

export class WorkflowRequestError extends Error {
  constructor(public readonly diagnostic: ExecutionDiagnostic) {
    super(`${diagnostic.code}: ${diagnostic.message}`)
  }
}

export type Phase = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'
export const outcomeLabels = {
  condition_false: 'Skipped by condition',
  dependency_skipped: 'Skipped because an input was skipped',
  excluded: 'Excluded at preflight',
  blocked: 'Blocked by a failed dependency',
  not_produced: 'Not produced',
} as const

export type NodeRunStatus = {
  node_path?: string[]
  qualified_id: string
  state: Phase | 'skipped'
  outcome?: keyof typeof outcomeLabels
  waiting_for?: string
  reused?: boolean
  input_value?: string | number | boolean
  output_value?: string | number | boolean
  port_values?: Record<string, string | number | boolean>
  error?: ExecutionDiagnostic
}

export type ValidationResult = {
  valid: true
  nodes?: Record<string, NodeRunStatus>
}

export type RunStatus = {
  revision: number
  run_id: string
  state: Phase
  source_run_id?: string
  cancellation_requested?: boolean
  scheduling?: {
    revision: number
    state: 'active' | 'draining' | 'paused' | 'resuming'
  }
  error?: ExecutionDiagnostic
  nodes: Record<string, NodeRunStatus>
}

export type ExecutionRequest = { version: typeof executionVersion } & (
  | { operation: 'describe' }
  | {
      operation: 'import_workflow_source'
      source: string
      language?: string
      arguments?: string[]
      options?: Record<string, string>
      configuration_digest: string
    }
  | {
      operation: 'discover_nodes'
      scope?: string
      query?: string
      configuration_digest: string
    }
  | {
      operation: 'inspect_discovered_nodes'
      scope: string
      candidate_ids: string[]
      configuration_digest: string
    }
  | {
      operation: 'resolve_files'
      target_type: string
      configuration_digest: string
      connections: FileConnections
    }
  | (ParameterSource & { operation: 'read_parameters' })
  | (ParameterSource & {
      operation: 'write_parameters'
      parameters: ParameterTree
      expected_revision: string
    })
  | { operation: 'migrate'; document: Record<string, unknown> }
  | (ArchiveRequest & { operation: 'list_workflows' })
  | (ArchiveRequest & { operation: 'read_workflow'; workflow_name: string })
  | (ArchiveRequest & {
      operation: 'write_workflow'
      workflow_name: string
      expected_revision: string | null
      network: WireWorkflow
    })
  | ({
      operation: 'artifact'
      run_id: string
      offset: number
      artifact_revision?: string
    } & RunArtifactSource)
  | {
      operation: 'configure'
      validate_only?: true
      configuration: ParameterTree
      configuration_digest: string
    }
  | ({
      network: WireWorkflow
      configuration_digest: string
      registry_digest: string
    } & (
      | { operation: 'validate'; request_key?: never }
      | { operation: 'submit'; request_key?: string; accept_partial?: string }
    ))
  | { operation: 'status'; run_id: string; network?: WireWorkflow }
  | { operation: 'logs'; run_id: string; cursor?: string; limit?: number }
  | {
      operation:
        | 'outputs'
        | 'cancel'
        | 'pause'
        | 'resume'
        | 'replay'
        | 'export_run_bash'
      run_id: string
    }
)

export type RunArtifactSource = { name: string } & (
  | { node_path: string[]; qualified_id?: never }
  | { qualified_id: string; node_path?: never }
)

/** Copy the selector into plain data for Electron's structured clone. */
export function copyRunArtifactSource(
  source: RunArtifactSource
): RunArtifactSource {
  const { name, node_path, qualified_id } = source
  return node_path
    ? { name, node_path: [...node_path] }
    : { name, qualified_id }
}

export type RunArtifact = {
  artifact_revision?: string
  name: string
  media_type: string
  viewer_url?: string
  view_path?: string
}

export type ConfigurationValidation = {
  valid: boolean
  problems: { path: string[]; message: string }[]
}

export type ExecutionResults = {
  describe: RegistryDocument
  configure: RegistryDocument | ConfigurationValidation
  validate: ValidationResult
  submit: RunStatus
  status: RunStatus
  cancel: RunStatus
  pause: RunStatus
  resume: RunStatus
  replay: RunStatus
  import_workflow_source: {
    document: SavedWorkflow
    configuration_digest: string
    registry_digest?: string
    edits?: { action: 'add'; path: string[]; entry: ParameterTree }[]
    notes?: string[]
    inputs?: string[]
    outputs?: string[]
  }
  export_run_bash: { run_id: string; script: string }
  migrate: { network: WireWorkflow; changes: string[] }
  list_workflows: { entries: WorkflowEntry[] }
  read_workflow: WorkflowEntry & { network: WireWorkflow }
  write_workflow: WorkflowEntry
  discover_nodes: {
    scope: string
    scopes: string[]
    candidates: { id: string; label: string; description?: string }[]
    truncated?: boolean
  }
  inspect_discovered_nodes: {
    configuration: ParameterTree
    instructions: string
  }
  resolve_files: ResolvedFiles
  read_parameters: ParameterRevision & { parameters: ParameterTree }
  write_parameters: ParameterRevision
  artifact: {
    name: string
    media_type: string
    data: string
    artifact_revision: string
    next_offset: number | null
  }
  logs: {
    run_id: string
    logs: Record<string, string>
    next_cursor: string | null
    node_paths?: Record<string, string[]>
  }
  outputs: {
    run_id: string
    outputs: Record<string, RunArtifact[]>
    node_paths?: Record<string, string[]>
  }
}

export type ExecutionReply = { version: typeof executionVersion } & (
  | { error: ExecutionDiagnostic; operation?: keyof ExecutionResults }
  | {
      [K in keyof ExecutionResults]: {
        operation: K
        result: ExecutionResults[K]
      }
    }[keyof ExecutionResults]
)
