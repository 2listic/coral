import { format } from 'prettier'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import type { McpServer } from '@modelcontextprotocol/server'
import { describeDesktopActions } from '../../src/lib/stores/desktopActionCatalog.ts'
import {
  createAdministrationServer,
  registerConfigurationTools,
} from './src/administrationServer.ts'
import { Backend } from './src/backend.ts'
import type { JsonObject } from './src/backend.ts'
import { createWorkflowServer } from './src/workflowServer.ts'

const cwd = process.cwd()
const scratch = await mkdtemp(join(tmpdir(), 'coral-catalog-manual-'))
process.env.XDG_CONFIG_HOME = join(scratch, 'config')
process.env.XDG_STATE_HOME = join(scratch, 'state')
delete process.env.CORAL_SETTINGS_PRESET

const clientInfo = { name: 'coral-catalog-manual', version: '1.0.0' }
async function useServer<T>(
  server: McpServer,
  use: (client: Client) => Promise<T>
) {
  const client = new Client(clientInfo)
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()
  try {
    await server.connect(serverTransport)
    await client.connect(clientTransport)
    return await use(client)
  } finally {
    await client.close()
    await server.close()
  }
}

async function listTools(client: Client) {
  const tools: Awaited<ReturnType<Client['listTools']>>['tools'] = []
  let cursor: string | undefined
  do {
    const page = await client.listTools({ cursor })
    tools.push(...page.tools)
    cursor = page.nextCursor
  } while (cursor)
  return tools
}

type Catalog = {
  version: 1
  backend: {
    id: string
    features: string[]
    operations: { id: string; advertised: boolean }[]
  }
  desktop: ReturnType<typeof describeDesktopActions>
}

async function readCatalog(client: Client) {
  const tool = await client.callTool({
    name: 'describe_coral_actions',
    arguments: {},
  })
  assert.ok(!tool.isError)
  const reply = await client.readResource({ uri: 'coral://actions/v1' })
  const raw = reply.contents[0]
  assert.equal(typeof raw.text, 'string')
  assert.deepEqual(JSON.parse(raw.text as string), tool.structuredContent)
  return tool.structuredContent as unknown as Catalog
}

const registryMock = new Backend(process.execPath, [
  join(cwd, 'test_files/protocol-mock/backend.cjs'),
])
const demoMock = new Backend(process.execPath, [
  join(cwd, 'test_files/protocol-mock/backend.cjs'),
  '--demo',
])
const python = new Backend(join(cwd, 'backend/orchestrator'), [])
const mark = (value: boolean) => (value ? 'Yes' : '—')
const code = (value: string) => '`' + value + '`'

try {
  const registry = await useServer(
    createWorkflowServer(registryMock),
    async (client) => ({
      catalog: await readCatalog(client),
      tools: await listTools(client),
    })
  )
  const demo = await useServer(createWorkflowServer(demoMock), readCatalog)
  const orchestrator = await useServer(
    createWorkflowServer(python),
    readCatalog
  )

  // A desktop fixture exercises the MCP transport without starting Electron or
  // publishing a real user's workflow, run IDs, configuration, or selection.
  const readResult = { view: 'sample-analysis', revision: 'fixture' }
  const descriptions = describeDesktopActions()
  let reads = 0
  const desktop = async (command: JsonObject) => {
    if (command.action === 'action_catalog')
      return { version: 1, actions: descriptions }
    assert.equal(command.action, 'read_action')
    assert.equal(command.id, 'dashboard_state')
    reads++
    return readResult
  }
  const desktopView = await useServer(
    createWorkflowServer(registryMock, desktop),
    async (client) => {
      const catalog = await readCatalog(client)
      assert.deepEqual(catalog.desktop, descriptions)
      const result = await client.callTool({
        name: 'read_desktop_action',
        arguments: { id: 'dashboard_state' },
      })
      assert.deepEqual(result.structuredContent, { result: readResult })
      const rejected = await client.callTool({
        name: 'read_desktop_action',
        arguments: { id: 'save' },
      })
      assert.equal(rejected.isError, true)
      assert.equal(reads, 1)
      return { catalog, tools: await listTools(client) }
    }
  )
  const assistantServer = createWorkflowServer(registryMock, desktop)
  registerConfigurationTools(
    assistantServer,
    registryMock,
    'describe_backend_configuration'
  )
  const assistant = await useServer(assistantServer, listTools)
  const admin = await useServer(
    createAdministrationServer(registryMock),
    listTools
  )
  const variants = [registry.tools, desktopView.tools, assistant, admin]
  const tools = new Map(variants.flat().map((entry) => [entry.name, entry]))
  const ids = [...tools.keys()].sort()
  for (const action of descriptions)
    assert.ok(desktopView.tools.some(({ name }) => name === action.tool))

  const markdown = [
    '---',
    'title: Coral actions and MCP tools',
    '---',
    '',
    'This reference is generated from MCP discovery and the v1 execution service schema.',
    'Availability is recorded for the reference fixtures. The current backend and desktop session determine which actions work in a live connection.',
    '',
    '## Backend operations',
    '',
    '| Contract operation | Protocol mock | Browser demo mock | Python orchestrator |',
    '| --- | --- | --- | --- |',
    ...orchestrator.backend.operations.map(
      ({ id }) =>
        '| ' +
        [
          code(id),
          ...[registry.catalog, demo, orchestrator].map(({ backend }) =>
            mark(
              backend.operations.some(
                (operation) => operation.id === id && operation.advertised
              )
            )
          ),
        ].join(' | ') +
        ' |'
    ),
    '',
    '## Backend features',
    '',
    ...[registry.catalog, demo, orchestrator].map(
      ({ backend }) =>
        '- ' +
        code(backend.id) +
        ' — ' +
        (backend.features.length
          ? backend.features.slice().sort().map(code).join(', ')
          : 'None advertised')
    ),
    '',
    '## Frontend read actions',
    '',
    'The desktop publishes these descriptors alongside its handlers.',
    'Clients can discover them with `describe_coral_actions` or read `coral://actions/v1`.',
    '',
    '| Action ID | Existing MCP tool | Purpose |',
    '| --- | --- | --- |',
    ...desktopView.catalog.desktop.map(
      ({ id, tool, description }) =>
        '| ' + [code(id), code(tool), description].join(' | ') + ' |'
    ),
    '',
    '## Registered MCP tools',
    '',
    'These names come from `tools/list` for the four server modes. Backend capabilities and revision checks still apply to individual calls.',
    '',
    '| Tool | Standalone | Desktop | Assistant | Administration |',
    '| --- | --- | --- | --- | --- |',
    ...ids.map(
      (id) =>
        '| ' +
        [
          code(id),
          ...variants.map((entries) =>
            mark(entries.some(({ name }) => name === id))
          ),
        ].join(' | ') +
        ' |'
    ),
    '',
  ].join('\n')
  const output = await format(markdown, { parser: 'markdown' })
  const destination = join(
    cwd,
    'site/src/content/docs/manual/extend/action-reference.md'
  )
  if (process.argv.includes('--check'))
    assert.equal(
      await readFile(destination, 'utf8'),
      output,
      'Regenerate the action reference with npm run docs:actions'
    )
  else await writeFile(destination, output)
  console.log(
    `Verified ${ids.length} MCP tool names and ${orchestrator.backend.operations.length} contract operations.`
  )
} finally {
  await rm(scratch, { recursive: true, force: true })
}
