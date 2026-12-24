import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import {
  actionCatalogSchema,
  actionCatalogUri,
} from '../../../protocol/actionCatalog.ts'
import schema from '../../../schemas/execution-service.schema.json'
import { describeDesktopActions } from '../../../src/lib/stores/desktopActionCatalog.ts'
import { Backend, type JsonObject } from './backend.ts'
import { createWorkflowServer } from './workflowServer.ts'
import { registerOrchestratorBash } from './orchestratorBash.ts'
import { createAdministrationServer } from './administrationServer.ts'

const operations = schema.$defs.operation.enum
type State = Parameters<typeof describeDesktopActions>[0]
const graph: State = {
  dashboard: { shown: false },
  operations,
  configurable: true,
  canNavigate: true,
  canEdit: true,
  canStepGraph: true,
  canOpen: true,
  canSave: true,
  canRunEditorAction: true,
}
const page: State = {
  ...graph,
  canNavigate: false,
  dashboard: {
    shown: true,
    revision: 'r1',
    files: [
      {
        label: 'File',
        node_path: ['1'],
        path: '',
        optional: true,
        status: 'checking',
        needs_selection: false,
      },
    ],
  },
}
const editor: State = {
  ...page,
  canEdit: false,
  canStepGraph: false,
  dashboard: {
    shown: true,
    editing: true,
    revision: 'r2',
    can_undo: true,
    view_path: ['heart'],
  },
}

async function connect(mode: string, bash = false) {
  let state = graph
  const desktop = vi.fn(async ({ action, endpoint }: JsonObject) => {
    expect(action).toBe('action_catalog')
    return describeDesktopActions({
      ...state,
      endpoint: endpoint as State['endpoint'],
    })
  })
  const backend = new Backend('', [])
  const discover = vi.spyOn(backend, 'describe').mockResolvedValue({
    header: { id: 'test', operations, configuration: {} },
    registry: {},
    digests: { configuration_digest: 'settings', registry_digest: 'nodes' },
  })
  const context = async () => ({})
  const extra = bash ? registerOrchestratorBash : undefined
  const server =
    mode === 'administration'
      ? createAdministrationServer(
          backend,
          undefined,
          undefined,
          undefined,
          extra
        )
      : mode === 'desktop administration'
        ? createAdministrationServer(
            backend,
            undefined,
            context,
            desktop,
            extra
          )
        : createWorkflowServer(
            backend,
            mode === 'standalone' ? undefined : desktop,
            mode === 'assistant' ? context : undefined
          )
  const client = new Client({ name: 'catalog-test', version: '1' })
  const [local, remote] = InMemoryTransport.createLinkedPair()
  await server.connect(remote)
  await client.connect(local)
  onTestFinished(async () => {
    await client.close()
    await server.close()
  })
  const { tools } = await client.listTools()
  const byName = new Map(tools.map((tool) => [tool.name, tool.inputSchema]))
  async function read(next: State = graph) {
    state = next
    const { contents } = await client.readResource({ uri: actionCatalogUri })
    const resource = contents[0]
    if (!('text' in resource)) throw new Error('Expected catalog JSON')
    return actionCatalogSchema.parse(JSON.parse(resource.text))
  }
  return { read, byName, discover, client, backend }
}

it.each([
  'standalone',
  'desktop',
  'assistant',
  'administration',
  'desktop administration',
])(
  'covers exactly the tools registered for %s across editor states',
  async (mode) => {
    const { read, byName, discover } = await connect(mode)
    const covered = new Set<string>()
    const external = mode === 'standalone' || mode === 'administration'
    for (const state of external ? [graph] : [graph, page, editor]) {
      const { coverage, actions } = await read(state)
      expect(coverage).toBe('complete')
      const names = new Set(actions.map(({ tool }) => tool))
      expect(names.size).toBe(actions.length)
      for (const { tool, prerequisites, operations } of actions) {
        covered.add(tool)
        const schema = byName.get(tool)
        expect(schema, tool).toBeDefined()
        if (operations)
          expect(schema?.properties?.operation).toMatchObject({
            enum: operations,
          })
        for (const { argument, from, when } of prerequisites) {
          expect(names.has(from.tool), tool).toBe(true)
          expect(schema?.required, tool).toContain(argument)
          if (when)
            expect(schema?.properties?.scope).toMatchObject({
              enum: expect.arrayContaining([when.scope]),
            })
        }
      }
    }
    expect(covered).toEqual(new Set(byName.keys()))
    expect(byName.has('describe_coral_actions')).toBe(false)
    expect(byName.has('read_desktop_action')).toBe(false)
    if (external) expect(discover).toHaveBeenCalledWith(true)
    else expect(discover).not.toHaveBeenCalled()
  }
)

