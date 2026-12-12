import { snapshotCanvasWorkflow } from '../graph/graphParser'
import type { ExecutionRequest, SavedWorkflow } from '../types/executionService'
import { graphStackState } from './graphStack.svelte'
import { getRegistryBackend } from './registryStore.svelte'
import { parameterNodeEditorState } from './parameterNodeEditor.svelte'
import { workflowService } from './workflowService.svelte'

type Command =
  | { action: 'snapshot' }
  | { action: 'apply'; document: SavedWorkflow; revision: string }
  | { action: 'exchange'; request: ExecutionRequest }

let fingerprint: string | undefined
let revision: string

function snapshot() {
  const document = workflowService.saveDocument(snapshotCanvasWorkflow())
  const backend = getRegistryBackend()
  const current = JSON.stringify([
    graphStackState.generation,
    backend?.id,
    backend?.registry_digest,
    document,
  ])
  if (current !== fingerprint) {
    fingerprint = current
    revision = crypto.randomUUID()
  }
  return { document, revision }
}

export async function serveDesktopSession(value: unknown) {
  const command = value as Command
  try {
    if (command.action === 'exchange')
      return { result: await workflowService.desktopExchange(command.request) }
    if (!workflowService.enabled)
      return {
        error: {
          code: 'backend_unavailable',
          message: 'Select an execution service in the desktop first',
        },
      }
    if (graphStackState.canGoBack || parameterNodeEditorState.isOpen)
      return {
        error: {
          code: 'canvas_busy',
          message: 'Return to the root canvas and close the parameter editor',
        },
      }
    const current = snapshot()
    if (command.action === 'snapshot') return { result: current }
    if (command.revision !== current.revision)
      return {
        error: {
          code: 'workflow_conflict',
          message:
            'The canvas changed. Read the current workflow before applying edits',
        },
      }
    workflowService.applyDesktopDocument(command.document)
    return { result: snapshot() }
  } catch (error) {
    return {
      error: {
        code: 'desktop_workflow_error',
        message: error instanceof Error ? error.message : String(error),
      },
    }
  }
}
