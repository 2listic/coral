import { _electron as electron, expect, test } from '@playwright/test'
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { dirname, resolve } from 'node:path'

const backendConfiguration = {
  Greeting: {
    default_value: 'hello',
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
    value: 'hello',
  },
}

async function fixtureProvider() {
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
      name: 'update_executable',
      arguments: JSON.stringify({
        section_path: ['Executables'],
        entry: 'Stage',
        definition: {},
        configuration_digest: 'unused-after-staging',
      }),
    },
    { name: 'propose_workflow', arguments: '{}' },
    undefined,
    {
      name: 'register_executable',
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
    const call = calls[index]
    const text =
      index < 6
        ? 'Added a stage to the proposed workflow.'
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

test('Pi proposes a canvas edit and the dashboard only shows an explicitly placed assistant', async ({}, info) => {
  const file = info.outputPath('dashboard-mock.json')
  const backendProfile = info.outputPath('backend-profile.json')
  await mkdir(dirname(file), { recursive: true })
  await copyFile(resolve('examples/workflows/dashboard-mock.json'), file)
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
            baseUrl: provider.endpoint,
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
    const app = await electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: info.outputPath('userdata'),
        DEALIIX_BACKEND_COMMAND: JSON.stringify([
          process.execPath,
          resolve('test_files/protocol-mock/backend.cjs'),
        ]),
        DEALIIX_CONFIGURATION: backendProfile,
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
      await settings.getByRole('button', { name: 'Reload Pi profile' }).click()
      await expect(
        settings.getByRole('region', { name: 'Pi profile' })
      ).toContainText('dealiix-fixture/workflow-test')
      await settings
        .getByRole('button', { name: 'Cancel', exact: true })
        .click()
      await assistant
        .getByRole('textbox', { name: 'Message' })
        .fill('Add a stage')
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
      const node = page.getByRole('button', {
        name: 'Configure Assistant stage',
      })
      await expect(node).toHaveCount(0)
      await assistant.getByRole('button', { name: 'Apply to workflow' }).click()
      await expect(node).toBeVisible()
      await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
      await page.keyboard.press(
        process.platform === 'darwin' ? 'Meta+z' : 'Control+z'
      )
      await expect(node).toHaveCount(0)
      await expect(page.locator('.svelte-flow__edge')).toHaveCount(0)
      expect(provider.requests).toHaveLength(6)
      expect(provider.requests[0]).toMatchObject({
        model: 'workflow-test',
        authorization: 'Bearer pi-profile-fixture',
      })
      expect(provider.requests[0].tools.map(({ name }) => name).sort()).toEqual(
        [
          'add_workflow_node',
          'connect_workflow_ports',
          'describe_backend_configuration',
          'describe_node',
          'get_active_workflow',
          'propose_workflow',
          'register_executable',
          'search_nodes',
          'update_executable',
        ]
      )
      expect(JSON.stringify(provider.requests[1].input)).toContain(
        'mock::Stage'
      )
      expect(JSON.stringify(provider.requests[4].input)).toContain(
        'Configure backend types before staging workflow changes'
      )
      expect(JSON.stringify(provider.requests[5].input)).toContain(
        'ready for user approval'
      )

      await assistant
        .getByRole('textbox', { name: 'Message' })
        .fill('Register an executable for later use')
      await assistant.getByRole('button', { name: 'Send' }).click()
      await expect(assistant.getByRole('log')).toContainText(
        'Saved the backend configuration.'
      )
      await expect(
        assistant.getByRole('button', { name: 'Stop', exact: true })
      ).toHaveCount(0)
      await expect(
        assistant.getByRole('button', { name: 'Apply to workflow' })
      ).toHaveCount(0)
      expect(
        JSON.parse(await readFile(backendProfile, 'utf8')).configuration[
          'Assistant executable'
        ].command.value
      ).toBe('/bin/echo')
      expect(JSON.stringify(provider.requests[8].input)).toContain(
        'There are no canvas edits to approve.'
      )

      const open = (action: 'Open' | 'Configure') =>
        page
          .getByRole('navigation', { name: 'Editor views' })
          .getByRole('button', {
            name: action === 'Open' ? 'Dashboard' : 'Dashboard editor',
            exact: true,
          })
          .click()
      const dashboard = page.getByRole('dialog', {
        name: 'dashboard-mock.json',
      })
      await open('Open')
      await expect(dashboard).toBeVisible()
      await expect(page.getByTestId('workflow-assistant')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(assistant).toBeVisible()
      await open('Configure')
      await expect(assistant).toHaveCount(0)
      const palette = dashboard.getByRole('complementary', {
        name: 'Dashboard palette',
      })
      await palette
        .getByRole('button', { name: 'AI Assistant', exact: true })
        .dragTo(dashboard.locator('[data-panel="inputs"]'))
      await expect(dashboard.getByTestId('workflow-assistant')).toBeVisible()
      await dashboard
        .getByRole('navigation', { name: 'Editor views' })
        .getByRole('button', { name: 'Graph editor', exact: true })
        .click()
      await expect
        .poll(() => readFile(file, 'utf8'))
        .toContain('"ai_assistant"')
      await expect(assistant).toBeVisible()
      await open('Open')
      await expect(
        dashboard
          .getByTestId('workflow-assistant')
          .getByRole('textbox', { name: 'Message' })
      ).toBeVisible()
      await expect(assistant).toHaveCount(0)
    } finally {
      await app.close()
    }
  } finally {
    provider.close()
  }
})
