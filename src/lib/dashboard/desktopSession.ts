import type { DashboardDocument } from './model'
import type {
  RunArtifact,
  RunArtifactSource,
  DashboardInputFileStatus,
  ExecutionDiagnostic,
  RunStatus,
  ValidationResult,
  WorkflowDocument,
} from '../types/executionService'

export type DashboardState = {
  revision?: string
  shown: boolean
  editing?: boolean
  draft?: DashboardDocument
  view_path?: string[]
  run_id?: string
  can_undo?: boolean
  can_redo?: boolean
  inputs?: Array<{
    node_path: string[]
    configuration_path: string[]
    label: string
    value: string
  }>
  files?: Array<{
    node_path: string[]
    label: string
    path: string
    optional: boolean
    status: DashboardInputFileStatus | 'checking'
    needs_selection: boolean
  }>
}

type DashboardSession = {
  state(): DashboardState
  step(direction: 'undo' | 'redo'): Promise<boolean>
  chooseInput(nodePath: string[]): Promise<string | null>
  prepareRun(revision: string): Promise<{
    draft_id: string
    revision: string
    validation?: ValidationResult
    partial?: ExecutionDiagnostic['partial']
  }>
  submitRun(draftId: string, consent?: string): Promise<RunStatus>

  draftOpen(): boolean
  show(view?: string, runId?: string): Promise<void>
  refresh(source?: WorkflowDocument): Promise<void>
  openArtifact(
    artifact: RunArtifact,
    runId: string,
    source: RunArtifactSource
  ): Promise<void>
}

let active: DashboardSession | undefined

export function registerDashboardSession(session: DashboardSession) {
  active = session
  return () => {
    if (active === session) active = undefined
  }
}

export function desktopDashboardSession() {
  if (!active) throw new Error('The desktop dashboard is still loading')
  return active
}

/**
 * Read the dashboard session without requiring a mounted renderer.
 * @returns The registered session or undefined while the dashboard is unmounted.
 */
export function currentDesktopDashboardSession() {
  return active
}