it('changes prerequisites and available tools as the editor changes', async () => {
  const { read } = await connect('desktop')
  const loading = await read({ ...graph, operations: [] })
  expect(loading.coverage).toBe('partial')
  const root = await read()
  expect(root.coverage).toBe('complete')
  expect(root.actions).toContainEqual({
    tool: 'save_active_workflow',
    prerequisites: [
      {
        argument: 'revision',
        from: { tool: 'get_active_workflow', path: ['revision'] },
      },
    ],
  })
  const dashboard = await read(page)
  expect(dashboard.actions).toContainEqual({
    tool: 'submit_active_dashboard_run',
    prerequisites: [
      {
        argument: 'draft_id',
        from: { tool: 'prepare_active_dashboard_run', path: ['draft_id'] },
      },
    ],
  })
  const draft = await read(editor)
  expect(draft.context).toEqual({
    surface: 'dashboard_editor',
    view_path: ['heart'],
  })
  const names = draft.actions.map(({ tool }) => tool)
  for (const name of [
    'apply_active_workflow',
    'save_active_workflow',
    'navigate_active_graph',
    'prepare_active_dashboard_run',
    'submit_active_dashboard_run',
  ])
    expect(names).not.toContain(name)
  expect(draft.actions).toContainEqual({
    tool: 'step_active_history',
    prerequisites: [
      {
        argument: 'revision',
        when: { scope: 'dashboard' },
        from: { tool: 'get_active_dashboard', path: ['revision'] },
      },
    ],
  })
})

it('restricts operation choices and configuration writes to the selected backend', async () => {
  const { read } = await connect('assistant')
  const { actions } = await read({
    ...graph,
    operations: ['describe', 'status', 'pause'],
  })
  expect(
    actions.find(({ tool }) => tool === 'control_workflow_run')?.operations
  ).toEqual(['pause'])
  const names = actions.map(({ tool }) => tool)
  for (const name of [
    'query_execution_service',
    'write_execution_service',
    'preview_workflow_artifact',
    'submit_workflow',
    'register_executable',
  ])
    expect(names).not.toContain(name)
  const restricted = await read({ ...graph, canConfigure: false })
  expect(
    restricted.actions.some(({ tool }) => tool === 'register_executable')
  ).toBe(false)
  const offline = await read({ ...graph, operations: undefined })
  expect(
    offline.actions.some(({ tool }) => tool === 'get_active_workflow')
  ).toBe(false)
  expect(offline.actions.some(({ tool }) => tool === 'describe_service')).toBe(
    true
  )
})

it.each([
  'standalone',
  'desktop',
  'assistant',
  'administration',
  'desktop administration',
])(
  'keeps orchestrator Bash translation off the generic %s endpoint',
  async (mode) => {
    const { byName, read } = await connect(mode)
    for (const { tool } of (await read()).actions)
      expect(tool).not.toMatch(/_bash$/)
    expect([...byName.keys()].some((n) => n.endsWith('_bash'))).toBe(false)
  }
)

it.each(['administration', 'desktop administration'])(
  'publishes the Python companion tools on %s and rejects shell expressions before discovery',
  async (mode) => {
    const { byName, read, client, discover, backend } = await connect(
      mode,
      true
    )
    const result = await client.callTool({
      name: 'import_workflow_bash',
      arguments: { script: 'cp "$(date)" out' },
    })
    expect(result.structuredContent).toMatchObject({
      error: { code: 'unsupported_bash' },
    })
    const script =
      "ssh hostname 'cd /work && /path/to/executable --option arg1 arg2 --option 3'"
    const draft = await client.callTool({
      name: 'import_workflow_bash',
      arguments: { mode: 'propose', script },
    })
    expect(draft.isError).toBeFalsy()
    expect(discover).not.toHaveBeenCalled()
    const run_id = 'run-' + 'a'.repeat(32)
    const recording = { run_id, script: 'echo recorded' }
    const call = vi.spyOn(backend, 'call').mockResolvedValue({
      version: 1,
      operation: 'export_run_bash',
      result: recording,
    })
    const exported = await client.callTool({
      name: 'export_run_bash',
      arguments: { run_id },
    })
    expect(exported.structuredContent).toEqual(recording)
    expect(call).toHaveBeenCalledWith(expect.anything(), 'export_run_bash', {
      run_id,
    })
    const { actions } = await read()
    for (const name of ['import_workflow_bash', 'export_run_bash']) {
      expect(byName.has(name)).toBe(true)
      expect(actions.some((a) => a.tool === name)).toBe(true)
    }
  }
)
