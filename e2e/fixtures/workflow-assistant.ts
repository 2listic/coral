import { _electron as electron, expect, type TestInfo } from '@playwright/test'
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { dirname, resolve } from 'node:path'
import { dashboardKey, templateDashboard } from '../../src/lib/dashboard/layout'

export const backendConfiguration = {
  Greeting: {
    default_value: 'hello',
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
    value: 'hello',
  },
}

type ToolCall = { name: string; arguments: string }
const readSettings = {
  name: 'describe_backend_configuration',
  arguments: '{}',
}

export async function fixtureProvider(
  registration?: ToolCall | 'describe',
  followup: (ToolCall | undefined)[] = []
) {
  const digest =
    'sha256:' +
    createHash('sha256')
      .update(JSON.stringify(backendConfiguration))
      .digest('hex')
  const calls = [
    {
      name: 'search_nodes',
      arguments: JSON.stringify({ query: 'mock::Stage' }),
    },
    {
      name: 'add_workflow_node',
      arguments: JSON.stringify({
        type: 'mock::Stage',
        id: 'assistant_stage',
        settings: { name: 'Assistant stage', position: { x: 250, y: 180 } },
      }),
    },
    {
      name: 'connect_workflow_ports',
      arguments: JSON.stringify({
        source: { node: 'prepared_stage', port: 'Completed' },
        target: { node: 'assistant_stage', port: 'After' },
      }),
    },
    {
      name: 'replace_configuration_entry',
      arguments: JSON.stringify({
        section_path: ['Executables'],
        entry: 'Stage',
        definition: {},
        configuration_digest: 'unused-after-staging',
        configuration_revision: 'unused-after-staging',
      }),
    },
    { name: 'propose_workflow', arguments: '{}' },
    undefined,
    readSettings,
    {
      name: 'add_configuration_entry',
      arguments: JSON.stringify({
        section_path: [],
        entry: 'Assistant executable',
        definition: {
          command: { ...backendConfiguration.Greeting, value: '/bin/echo' },
        },
        configuration_digest: digest,
      }),
    },
    { name: 'propose_workflow', arguments: '{}' },
    undefined,
    { name: 'get_active_dashboard', arguments: '{}' },
    { name: 'get_active_graph_nodes', arguments: '{"limit":1}' },
    { name: 'inspect_active_instance', arguments: '{"node_path":["missing"]}' },
  ]
  const requests: {
    model: string
    authorization?: string
    tools: { name: string }[]
    input: { type: string; output?: string }[]
  }[] = []
  const server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    requests.push({
      ...JSON.parse(body),
      authorization: request.headers.authorization,
    })
    const index = requests.length - 1
    let call =
      registration === 'describe'
        ? [{ name: 'describe_service', arguments: '{}' }][index]
        : registration
          ? [readSettings, registration, undefined, ...followup][index]
          : calls[index]
    if (call?.name === 'add_configuration_entry') {
      const output = requests[index].input.findLast(
        ({ type }) => type === 'function_call_output'
      )?.output
      const { configuration_revision } = JSON.parse(output ?? '{}')
      call = {
        ...call,
        arguments: JSON.stringify({
          ...JSON.parse(call.arguments),
          configuration_revision,
        }),
      }
    }
    const text =
      registration === 'describe'
        ? 'Read backend information.'
        : registration
          ? index < 3
            ? 'Updated the workflow backend configuration.'
            : 'Prepared the Python node proposal.'
          : index < 6
            ? 'Added a stage to the proposed workflow.'
            : index === 9
              ? [
                  'Saved the backend configuration.',
                  '',
                  '| **Stage** | Result |',
                  '| --- | --- |',
                  '| Echo | [Guide](https://example.org/guide) |',
                  '',
                  '<img src=x onerror=alert(1)>',
                  '',
                  '![pixel](https://example.org/pixel) [invalid](javascript:void) [credentials](https://user@example.org/)',
                ].join('\n')
              : 'Saved the backend configuration.'
    const item = call
      ? {
          type: 'function_call',
          id: 'fc_' + index,
          call_id: 'call_' + index,
          ...call,
        }
      : {
          type: 'message',
          id: 'msg_' + index,
          role: 'assistant',
          content: [{ type: 'output_text', text, annotations: [] }],
        }
    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const push = (type: string, value: object) =>
      response.write(
        `event: ${type}\ndata: ${JSON.stringify({ type, ...value })}\n\n`
      )
    push('response.created', { response: { id: 'resp_' + index } })
    push('response.output_item.added', {
      output_index: 0,
      item: { ...item, ...(call ? { arguments: '' } : { content: [] }) },
    })
    if (!call)
      push('response.output_text.delta', { output_index: 0, delta: text })
    push('response.output_item.done', { output_index: 0, item })
    push('response.completed', {
      response: { id: 'resp_' + index, status: 'completed', output: [item] },
    })
    response.end()
  })
  await new Promise<void>((ready, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', ready)
  })
  return {
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`,
    requests,
    close() {
      server.closeAllConnections()
      server.close()
    },
  }
}

export async function writePiProfile(profile: string, endpoint: string) {
  await mkdir(profile)
  await writeFile(
    resolve(profile, 'settings.json'),
    JSON.stringify({
      defaultProvider: 'dealiix-fixture',
      defaultModel: 'workflow-test',
    })
  )
  await writeFile(
    resolve(profile, 'models.json'),
    JSON.stringify({
      providers: {
        'dealiix-fixture': {
          baseUrl: endpoint,
          api: 'openai-responses',
          models: [{ id: 'workflow-test' }],
        },
      },
    })
  )
  await writeFile(
    resolve(profile, 'auth.json'),
    JSON.stringify({
      'dealiix-fixture': { type: 'api_key', key: 'pi-profile-fixture' },
    })
  )
}

export async function assistantScene(info: TestInfo) {
  const file = info.outputPath('dashboard-mock.json')
  const backendProfile = info.outputPath('backend-profile.json')
  await mkdir(dirname(file), { recursive: true })
  const workflow = JSON.parse(
    await readFile(resolve('examples/workflows/dashboard-mock.json'), 'utf8')
  )
  const overview = templateDashboard('execution_left')
  overview.panels[0].items.push({
    id: 'open-heart',
    kind: 'dashboard_link',
    label: 'Heart',
    view_id: 'heart',
  })
  workflow.extensions = {
    ...workflow.extensions,
    [dashboardKey]: {
      version: 1,
      default_view: 'overview',
      views: {
        overview,
        heart: {
          name: 'Heart',
          panels: [
            {
              id: 'chat',
              grid: { x: 0, y: 0, w: 12, h: 6 },
              items: [{ id: 'heart-assistant', kind: 'ai_assistant' }],
            },
            {
              id: 'bottom-left',
              label: 'Ventricular pressures',
              grid: { x: 0, y: 6, w: 6, h: 6 },
              items: [
                {
                  id: 'heart-pressure',
                  kind: 'local_csv_plot',
                  path: 'heart.csv',
                  x_column: 'time',
                  y_columns: ['pressure'],
                },
              ],
            },
          ],
        },
      },
    },
  }
  await writeFile(file, JSON.stringify(workflow))
  await writeFile(info.outputPath('heart.csv'), 'time,pressure\n0,70\n1,100\n')
  await writeFile(
    backendProfile,
    JSON.stringify({
      backend: { id: 'mock' },
      configuration: backendConfiguration,
    })
  )
  const provider = await fixtureProvider()
  try {
    const profile = info.outputPath('pi-profile')
    await writePiProfile(profile, provider.endpoint)
    const app = await electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: info.outputPath('userdata'),
        CORAL_BACKEND_COMMAND: JSON.stringify([
          process.execPath,
          resolve('test_files/protocol-mock/backend.cjs'),
        ]),
        CORAL_CONFIGURATION: backendProfile,
        OPENAI_API_KEY: '',
        PI_CODING_AGENT_DIR: info.outputPath('default-pi-profile'),
      },
    })
    try {
      const page = await app.firstWindow()
      await app.evaluate(({ dialog }, path) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [path],
        })
      }, file)
      const sidebar = page.getByTestId('sidebar')
      const assistant = sidebar.getByTestId('workflow-assistant')
      await expect(
        assistant.getByRole('button', { name: 'Toggle AI Assistant sidebar' })
      ).toBeVisible()
      await assistant
        .getByRole('button', { name: 'Toggle AI Assistant sidebar' })
        .click()
      await page.getByTitle('Import / Export', { exact: true }).click()
      await page
        .getByRole('button', { name: 'Import Graph', exact: true })
        .click()
      await expect(
        page.getByRole('button', { name: 'Configure Prepared stage' })
      ).toBeVisible()
      await page.getByTitle('Settings', { exact: true }).click()
      await page
        .getByRole('menu')
        .getByRole('button', { name: 'Frontend Settings' })
        .click()
      const settings = page.locator('#frontend-settings-modal')
      await settings
        .getByRole('textbox', { name: 'Pi profile directory' })
        .fill(profile)
      await settings.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(
        settings.getByRole('region', { name: 'Pi profile' })
      ).toContainText('dealiix-fixture/workflow-test')
      const persisted = await readFile(
        info.outputPath('userdata', 'frontend.config.json'),
        'utf8'
      )
      expect(JSON.parse(persisted)['Pi profile directory'].value).toBe(profile)
      expect(persisted).not.toContain('pi-profile-fixture')
      async function draft() {
        await settings
          .getByRole('button', { name: 'Reload Pi profile' })
          .click()
        await expect(
          settings.getByRole('region', { name: 'Pi profile' })
        ).toContainText('dealiix-fixture/workflow-test')
        await settings
          .getByRole('button', { name: 'Cancel', exact: true })
          .click()
        await assistant
          .getByRole('textbox', { name: 'Message' })
          .fill('Add a stage')
      }
      async function propose() {
        await assistant.getByRole('button', { name: 'Send' }).click()
        await expect(assistant.getByRole('log')).toContainText(
          'Added a stage to the proposed workflow.'
        )
        await expect(
          assistant.getByText('Add assistant_stage (mock::Stage)')
        ).toBeVisible()
        await expect(
          assistant.getByText(
            'Connect prepared_stage.Completed → assistant_stage.After'
          )
        ).toBeVisible()
      }
      async function apply() {
        const node = page.getByRole('button', {
          name: 'Configure Assistant stage',
        })
        await expect(node).toHaveCount(0)
        await assistant
          .getByRole('button', { name: 'Apply to workflow' })
          .click()
        await expect(node).toBeVisible()
        await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
        return node
      }
      async function close() {
        try {
          await app.close()
        } finally {
          provider.close()
        }
      }
      return {
        provider,
        sidebar,
        assistant,
        settings,
        page,
        backendProfile,
        file,
        draft,
        propose,
        apply,
        close,
      }
    } catch (err) {
      await app.close()
      throw err
    }
  } catch (err) {
    provider.close()
    throw err
  }
}
