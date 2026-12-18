import { desktopDashboardSession } from '../dashboard/desktopSession'
import {
  asLinkedDocument,
  compactWorkflow,
  hasWorkflowLinks,
} from '../../../protocol/linkedWorkflows'
import { linkedWorkflows } from './linkedWorkflows.svelte'
import { snapshotCanvasWorkflow } from '../graph/graphParser'
import { summarizeWorkflowEdit } from '../graph/workflowEditSummary'
import type {
  ExecutionRequest,
  SavedWorkflow,
  SavedWorkflowOrigin,
} from '../types/executionService'
import { graphStackState } from './graphStack.svelte'
import { getRegistryBackend } from './registryStore.svelte'
import { parameterNodeEditorState } from './parameterNodeEditor.svelte'
import { toastState } from './toastsStore.svelte'
import { workflowService } from './workflowService.svelte'

type Command =
  | { action: 'snapshot' }
  | { action: 'open_dashboard'; view?: string; run_id?: string }
  | {
      action: 'open_artifact'
      run_id: string
      node_path: string[]
      name: string
    }
  | {
      action: 'apply'
      document: SavedWorkflow
      revision: string
      summary?: string
    }
  | {
      action: 'open_saved'
      document: SavedWorkflow
      revision: string
      origin: SavedWorkflowOrigin
    }
  | { action: 'exchange'; request: ExecutionRequest }

let fingerprint: string | undefined
let revision: string
type OpenSaved = (
  document: SavedWorkflow,
  origin: SavedWorkflowOrigin
) => Promise<void>
let openSaved: OpenSaved | undefined

export function registerSavedWorkflowOpener(open: OpenSaved) {
  openSaved = open
  return () => {
    if (openSaved === open) openSaved = undefined
  }
}

function snapshot() {
  const authored = asLinkedDocument(
    workflowService.saveDocument(snapshotCanvasWorkflow())
  )
  const document = {
    ...authored,
    workflow: compactWorkflow(authored.workflow, () => undefined),
  }
  const backend = getRegistryBackend()
  const current = JSON.stringify([
    graphStackState.generation,
    backend?.id,
    backend?.registry_digest,
    workflowService.configurationDigest,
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
    if (command.action === 'open_artifact') {
      const outputs = await workflowService.outputs(command.run_id)
      const artifact = outputs
        .find(
          ({ key, path }) =>
            JSON.stringify(path ?? [key]) === JSON.stringify(command.node_path)
        )
        ?.files.find(({ name }) => name === command.name)
      if (!artifact)
        return {
          error: {
            code: 'artifact_unavailable',
            message: 'The service did not report this run artifact',
          },
        }
      await desktopDashboardSession().openArtifact(artifact, command.run_id, {
        node_path: command.node_path,
        name: artifact.name,
      })
      return { result: { opened: command.name } }
    }
    if (graphStackState.canGoBack || parameterNodeEditorState.isOpen)
      return {
        error: {
          code: 'canvas_busy',
          message: 'Return to the root canvas and close the parameter editor',
        },
      }
    await linkedWorkflows.sync()
    const current = snapshot()
    if (command.action === 'snapshot') return { result: current }
    const session = desktopDashboardSession()
    if (session.draftOpen())
      return {
        error: {
          code: 'dashboard_busy',
          message:
            'Save or close the dashboard editor before applying live changes',
        },
      }
    if (command.action === 'open_dashboard') {
      if (command.run_id) await workflowService.followRun(command.run_id)
      await session.show(command.view, command.run_id)
      return {
        result: { opened: command.view ?? 'default', run_id: command.run_id },
      }
    }
    if (command.revision !== current.revision)
      return {
        error: {
          code: 'workflow_conflict',
          message:
            'The canvas changed. Read the current workflow before applying edits',
        },
      }
    if (command.action === 'open_saved') {
      if (!openSaved) throw new Error('The workflow editor is still loading')
      await openSaved(command.document, command.origin)
      const name =
        command.origin.kind === 'local'
          ? command.origin.source.fileName
          : command.origin.source.name
      toastState.add({
        message: `MCP: Opened ${name.length > 92 ? name.slice(0, 91) + '…' : name}`,
        type: 'success',
        timeout: 2200,
      })
      return { result: { revision: snapshot().revision } }
    }
    const document = linkedWorkflows.bindActiveLinks(command.document)
    if (hasWorkflowLinks(asLinkedDocument(document).workflow))
      workflowService.validateLinkedDocument(document)
    workflowService.applyDesktopDocument(document)
    await linkedWorkflows.sync()
    const applied = snapshot()
    if (applied.revision !== current.revision) {
      const summary = command.summary?.replace(/\s+/gu, ' ').trim()
      const description =
        summary || summarizeWorkflowEdit(current.document, applied.document)
      const shortDescription =
        description.length > 100 ? `${description.slice(0, 99)}…` : description
      toastState.add({
        message: `MCP: ${shortDescription}`,
        type: 'success',
        timeout: 2200,
      })
    }
    await session.refresh(snapshotCanvasWorkflow())
    return { result: applied }
  } catch (error) {
    return {
      error: {
        code: 'desktop_workflow_error',
        message: error instanceof Error ? error.message : String(error),
      },
    }
  }
}
