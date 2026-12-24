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
const settingsDigest = 'sha256:' + 'a'.repeat(64)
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

async function connect(mode: string) {
  let state = graph
  const desktop = vi.fn(async ({ action }: JsonObject): Promise<unknown> => {
    expect(action).toBe('action_catalog')
    return describeDesktopActions({
      ...state,
    })
  })
  const transport = vi.fn()
  const backend = new Backend('', [], undefined, transport)
  const discover = vi.spyOn(backend, 'describe').mockResolvedValue({
    header: {
      id: 'test',
      operations,
      configuration: { privateValue: 'never include this' },
      configuration_schema: {
        properties: { Example: { description: 'An example section' } },
      },
    },
    registry: {},
    digests: { configuration_digest: settingsDigest, registry_digest: 'nodes' },
  })
  const server = createWorkflowServer(
    backend,
    mode === 'standalone' ? undefined : desktop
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
  return { read, byName, discover, client, backend, transport, desktop }
}

it.each(['standalone', 'desktop'])(
  'covers exactly the tools registered for %s across editor states',
  async (mode) => {
    const { read, byName, discover } = await connect(mode)
    const covered = new Set<string>()
    const external = mode === 'standalone'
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
  const { read } = await connect('desktop')
  const { actions } = await read({
    ...graph,
    operations: ['describe', 'status', 'pause'],
  })
  expect(
    actions.find(({ tool }) => tool === 'control_workflow_run')?.operations
  ).toEqual(['pause'])
  const names = actions.map(({ tool }) => tool)
  for (const name of [
    'discover_nodes',
    'inspect_discovered_nodes',
    'import_workflow_source',
    'export_run_bash',
    'query_execution_service',
    'write_execution_service',
    'preview_workflow_artifact',
    'submit_workflow',
    'add_configuration_entry',
  ])
    expect(names).not.toContain(name)
  const restricted = await read({ ...graph, canConfigure: false })
  expect(
    restricted.actions.some(({ tool }) => tool === 'add_configuration_entry')
  ).toBe(false)
  const offline = await read({ ...graph, operations: undefined })
  expect(
    offline.actions.some(({ tool }) => tool === 'get_active_workflow')
  ).toBe(false)
  expect(offline.actions.some(({ tool }) => tool === 'describe_service')).toBe(
    true
  )
})

it.each(['standalone', 'desktop'])(
  'forwards source and replay requests on the unified %s server',
  async (mode) => {
    const { byName, read, client, discover, backend } = await connect(mode)
    const fields = {
      language: 'cpp',
      source: 'double f(double x) { return x * x; }',
      options: { target: 'library' },
    }
    const request = { name: 'import_workflow_source', arguments: fields }
    discover.mockResolvedValueOnce({
      header: { id: 'other', operations: ['describe'] },
      registry: {},
      digests: { configuration_digest: '', registry_digest: 'registry' },
    })
    const call = vi.spyOn(backend, 'call')
    expect((await client.callTool(request)).structuredContent).toMatchObject({
      error: { code: 'unsupported_operation' },
    })
    expect(discover).toHaveBeenCalledWith(true)
    const result = {
      document: { version: 1 },
      configuration_digest: settingsDigest,
    }
    call.mockResolvedValueOnce({
      version: 1,
      operation: 'import_workflow_source',
      result,
    })
    expect((await client.callTool(request)).structuredContent).toEqual(result)
    expect(call).toHaveBeenLastCalledWith(
      expect.anything(),
      'import_workflow_source',
      { ...fields, configuration_digest: settingsDigest }
    )
    const error = {
      code: 'unsupported_language',
      message: 'Backend diagnostic',
    }
    call.mockResolvedValueOnce({
      version: 1,
      operation: 'import_workflow_source',
      error,
    })
    expect((await client.callTool(request)).structuredContent).toMatchObject({
      error,
    })
    const run_id = 'run-' + 'a'.repeat(32)
    const recording = { run_id, script: 'echo recorded' }
    call.mockResolvedValueOnce({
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
    for (const name of ['import_workflow_source', 'export_run_bash']) {
      expect(byName.has(name)).toBe(true)
      expect(actions.some((a) => a.tool === name)).toBe(true)
    }
  }
)

it('rejects configuration checks before exchange if a service lacks configure_validation', async () => {
  const { client, transport } = await connect('standalone')
  const reply = await client.callTool({
    name: 'check_backend_configuration',
    arguments: { configuration: {}, validate_only: true },
  })
  expect(reply.structuredContent).toMatchObject({
    error: { code: 'unsupported_operation' },
  })
  expect(transport).not.toHaveBeenCalled()
})

it('publishes the selected backend guide without profile values', async () => {
  const { client } = await connect('standalone')
  const description = await client.callTool({
    name: 'describe_backend_configuration',
    arguments: {},
  })
  const uri = (description.structuredContent as JsonObject)
    .backend_documentation
  expect(uri).toBe('dealiix://backend/documentation')
  const { contents } = await client.readResource({ uri: String(uri) })
  expect(contents[0]).toMatchObject({
    text: expect.stringContaining('An example section'),
  })
  expect(JSON.stringify(contents)).not.toContain('never include this')
})

it('keeps discovery scoped to the current profile and rejects ambiguous candidates', async () => {
  const { client, transport } = await connect('standalone')
  const name = 'discover_nodes'
  const args = { configuration_digest: settingsDigest, scope: 'geometry' }
  const candidate = { id: 'opaque-id', label: 'Area' }
  const valid = {
    scope: 'geometry',
    scopes: ['geometry'],
    candidates: [candidate],
  }
  const stale = await client.callTool({
    name,
    arguments: { ...args, configuration_digest: 'sha256:' + 'b'.repeat(64) },
  })
  expect(stale.structuredContent).toMatchObject({
    error: { code: 'stale_configuration' },
  })
  expect(transport).not.toHaveBeenCalled()
  for (const result of [
    { ...valid, scope: 'other', scopes: ['other'] },
    { ...valid, scopes: ['other'] },
    { ...valid, candidates: [candidate, candidate] },
  ]) {
    transport.mockResolvedValueOnce({ version: 1, operation: name, result })
    const reply = await client.callTool({ name, arguments: args })
    expect(reply.structuredContent).toMatchObject({
      error: { code: 'invalid_backend_response' },
    })
  }
  transport.mockResolvedValueOnce({
    version: 1,
    operation: name,
    result: valid,
  })
  expect(
    (await client.callTool({ name, arguments: args })).structuredContent
  ).toEqual(valid)
})

it('discards an inspection draft if the desktop changes during the exchange', async () => {
  const { client, desktop, transport } = await connect('desktop')
  for (const revision of ['first', 'second'])
    desktop.mockResolvedValueOnce({
      backend: 'test',
      configuration_digest: settingsDigest,
      configuration_revision: revision,
      destination: 'active_workflow',
      save_required: true,
      using_configuration_file: false,
    })
  const name = 'inspect_discovered_nodes'
  transport.mockResolvedValueOnce({
    version: 1,
    operation: name,
    result: { instructions: 'Review the draft', configuration: {} },
  })
  const reply = await client.callTool({
    name,
    arguments: {
      scope: 'geometry',
      candidate_ids: ['opaque-id'],
      configuration_digest: settingsDigest,
    },
  })
  expect(reply.structuredContent).toMatchObject({
    error: { code: 'stale_configuration' },
  })
  expect(reply.structuredContent).not.toHaveProperty('configuration')
  expect(transport).toHaveBeenCalledTimes(1)
})
