import type { RunArtifact, WorkflowDocument } from '../types/executionService'

type DashboardSession = {
  draftOpen(): boolean
  show(view?: string, runId?: string): Promise<void>
  refresh(source?: WorkflowDocument): Promise<void>
  openArtifact(artifact: RunArtifact): Promise<void>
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
