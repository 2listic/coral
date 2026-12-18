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
    const copied = await app.evaluate(
      () =>
        (globalThis as typeof globalThis & { copiedMcpConfiguration: string })
          .copiedMcpConfiguration
    )
    const token = (await readFile(join(userData, 'mcp-token'), 'utf8')).trim()
    expect(copied.includes('Bearer ' + token)).toBe(true)
    expect(copied).toContain('[mcp_servers.dealiix-workflow]')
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
      const registration = await admin.callTool({
        name: 'register_executable',
        arguments: {
          section_path: [],
          entry: 'Desktop registration',
          configuration_digest: result.structuredContent?.configuration_digest,
          definition: {},
        },
      })
      expect(registration.structuredContent?.result).toMatchObject({
        entry_path: ['Desktop registration'],
        registry_refreshed: true,
      })
      const refreshed = await platform.callTool({
        name: 'describe_service',
        arguments: {},
      })
      expect(refreshed.structuredContent?.configuration_digest).not.toBe(
        result.structuredContent?.configuration_digest
      )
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

      appliedDocument.workflow.nodes['0'].name = 'Renamed stage'
      const renamed = await platform.callTool({
        name: 'apply_active_workflow',
        arguments: {
          ...currentEdit,
          revision: unchanged.structuredContent?.revision,
          summary: 'Renamed the existing stage',
        },
      })
      expect(renamed.isError).toBeFalsy()
      await expect(notice).toContainText('MCP: Renamed the existing stage')
      expect(document.workflow.nodes['1'].position).not.toEqual(
        document.workflow.nodes['2'].position
      )

      const savedGraph = first.structuredContent
        ?.document as typeof appliedDocument
      savedGraph.workflow.nodes['0'].name = '4C alveolar wall deformation'
      const alveolarPath = join(workflowDirectory, 'lung-alveolar.network.json')
      await writeFile(alveolarPath, JSON.stringify(savedGraph))
      savedGraph.workflow.nodes['0'].name = 'Regional lung ventilation'
      await writeFile(
        join(workflowDirectory, 'lung-ventilation.network.json'),
        JSON.stringify(savedGraph)
      )
      const ambiguous = await platform.callTool({
        name: 'open_saved_workflow',
        arguments: { query: 'lung' },
      })
      expect(ambiguous.structuredContent).toMatchObject({
        status: 'choose_workflow',
        matches: [
          { reference: { name: 'lung-alveolar.network.json' } },
          { reference: { name: 'lung-ventilation.network.json' } },
        ],
      })
      await expect(
        page.getByText('Renamed stage', { exact: true })
      ).toBeVisible()

      const found = await platform.callTool({
        name: 'search_saved_workflows',
        arguments: { query: 'alveolar wall' },
      })
      const matches = found.structuredContent?.matches as {
        reference: unknown
      }[]
      expect(matches).toEqual([
        {
          collection: 'Local workflow directory',
          reference: expect.objectContaining({
            name: 'lung-alveolar.network.json',
          }),
        },
      ])
      const opened = await platform.callTool({
        name: 'open_saved_workflow',
        arguments: { reference: matches[0].reference },
      })
      expect(opened.structuredContent).toMatchObject({
        status: 'opened',
        name: 'lung-alveolar.network.json',
      })
      await expect(
        page.getByText('4C alveolar wall deformation', { exact: true })
      ).toBeVisible()
      await expect(
        notice.filter({ hasText: 'MCP: Opened lung-alveolar.network.json' })
      ).toBeVisible()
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
        const current = await connect(url + '/backend/mcp', token).catch(
          () => undefined
        )
        if (!current) return ''
        try {
          return (await current.listTools()).tools[0]?.name
        } finally {
          await current.close()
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
