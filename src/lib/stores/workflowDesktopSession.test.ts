import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { actionCatalogSchema } from '../../../protocol/actionCatalog'
import { registerDashboardSession } from '../dashboard/desktopSession'
import { graphStackState } from './graphStack.svelte'
import { parameterNodeEditorState } from './parameterNodeEditor.svelte'
import {
  registerActiveWorkflowSaver,
  serveDesktopSession,
} from './workflowDesktopSession'

vi.mock('./workflowService.svelte', () => ({
  workflowService: {
    enabled: true,
    operations: ['describe'],
    saveDocument: () => ({}),
    backendSavePlan: () => ({ source: 'desktop', inclusion: 'omitted' }),
  },
}))
vi.mock('./graphNavigation.svelte', () => ({
  snapshotRootWorkflow: () => ({}),
}))

afterEach(() => {
  vi.restoreAllMocks()
})

const canvasBusy = {
  code: 'canvas_busy',
  message: 'Return to the root canvas and close the parameter editor',
}
const dashboardBusy = {
  code: 'dashboard_busy',
  message: 'Save or close the dashboard editor before applying live changes',
}

it.each([
  { name: 'root graph' },
  { name: 'subnetwork', nested: true, error: canvasBusy },
  { name: 'parameter editor', editor: true, error: canvasBusy },
  { name: 'dashboard draft', draft: true, error: dashboardBusy },
  { name: 'both editors', editor: true, draft: true, error: canvasBusy },
])(
  'matches save discovery to the handler in the $name',
  async ({ nested = false, editor = false, draft = false, error }) => {
    vi.spyOn(graphStackState, 'canGoBack', 'get').mockReturnValue(nested)
    vi.spyOn(parameterNodeEditorState, 'isOpen', 'get').mockReturnValue(editor)
    onTestFinished(
      registerDashboardSession({
        state: () => ({ shown: draft, editing: draft }),
        draftOpen: () => draft,
        step: vi.fn(),
        chooseInput: vi.fn(),
        prepareRun: vi.fn(),
        submitRun: vi.fn(),
        show: vi.fn(),
        refresh: vi.fn(),
        openArtifact: vi.fn(),
      })
    )
    const loading = await serveDesktopSession({ action: 'action_catalog' })
    expect(
      actionCatalogSchema.parse(loading.result).actions.map(({ tool }) => tool)
    ).not.toContain('save_active_workflow')
    const preview = vi.fn(() => ({
      target: { kind: 'choose_local_file' as const },
      linked_sources: [],
    }))
    const write = vi.fn(async () => true)
    onTestFinished(registerActiveWorkflowSaver({ preview, write }))
    const reply = await serveDesktopSession({ action: 'action_catalog' })
    const { actions } = actionCatalogSchema.parse(reply.result)
    const snapshot = await serveDesktopSession({ action: 'snapshot' })
    const { revision } = snapshot.result as { revision: string }
    expect(revision).toBeTypeOf('string')
    for (const [action, tool] of [
      ['plan_save', 'preview_active_workflow_save'],
      ['save', 'save_active_workflow'],
    ]) {
      expect(actions.some((entry) => entry.tool === tool)).toBe(!error)
      const result = await serveDesktopSession({
        action,
        revision,
        copy: false,
      })
      if (error) expect(result).toEqual({ error })
      else expect(result).toMatchObject({ result: { revision } })
    }
    expect(preview).toHaveBeenCalledTimes(error ? 0 : 2)
    expect(write).toHaveBeenCalledTimes(error ? 0 : 1)
  }
)
