import { toolEffects } from '../../protocol/assistantToolEffects.ts'
import { format } from 'prettier'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import type { McpServer } from '@modelcontextprotocol/server'
import {
  actionCatalogGuidance,
  actionCatalogSchema,
  actionCatalogUri,
} from '../../protocol/actionCatalog.ts'
import { describeDesktopActions } from '../../src/lib/stores/desktopActionCatalog.ts'
import { createAdministrationServer } from './src/administrationServer.ts'
import { Backend, executionSchemaUrl } from './src/backend.ts'
import type { JsonObject } from './src/backend.ts'
import { findCompanion } from './src/companion.ts'
import { registerOrchestratorBash } from './src/orchestratorBash.ts'
import { createWorkflowServer } from './src/workflowServer.ts'

const cwd = process.cwd()
const scratch = await mkdtemp(join(tmpdir(), 'coral-catalog-manual-'))
process.env.XDG_CONFIG_HOME = join(scratch, 'config')
process.env.XDG_STATE_HOME = join(scratch, 'state')
delete process.env.CORAL_SETTINGS_PRESET
delete process.env.DEALIIX_SETTINGS_PRESET
delete process.env.CORAL_DEFAULT_SETTINGS_PRESET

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

  // The reference combines snapshots from several surfaces. No single editor
  // state offers both graph navigation and dashboard run controls.
  let dashboard: Parameters<typeof describeDesktopActions>[0]['dashboard'] = {
    shown: false,
  }
  const desktop = async ({ action, endpoint }: JsonObject) => {
    if (action !== 'action_catalog')
      throw new Error('Unexpected request in the documentation fixture')
    return describeDesktopActions({
      endpoint: endpoint === 'assistant' ? endpoint : undefined,
      operations,
      configurable: true,
      dashboard,
      canSave: !dashboard?.editing,
      canNavigate: !dashboard?.shown,
      canEdit: !dashboard?.editing,
      canStepGraph: !dashboard?.editing,
      canOpen: true,
      canRunEditorAction: true,
    })
  }
  const desktopView = await useServer(
    createWorkflowServer(registryMock, desktop),
    async (client) => ({
      catalog: await readCatalog(client),
      tools: await listTools(client),
    })
  )
  const assistant = await useServer(
    createWorkflowServer(registryMock, desktop, async () => ({})),
    async (client) => {
      dashboard = {
        shown: true,
        revision: 'page',
        files: [
          {
            node_path: ['1'],
            label: 'File',
            path: '',
            optional: true,
            status: 'checking',
            needs_selection: false,
          },
        ],
      }
      const page = await readCatalog(client)
      dashboard = {
        shown: true,
        revision: 'draft',
        editing: true,
        can_undo: true,
      }
      return {
        tools: await listTools(client),
        page,
        editor: await readCatalog(client),
      }
    }
  )
  const requirements = new Map<string, Set<string>>()
  for (const snapshot of [
    desktopView.catalog,
    assistant.page,
    assistant.editor,
  ]) {
    for (const { tool, prerequisites } of snapshot.actions) {
      for (const { argument, from, when } of prerequisites) {
        const sources = requirements.get(tool) ?? new Set<string>()
        sources.add(
          (when ? code(when.scope) + ' scope, ' : '') +
            code(argument) +
            ' from ' +
            code(from.tool) +
            ' → ' +
            code(from.path.join('.'))
        )
        requirements.set(tool, sources)
      }
    }
  }
  const companion = await findCompanion({
    command: [join(cwd, 'backend/orchestrator')],
  })
  const admin = await useServer(
    createAdministrationServer(
      registryMock,
      undefined,
      undefined,
      undefined,
      companion?.kind === 'configuration-admin' && companion.bash
        ? registerOrchestratorBash
        : undefined
    ),
    listTools
  )
  const variants = [registry.tools, desktopView.tools, assistant.tools, admin]
  const tools = [...new Set(variants.flat().map(({ name }) => name))].sort()
  const assistantToolNames = new Set(assistant.tools.map(({ name }) => name))
  for (const name of toolEffects.keys()) {
    if (!assistantToolNames.has(name))
      throw new Error(`The Pi allowlist contains an unregistered tool: ${name}`)
  }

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
    `The resource ${code(actionCatalogUri)} declares ${code('coverage: ' + desktopView.catalog.coverage)}. ${actionCatalogGuidance} Use \`tools/list\` for tools and argument schemas.`,
    '',
    'These input sources combine graph, dashboard and dashboard editor examples with all contract operations enabled. Administration uses `describe_service` for configuration fields. Standalone administration writes require only the digest for concurrency control.',
    '',
    row(['Tool', 'Required input source']),
    row(['---', '---']),
    ...[...requirements]
      .sort(([a], [b]) => a.localeCompare(b, 'en'))
      .map(([tool, sources]) => row([code(tool), [...sources].join('<br>')])),
    '',
    '## Registered MCP tools',
    '',
    'Endpoint codes come from `tools/list`. **S** is Standalone, **D** is Desktop, **A** is the in-process Assistant endpoint, and **B** is the Python orchestrator administration companion. Bash import and export are available when its manifest enables them. The Pi column shows the effect assigned by Coral for the integrated chat. An em dash means the tool is outside the chat’s allowlist. Pi additionally uses its internal `propose_workflow` action. It validates staged edits and offers them for approval.',
    '',
    row(['Tool', 'Description', 'Modes', 'Pi']),
    row(['---', '---', '---', '---']),
    ...tools.map((name) => {
      const registrations = variants.map((entries) =>
        entries.find((entry) => entry.name === name)
      )
      return row([
        code(name),
        registrations.find((entry) => entry?.description)?.description ?? '—',
        ['S', 'D', 'A', 'B'].filter((_, i) => registrations[i]).join(' '),
        toolEffects.get(name) ?? '—',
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
