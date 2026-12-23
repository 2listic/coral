import { tutorial } from './tutorials/capture'
import {
  actionCatalogSchema,
  actionCatalogUri,
} from '../protocol/actionCatalog'
import { _electron as electron, expect, test } from '@playwright/test'
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import type { AddressInfo } from 'node:net'
import { dirname, join } from 'node:path'

async function localPort() {
  const server = createServer()
  await new Promise<void>((ready, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', ready)
  })
  const { port } = server.address() as AddressInfo
  await new Promise<void>((ready) => server.close(() => ready()))
  return port
}

test('frontend settings start, expose, restore and stop desktop MCP servers', async ({}, info) => {
  const backend = info.outputPath('backend.cjs')
  const companion = info.outputPath('backend-mcp.cjs')
  const profile = info.outputPath('backend-profile.json')
  const userData = info.outputPath('userdata')
  const workflowDirectory = info.outputPath('workflows')
  const port = await localPort()
  const url = `http://127.0.0.1:${port}`
  await mkdir(dirname(backend), { recursive: true })
  await mkdir(workflowDirectory, { recursive: true })
  await writeFile(
    backend,
    `require(${JSON.stringify(join(process.cwd(), 'test_files/protocol-mock/backend.cjs'))})`
  )
  await writeFile(
    profile,
    JSON.stringify({
      backend: { id: 'mock' },
      configuration: {
        Greeting: {
          value: 'hello',
          default_value: 'hello',
          documentation: '',
          pattern: '[Anything]',
          pattern_description: '[Anything]',
        },
      },
    })
  )
  await writeFile(backend + '.mcp.json', '{"kind":"configuration-admin"}')
  await writeFile(
    companion,
    `
    const { createInterface } = require('node:readline')
    createInterface({ input: process.stdin }).on('line', line => {
      const { id, method } = JSON.parse(line)
      if (id === undefined) return
      const result = {
        initialize: { protocolVersion: '2025-11-25', serverInfo: { name: 'backend-fixture', version: '1' }, capabilities: { tools: {} } },
        'tools/list': { tools: [{ name: 'profile', inputSchema: { type: 'object' } }] },
        'tools/call': { content: [{ type: 'text', text: process.env.DEALIIX_BACKEND_COMMAND }] }
      }[method]
      console.log(JSON.stringify({ jsonrpc: '2.0', id, ...(result ? { result } : { error: { code: -32601, message: 'Unknown method' } }) }))
    })
  `
  )
  const launch = () =>
    electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: userData,
        XDG_CONFIG_HOME: info.outputPath('config'),
        XDG_STATE_HOME: info.outputPath('state'),
        DEALIIX_BACKEND_COMMAND: JSON.stringify([process.execPath, backend]),
        DEALIIX_CONFIGURATION: profile,
      },
    })
  let app = await launch()
  const openSettings = async () => {
    const page = await app.firstWindow()
    await page.getByTitle('Settings', { exact: true }).click()
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Frontend Settings', exact: true })
      .click()
    return page.locator('#frontend-settings-modal')
  }
  async function connect(endpoint: string, token: string) {
    const client = new Client({ name: 'desktop-test-client', version: '1' })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(endpoint), {
        requestInit: { headers: { Authorization: 'Bearer ' + token } },
      })
    )
    return client
  }
  try {
    let settings = await openSettings()
    const clip = tutorial('connect-desktop-mcp')
    await clip.step(
      await app.firstWindow(),
      'Enable MCP servers in Frontend Settings.',
      {
        target: settings.getByRole('checkbox', { name: 'Enable MCP servers' }),
      }
    )
    await expect(
      settings.getByRole('checkbox', { name: 'Enable MCP servers' })
    ).not.toBeChecked()
    await settings
      .getByRole('checkbox', { name: 'Enable MCP servers' })
      .press('Space')
    await settings.getByLabel('MCP port', { exact: true }).fill(String(port))
    await settings
      .getByLabel('Workflow directory', { exact: true })
      .fill(workflowDirectory)
    await settings.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
      settings.getByText('Platform MCP', { exact: false })
    ).toBeVisible()
    await expect(
      settings
        .getByText('Backend MCP', { exact: false })
        .filter({ hasText: '/backend/mcp' })
    ).toBeVisible()

    await app.evaluate(({ clipboard }) => {
      clipboard.writeText = (text) => {
        Object.assign(globalThis, { copiedMcpConfiguration: text })
      }
    })
    await settings
      .getByRole('button', { name: 'Copy Codex configuration' })
      .click()
    await expect(settings.getByText('Configuration copied.')).toBeVisible()
    await clip.step(
      await app.firstWindow(),
      'Copy the configuration to your local client. Keep its credentials private.',
      {
        target: settings.getByRole('button', {
          name: 'Copy Codex configuration',
        }),
      }
    )
    await clip.finish()
    const copied = await app.evaluate(
      () =>
        (globalThis as typeof globalThis & { copiedMcpConfiguration: string })
          .copiedMcpConfiguration
    )
    const token = (await readFile(join(userData, 'mcp-token'), 'utf8')).trim()
    expect(copied.includes('Bearer ' + token)).toBe(true)
    expect(copied).toContain('[mcp_servers.dealiix-workflow]')
    expect(copied.match(/tool_timeout_sec = 240/g)).toHaveLength(2)
    expect(copied).toContain('[mcp_servers.dealiix-backend]')
    expect((await fetch(url + '/mcp')).status).toBe(401)
    const platform = await connect(url + '/mcp', token)
    const admin = await connect(url + '/backend/mcp', token)
    try {
      expect(
        (await platform.listTools()).tools.map((tool) => tool.name)
      ).toContain('get_active_workflow')
      expect((await admin.listTools()).tools.map((tool) => tool.name)).toEqual(
        expect.arrayContaining(['register_executable', 'update_executable'])
      )
      const result = await platform.callTool({
        name: 'describe_service',
        arguments: {},
      })
      expect(result.structuredContent?.id).toBe('mock')
      const readSettings = () =>
        admin.callTool({
          name: 'describe_service',
          arguments: { configuration_path: [] },
        })
      const initialSettings = (await readSettings()).structuredContent
      expect(initialSettings).toMatchObject({
        destination: 'backend_profile',
        configuration_revision: expect.any(String),
        using_configuration_file: true,
        save_required: false,
      })
      const reply = await admin.readResource({ uri: actionCatalogUri })
      const resource = reply.contents[0]
      if (!('text' in resource)) throw new Error('Expected the admin catalog')
      const adminCatalog = actionCatalogSchema.parse(JSON.parse(resource.text))
      expect(adminCatalog.coverage).toBe('complete')
      expect(adminCatalog.actions.map(({ tool }) => tool)).not.toContain(
        'get_active_workflow'
      )
      expect(
        adminCatalog.actions.find(({ tool }) => tool === 'register_executable')
          ?.prerequisites
      ).toEqual(
        ['configuration_digest', 'configuration_revision'].map((argument) => ({
          argument,
          from: { tool: 'describe_service', path: [argument] },
        }))
      )
      const registration = await admin.callTool({
        name: 'register_executable',
        arguments: {
          section_path: [],
          entry: 'Desktop registration',
          configuration_digest: result.structuredContent?.configuration_digest,
          configuration_revision: initialSettings?.configuration_revision,
          definition: {},
        },
      })
      expect(registration.structuredContent?.result).toMatchObject({
        entry_path: ['Desktop registration'],
        destination: 'backend_profile',
        save_required: false,
        registry_refreshed: true,
      })
      const refreshed = await platform.callTool({
        name: 'describe_service',
        arguments: {},
      })
      expect(refreshed.structuredContent?.configuration_digest).not.toBe(
        result.structuredContent?.configuration_digest
      )
      const afterRegistration = (await readSettings()).structuredContent
      const staleSession = await admin.callTool({
        name: 'update_executable',
        arguments: {
          section_path: [],
          entry: 'Desktop registration',
          definition: {},
          configuration_digest: afterRegistration?.configuration_digest,
          configuration_revision: initialSettings?.configuration_revision,
        },
      })
      expect(staleSession.structuredContent?.error).toMatchObject({
        code: 'stale_configuration',
      })
      const update = {
        section_path: [],
        entry: 'Desktop registration',
        definition: {
          Marker: {
            value: 'updated',
            default_value: 'updated',
            documentation: '',
            editor: { kind: 'text' },
          },
        },
        configuration_digest: refreshed.structuredContent?.configuration_digest,
        configuration_revision: afterRegistration?.configuration_revision,
      }
      const stale = await admin.callTool({
        name: 'update_executable',
        arguments: {
          ...update,
          configuration_digest: result.structuredContent?.configuration_digest,
        },
      })
      expect(stale.structuredContent?.error).toMatchObject({
        code: 'stale_configuration',
      })
      const missing = await admin.callTool({
        name: 'update_executable',
        arguments: { ...update, entry: 'Missing registration' },
      })
      expect(missing.structuredContent?.error).toMatchObject({
        code: 'configuration_entry_not_found',
      })
      const saved = await admin.callTool({
        name: 'update_executable',
        arguments: update,
      })
      expect(saved.structuredContent?.result).toMatchObject({
        entry_path: ['Desktop registration'],
        registry_refreshed: true,
        added_types: [],
        updated_types: [],
        removed_types: [],
      })
      const configuration = await admin.callTool({
        name: 'describe_service',
        arguments: { configuration_path: [] },
      })
      expect(configuration.structuredContent?.configuration).toMatchObject({
        Greeting: { value: 'hello' },
        'Desktop registration': { Marker: { value: 'updated' } },
      })
      expect(configuration.structuredContent?.configuration_digest).not.toBe(
        refreshed.structuredContent?.configuration_digest
      )
      const current = await platform.callTool({
        name: 'get_active_workflow',
        arguments: {},
      })
      expect(current.structuredContent?.revision).toBeTruthy()
      const position = { x: 0, y: 0 }
      const first = await platform.callTool({
        name: 'add_workflow_node',
        arguments: {
          document: current.structuredContent?.document,
          type: 'mock::Stage',
          id: 'existing',
          settings: { name: 'Existing stage', position },
        },
      })
      expect(first.isError).toBeFalsy()
      const second = await platform.callTool({
        name: 'add_workflow_node',
        arguments: {
          document: first.structuredContent?.document,
          type: 'mock::Stage',
          id: 'new',
          settings: { name: 'New stage', position },
        },
      })
      expect(second.isError).toBeFalsy()
      const group = await platform.callTool({
        name: 'add_workflow_group',
        arguments: {
          document: second.structuredContent?.document,
          id: 'new_group',
          position,
        },
      })
      expect(group.isError).toBeFalsy()
      const document = group.structuredContent?.document as {
        workflow: { nodes: Record<string, { position: typeof position }> }
      }
      expect(document.workflow.nodes['0'].position).toEqual(position)
      expect(document.workflow.nodes['1'].position).not.toEqual(position)
      expect(document.workflow.nodes['2'].position).not.toEqual(position)

      const page = await app.firstWindow()
      await settings
        .getByRole('button', { name: 'Cancel', exact: true })
        .click()
      await expect(settings).toBeHidden()
      const notice = page
        .locator('article[role=alert]')
        .filter({ hasText: 'MCP:' })
      const apply = {
        document,
        revision: current.structuredContent?.revision,
      }
      const applied = await platform.callTool({
        name: 'apply_active_workflow',
        arguments: apply,
      })
      expect(applied.isError).toBeFalsy()
      await expect(notice).toContainText('MCP: Added 3 nodes')
      await expect(notice).toHaveClass(/\bsuccess\b/)
      await expect(notice).toBeVisible()
      await expect(notice).toHaveCount(0, { timeout: 4000 })

      const staleEdit = await platform.callTool({
        name: 'apply_active_workflow',
        arguments: apply,
      })
      expect(staleEdit.structuredContent?.error).toMatchObject({
        code: 'workflow_conflict',
      })
      await expect(notice).toHaveCount(0)

      const appliedDocument = applied.structuredContent?.document as {
        workflow: { nodes: Record<string, { name?: string }> }
      }
      const currentEdit = {
        document: appliedDocument,
        revision: applied.structuredContent?.revision,
      }
      const unchanged = await platform.callTool({
        name: 'apply_active_workflow',
        arguments: currentEdit,
      })
      expect(unchanged.isError).toBeFalsy()
      await expect(notice).toHaveCount(0)

      const operations = [
        {
          action: 'update',
          node: 'existing',
          settings: { name: 'Renamed stage' },
        },
        {
          action: 'update',
          node: 'existing',
          settings: { position: { x: 50, y: 120 } },
        },
        {
          action: 'group',
          id: 'batch_group',
          name: 'Batch group',
          nodes: ['new'],
        },
      ]
      const preview = (
        revision: unknown,
        edits: Record<string, unknown>[] = operations
      ) =>
        platform.callTool({
          name: 'preview_active_workflow_graph',
          arguments: { revision, operations: edits },
        })
      const revision = unchanged.structuredContent?.revision
      const failed = await preview(revision, [
        ...operations,
        { action: 'remove', node: 'missing' },
      ])
      expect(failed.structuredContent?.error).toMatchObject({
        code: 'unknown_node',
      })
      const proposal = await preview(revision)
      expect(proposal.isError).toBeFalsy()
      expect(proposal.structuredContent).toMatchObject({
        changes: [
          {
            path: [],
            nodes: [
              {
                id: 'existing',
                change: 'updated',
                fields: ['name', 'position'],
              },
              { id: 'new', change: 'removed' },
              { id: 'batch_group', change: 'added' },
            ],
            edges: [],
          },
        ],
        revision,
      })
      await expect(
        page.getByText('Existing stage', { exact: true })
      ).toBeVisible()
      const renamed = await platform.callTool({
        name: 'apply_active_workflow',
        arguments: {
          document: proposal.structuredContent?.document,
          revision: proposal.structuredContent?.revision,
          summary: 'Renamed the existing stage',
        },
      })
      expect(renamed.isError).toBeFalsy()
      await expect(notice).toContainText('MCP: Renamed the existing stage')
      await expect(
        page.getByRole('group', { name: 'Batch group', exact: true })
      ).toBeVisible()
      const stalePreview = await preview(revision)
      expect(stalePreview.structuredContent?.error).toMatchObject({
        code: 'workflow_conflict',
      })

      const stepHistory = (
        scope: 'graph' | 'dashboard',
        direction: 'undo' | 'redo',
        revision: unknown
      ) =>
        platform.callTool({
          name: 'step_active_history',
          arguments: { scope, direction, revision },
        })
      const beforeUndo = renamed.structuredContent?.revision
      const undone = await stepHistory('graph', 'undo', beforeUndo)
      expect(undone.structuredContent).toMatchObject({
        changed: true,
        history: { can_redo: true },
        document: { workflow: { nodes: { '0': { position } } } },
      })
      await expect(
        page.getByText('Existing stage', { exact: true })
      ).toBeVisible()
      await expect(
        page.getByRole('group', { name: 'Batch group', exact: true })
      ).toHaveCount(0)
      const staleUndo = await stepHistory('graph', 'undo', beforeUndo)
      expect(staleUndo.structuredContent?.error).toMatchObject({
        code: 'workflow_conflict',
      })
      const redone = await stepHistory(
        'graph',
        'redo',
        undone.structuredContent?.revision
      )
      expect(redone.structuredContent).toMatchObject({
        changed: true,
        document: {
          workflow: { nodes: { '0': { position: { x: 50, y: 120 } } } },
        },
      })
      await expect(
        page.getByText('Renamed stage', { exact: true })
      ).toBeVisible()
      await expect(
        page.getByRole('group', { name: 'Batch group', exact: true })
      ).toBeVisible()

      const readGraph = (args: Record<string, unknown> = {}) =>
        platform.callTool({ name: 'get_active_graph_nodes', arguments: args })
      const navigateGraph = (args: Record<string, unknown>) =>
        platform.callTool({ name: 'navigate_active_graph', arguments: args })
      const ids = ['existing', 'batch_group']
      const list = await readGraph({ ids, limit: 1 })
      expect(list.structuredContent).toMatchObject({
        path: [],
        total: 2,
        next_offset: 1,
        nodes: [{ id: 'existing' }],
      })
      const initialGraphRevision = list.structuredContent?.revision
      expect(
        (await readGraph({ ids, offset: 1, revision: initialGraphRevision }))
          .structuredContent
      ).toMatchObject({
        next_offset: null,
        nodes: [{ id: 'batch_group', subnetwork: true }],
      })
      const inside = await navigateGraph({
        revision: initialGraphRevision,
        operation: 'enter',
        id: 'batch_group',
      })
      expect(inside.structuredContent).toMatchObject({ path: ['batch_group'] })
      expect((await readGraph()).structuredContent).toMatchObject({
        path: ['batch_group'],
        nodes: [{ id: 'new', selected: false }],
      })
      expect(
        (await readGraph({ offset: 1, revision: initialGraphRevision }))
          .structuredContent?.error
      ).toMatchObject({
        code: 'workflow_conflict',
      })
      const selected = await navigateGraph({
        revision: inside.structuredContent?.revision,
        operation: 'select',
        ids: ['new'],
      })
      expect(selected.structuredContent).toMatchObject({
        selected: ['new'],
        history: { can_undo: false, can_redo: false },
      })
      const outside = await navigateGraph({
        revision: selected.structuredContent?.revision,
        operation: 'up',
      })
      expect(outside.structuredContent).toMatchObject({ path: [] })

      const savedGraph = first.structuredContent?.document as {
        workflow: { nodes: Record<string, { name?: string }> }
      }
      savedGraph.workflow.nodes['0'].name = 'Adaptive mesh refinement'
      const refinementPath = join(
        workflowDirectory,
        'mesh-refinement.network.json'
      )
      await writeFile(refinementPath, JSON.stringify(savedGraph))
      savedGraph.workflow.nodes['0'].name = 'Parallel mesh partitioning'
      await writeFile(
        join(workflowDirectory, 'mesh-partitioning.network.json'),
        JSON.stringify(savedGraph)
      )
      const ambiguous = await platform.callTool({
        name: 'open_saved_workflow',
        arguments: { query: 'mesh' },
      })
      expect(ambiguous.structuredContent).toMatchObject({
        status: 'choose_workflow',
        matches: [
          { reference: { name: 'mesh-partitioning.network.json' } },
          { reference: { name: 'mesh-refinement.network.json' } },
        ],
      })
      await expect(
        page.getByText('Renamed stage', { exact: true })
      ).toBeVisible()

      const found = await platform.callTool({
        name: 'search_saved_workflows',
        arguments: { query: 'adaptive refinement' },
      })
      const matches = found.structuredContent?.matches as {
        reference: unknown
      }[]
      expect(matches).toEqual([
        {
          collection: 'Local workflow directory',
          reference: expect.objectContaining({
            name: 'mesh-refinement.network.json',
          }),
        },
      ])
      const originalFile = await readFile(refinementPath, 'utf8')
      await writeFile(refinementPath, originalFile + '\n')
      const staleFile = await platform.callTool({
        name: 'open_saved_workflow',
        arguments: { reference: matches[0].reference },
      })
      expect(staleFile.structuredContent?.error).toMatchObject({
        code: 'workflow_conflict',
      })
      await expect(
        page.getByText('Renamed stage', { exact: true })
      ).toBeVisible()
      await writeFile(refinementPath, originalFile)
      const opened = await platform.callTool({
        name: 'open_saved_workflow',
        arguments: { reference: matches[0].reference },
      })
      expect(opened.structuredContent).toMatchObject({
        status: 'opened',
        name: 'mesh-refinement.network.json',
      })
      await expect(
        page.getByText('Adaptive mesh refinement', { exact: true })
      ).toBeVisible()
      await expect(
        page.getByText('MCP: Opened mesh-refinement.network.json', {
          exact: true,
        })
      ).toBeVisible()

      const readActions = async () => {
        const { contents } = await platform.readResource({
          uri: actionCatalogUri,
        })
        const resource = contents[0]
        if (!('text' in resource))
          throw new Error('Expected action catalog JSON')
        return actionCatalogSchema.parse(JSON.parse(resource.text))
      }
      const graphCatalog = await readActions()
      expect(graphCatalog.context.surface).toBe('graph')
      const save = graphCatalog.actions.find(
        ({ tool }) => tool === 'save_active_workflow'
      )!
      const [requirement] = save.prerequisites
      expect(requirement).toEqual({
        argument: 'revision',
        from: { tool: 'get_active_workflow', path: ['revision'] },
      })
      const beforeEdit = await platform.callTool({
        name: requirement.from.tool,
        arguments: {},
      })
      const advertisedRevision =
        beforeEdit.structuredContent?.[requirement.from.path[0]]
      expect(typeof advertisedRevision).toBe('string')
      const draft = structuredClone(beforeEdit.structuredContent?.document) as {
        workflow: { nodes: Record<string, { name: string }> }
      }
      draft.workflow.nodes['0'].name = 'Save draft'
      const edited = await platform.callTool({
        name: 'apply_active_workflow',
        arguments: { revision: advertisedRevision, document: draft },
      })
      expect(edited.isError).toBeFalsy()
      const staleSave = await platform.callTool({
        name: save.tool,
        arguments: { [requirement.argument]: advertisedRevision },
      })
      expect(staleSave.structuredContent?.error).toMatchObject({
        code: 'workflow_conflict',
      })
      expect(await readFile(refinementPath, 'utf8')).toBe(originalFile)
      const saveDraftUndo = await stepHistory(
        'graph',
        'undo',
        edited.structuredContent?.revision
      )
      expect(saveDraftUndo.structuredContent).toMatchObject({ changed: true })
      await expect(
        page.getByText('Adaptive mesh refinement', { exact: true })
      ).toBeVisible()

      await page
        .getByRole('button', { name: 'Dashboard editor', exact: true })
        .click()
      const dashboard = page.getByRole('dialog')
      await dashboard.getByRole('button', { name: 'Rename dashboard' }).click()
      await dashboard
        .getByRole('textbox', { name: 'Dashboard name' })
        .fill('MCP history')
      await dashboard.getByRole('button', { name: 'Save name' }).click()

      const dashboardState = await platform.callTool({
        name: 'get_active_dashboard',
        arguments: {},
      })
      expect(dashboardState.structuredContent).toMatchObject({
        shown: true,
        editing: true,
        can_undo: true,
      })
      const dashboardCatalog = await readActions()
      expect(dashboardCatalog.context.surface).toBe('dashboard_editor')
      expect(dashboardCatalog.actions.map(({ tool }) => tool)).toContain(
        'get_active_dashboard'
      )
      expect(dashboardCatalog.actions.map(({ tool }) => tool)).not.toContain(
        'save_active_workflow'
      )
      const graphWhileEditing = await readGraph()
      expect(graphWhileEditing.structuredContent).toMatchObject({
        path: [],
        nodes: expect.arrayContaining([
          expect.objectContaining({ label: 'Adaptive mesh refinement' }),
        ]),
      })
      const cannotNavigate = await navigateGraph({
        revision: graphWhileEditing.structuredContent?.revision,
        operation: 'up',
      })
      expect(cannotNavigate.structuredContent?.error).toMatchObject({
        code: 'canvas_busy',
      })
      await expect(
        dashboard.getByText('MCP history', { exact: true })
      ).toBeVisible()
      const unrelatedUndo = await stepHistory(
        'dashboard',
        'undo',
        redone.structuredContent?.revision
      )
      expect(unrelatedUndo.structuredContent?.error).toMatchObject({
        code: 'dashboard_conflict',
      })
      const dashboardUndo = await stepHistory(
        'dashboard',
        'undo',
        dashboardState.structuredContent?.revision
      )
      expect(dashboardUndo.structuredContent).toMatchObject({
        changed: true,
        can_redo: true,
      })
      await expect(
        dashboard.getByText('MCP history', { exact: true })
      ).toHaveCount(0)
      const dashboardRedo = await stepHistory(
        'dashboard',
        'redo',
        dashboardUndo.structuredContent?.revision
      )
      expect(dashboardRedo.structuredContent).toMatchObject({ changed: true })
      await expect(
        dashboard.getByText('MCP history', { exact: true })
      ).toBeVisible()
      await dashboard
        .getByRole('navigation', { name: 'Editor views' })
        .getByRole('button', { name: 'Graph editor', exact: true })
        .click()
      const fixture = JSON.parse(
        await readFile('test_files/protocol-mock/example-workflow.json', 'utf8')
      )
      const removedEdgeWorkflow = {
        version: 1,
        registry: fixture.registry,
        registries: fixture.registries,
        workflow: {
          nodes: {
            0: { kind: 'registered', id: 'writer', type: 'mock::Executable' },
            1: { kind: 'registered', id: 'target', type: 'mock::LocalFile' },
          },
          edges: {
            0: {
              source: { node: 'writer', port: 'Completed' },
              target: { node: 'target', port: 'Produced by' },
            },
          },
        },
      }
      await writeFile(
        join(workflowDirectory, 'incompatible-ports.network.json'),
        JSON.stringify(removedEdgeWorkflow)
      )
      let imported: Awaited<ReturnType<typeof platform.callTool>> | undefined
      await expect
        .poll(async () => {
          imported = await platform.callTool({
            name: 'open_saved_workflow',
            arguments: { query: 'incompatible-ports.network.json' },
          })
          const error = imported.structuredContent?.error as
            | { code: string }
            | undefined
          return error?.code
        })
        .not.toBe('workflow_conflict')
      expect(imported?.structuredContent).toMatchObject({
        status: 'opened',
        removed_edges: [
          { edge_id: '0', message: expect.stringContaining('Type mismatch') },
        ],
      })
      await expect(page.locator('.svelte-flow__edge')).toHaveCount(0)
    } finally {
      await Promise.all([platform.close(), admin.close()])
    }

    await app.close()
    app = await launch()
    settings = await openSettings()
    await expect(
      settings.getByText(url + '/mcp', { exact: true })
    ).toBeVisible()
    await expect(
      settings.getByText(url + '/backend/mcp', { exact: true })
    ).toBeVisible()
    expect(
      (await readFile(join(userData, 'mcp-token'), 'utf8')).trim() === token
    ).toBe(true)
    await settings
      .getByRole('textbox', { name: 'Backend MCP command' })
      .fill(JSON.stringify([process.execPath, companion]))
    await settings.getByRole('button', { name: 'Save', exact: true }).click()
    await expect
      .poll(async () => {
        let current: Client | undefined
        try {
          current = await connect(url + '/backend/mcp', token)
          return (await current.listTools()).tools[0]?.name
        } catch {
          // The old companion can close between connecting and listing tools.
          return ''
        } finally {
          await current?.close().catch(() => undefined)
        }
      })
      .toBe('profile')
    const native = await connect(url + '/backend/mcp', token)
    try {
      const answer = await native.callTool({ name: 'profile', arguments: {} })
      expect(answer.content).toEqual([
        { type: 'text', text: JSON.stringify([process.execPath, backend]) },
      ])
    } finally {
      await native.close()
    }

    await settings
      .getByRole('textbox', { name: 'Backend MCP command' })
      .fill('')
    await settings
      .getByRole('textbox', { name: 'Backend command', exact: true })
      .fill(
        JSON.stringify([
          process.execPath,
          join(process.cwd(), 'test_files/protocol-mock/backend.cjs'),
        ])
      )
    await settings.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
      settings.getByText('The selected backend has no MCP descriptor.')
    ).toBeVisible()
    await expect(
      settings.getByText(url + '/mcp', { exact: true })
    ).toBeVisible()

    const automatic = settings.getByRole('checkbox', {
      name: 'Start backend MCP automatically',
    })
    await expect(automatic).toBeEnabled()
    await expect(automatic).toBeChecked()
    await automatic.press('Space')
    await expect(automatic).not.toBeChecked()
    await settings.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
      settings.getByText(url + '/backend/mcp', { exact: true })
    ).toBeHidden()
    expect(
      (
        await fetch(url + '/backend/mcp', {
          headers: { Authorization: 'Bearer ' + token },
        })
      ).status
    ).toBe(404)

    const enabled = settings.getByRole('checkbox', {
      name: 'Enable MCP servers',
    })
    await expect(enabled).toBeEnabled()
    await expect(enabled).toBeChecked()
    await enabled.press('Space')
    await expect(enabled).not.toBeChecked()
    await settings.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
      settings.getByRole('button', { name: 'Copy Codex configuration' })
    ).toBeHidden()
    await expect
      .poll(async () => {
        const response = await fetch(url + '/mcp').catch(() => null)
        await response?.body?.cancel()
        return response === null
      })
      .toBe(true)
  } finally {
    await app.close()
  }
})
