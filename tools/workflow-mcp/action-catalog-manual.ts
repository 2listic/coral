import { format } from 'prettier'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import type { McpServer } from '@modelcontextprotocol/server'
import {
  actionCatalogSchema,
  actionCatalogUri,
} from '../../protocol/actionCatalog.ts'
import { describeDesktopActions } from '../../src/lib/stores/desktopActionCatalog.ts'
import {
  createAdministrationServer,
  registerConfigurationTools,
} from './src/administrationServer.ts'
import { Backend, executionSchemaUrl } from './src/backend.ts'
import type { JsonObject } from './src/backend.ts'
import { createWorkflowServer } from './src/workflowServer.ts'

const cwd = process.cwd()
const scratch = await mkdtemp(join(tmpdir(), 'coral-catalog-manual-'))
process.env.XDG_CONFIG_HOME = join(scratch, 'config')
process.env.XDG_STATE_HOME = join(scratch, 'state')
delete process.env.CORAL_SETTINGS_PRESET

async function useServer<T>(
  server: McpServer,
  use: (client: Client) => Promise<T>
) {
  const client = new Client({ name: 'coral-catalog-manual', version: '1.0.0' })
  const [local, remote] = InMemoryTransport.createLinkedPair()
  try {
    await server.connect(remote)
    await client.connect(local)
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

async function readCatalog(client: Client) {
  const reply = await client.readResource({ uri: actionCatalogUri })
  const value = reply.contents.find(({ uri }) => uri === actionCatalogUri)
  if (!value || !('text' in value))
    throw new Error('Missing Coral action catalog')
  return actionCatalogSchema.parse(JSON.parse(value.text))
}

async function describeService(client: Client) {
  const reply = await client.callTool({
    name: 'describe_service',
    arguments: {},
  })
  if (reply.isError) throw new Error(JSON.stringify(reply.structuredContent))
  return reply.structuredContent as {
    id: string
    operations: string[]
    features?: string[]
  }
}

async function writePage(relative: string, lines: string[]) {
  const path = join(cwd, 'site/src/content/docs', relative)
  const expected = await format(lines.join('\n'), { parser: 'markdown' })
  if (process.argv.includes('--check')) {
    if ((await readFile(path, 'utf8')) !== expected)
      throw new Error(
        `${relative} is outdated. Regenerate it with npm run docs:actions.`
      )
  } else await writeFile(path, expected)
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
const cell = (value: string) =>
  value.replaceAll('|', '&#124;').replaceAll('\n', ' ')
const row = (cells: string[]) => '| ' + cells.map(cell).join(' | ') + ' |'

try {
  const operations: string[] = JSON.parse(
    await readFile(executionSchemaUrl, 'utf8')
  ).$defs.operation.enum
  const registry = await useServer(
    createWorkflowServer(registryMock),
    async (client) => ({
      capabilities: await describeService(client),
      tools: await listTools(client),
    })
  )
  const demo = await useServer(createWorkflowServer(demoMock), describeService)
  const orchestrator = await useServer(
    createWorkflowServer(python),
    describeService
  )

  // Render the desktop surface with a dashboard open and a save destination available.
  const desktop = async ({ action }: JsonObject) => {
    if (action !== 'action_catalog')
      throw new Error('Unexpected request in the documentation fixture')
    return describeDesktopActions(true, { shown: true }, true)
  }
  const desktopView = await useServer(
    createWorkflowServer(registryMock, desktop),
    async (client) => ({
      catalog: await readCatalog(client),
      tools: await listTools(client),
    })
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
  const tools = [...new Set(variants.flat().map(({ name }) => name))].sort()

  await writePage('manual/extend/action-reference.md', [
    '---',
    'title: Coral actions and MCP tools',
    '---',
    '',
    'This reference uses the v1 execution service schema, the action catalog and MCP tool discovery. The tables describe the capabilities of the documented configuration. Use `describe_service` for the capabilities of your selected backend.',
    '',
    '## Execution service',
    '',
    row(['Contract operation', 'Python orchestrator (default profile)']),
    row(['---', '---']),
    ...operations.map((id) =>
      row([code(id), mark(orchestrator.operations.includes(id))])
    ),
    '',
    '## Desktop action prerequisites',
    '',
    `The resource ${code(actionCatalogUri)} declares ${code('coverage: ' + desktopView.catalog.coverage)}. It describes selected desktop tools. Omitted tools may still be available. Use \`tools/list\` for tools and argument schemas.`,
    '',
    row(['Tool', 'Required input source']),
    row(['---', '---']),
    ...desktopView.catalog.actions.map(({ tool, prerequisites }) =>
      row([
        code(tool),
        prerequisites
          .map(
            ({ argument, from }) =>
              code(argument) +
              ' from ' +
              code(from.tool) +
              ' → ' +
              code(from.path.join('.'))
          )
          .join(', ') || '—',
      ])
    ),
    '',
    '## Registered MCP tools',
    '',
    'Descriptions and availability come from `tools/list` in each server mode. The Pi assistant uses a subset of its endpoint’s tools.',
    '',
    row([
      'Tool',
      'Description',
      'Standalone',
      'Desktop',
      'Assistant endpoint',
      'Administration',
    ]),
    row(['---', '---', '---', '---', '---', '---']),
    ...tools.map((name) => {
      const registrations = variants.map((entries) =>
        entries.find((entry) => entry.name === name)
      )
      return row([
        code(name),
        registrations.find((entry) => entry?.description)?.description ?? '—',
        ...registrations.map((entry) => mark(entry !== undefined)),
      ])
    }),
    '',
  ])

  await writePage('developers/action-catalog-fixtures.md', [
    '---',
    'title: Action catalog fixtures',
    '---',
    '',
    'These mock capabilities support test and demo workflows. The product reference is in the [MCP manual](../../manual/extend/action-reference/).',
    '',
    row(['Contract operation', 'Protocol mock', 'Browser demo mock']),
    row(['---', '---', '---']),
    ...operations.map((id) =>
      row([
        code(id),
        mark(registry.capabilities.operations.includes(id)),
        mark(demo.operations.includes(id)),
      ])
    ),
    '',
  ])
  console.log(
    `Rendered ${tools.length} MCP tools and ${operations.length} contract operations.`
  )
} finally {
  await rm(scratch, { recursive: true, force: true })
}
