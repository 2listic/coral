import { connect, localPort } from './desktopMcp'
import { _electron as electron, expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { dashboardKey, templateDashboard } from '../src/lib/dashboard/layout'

import {
  assistantScene,
  backendConfiguration,
  fixtureProvider,
  writePiProfile,
} from './fixtures/workflow-assistant'

test('Pi proposes a canvas edit and the dashboard only shows an explicitly placed assistant', async ({}, info) => {
  const {
    provider,
    assistant,
    sidebar,
    settings,
    draft,
    page,
    backendProfile,
    file,
    propose,
    apply,
    close,
  } = await assistantScene(info)
  try {
    const piSummary = settings
      .getByRole('region', { name: 'Pi profile' })
      .locator('summary')
    await piSummary.click()
    await expect(
      settings.getByRole('button', { name: 'Reload Pi profile' })
    ).toBeHidden()
    await piSummary.click()
    await draft()
    const search = sidebar.getByTestId('sidebar-search')
    await assistant.getByRole('button', { name: 'Minimize assistant' }).click()
    await expect(
      assistant.getByRole('textbox', { name: 'Message' })
    ).toBeHidden()
    await search.fill('Stage')
    await expect(sidebar.getByTestId('sidebar-node').first()).toBeVisible()
    await assistant.getByRole('button', { name: 'Expand assistant' }).click()
    await expect(search).toBeHidden()
    await expect(
      assistant.getByRole('textbox', { name: 'Message' })
    ).toHaveValue('Add a stage')
    await assistant.getByRole('button', { name: 'Restore assistant' }).click()
    await expect(search).toHaveValue('Stage')
    await search.clear()
    await propose()
    const node = await apply()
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
    const modelContext = (
      input: (typeof provider.requests)[number]['input']
    ) => {
      const prefix = 'Coral editor context: '
      const text = input
        .flatMap(
          (item) => (item as { content?: { text?: string }[] }).content ?? []
        )
        .findLast(({ text }) => text?.startsWith(prefix))?.text
      if (!text)
        throw new Error('Expected the editor context in the model request')
      return JSON.parse(text.slice(prefix.length))
    }
    const graphActions = modelContext(provider.requests[0].input).action_catalog
    expect(graphActions.coverage).toBe('complete')
    expect(graphActions.context).toEqual({ surface: 'graph' })
    expect(graphActions.actions).toContainEqual({
      tool: 'preview_active_workflow_save',
      prerequisites: [
        {
          argument: 'revision',
          from: { tool: 'get_active_workflow', path: ['revision'] },
        },
      ],
    })
    expect(
      graphActions.actions.map(({ tool }: { tool: string }) => tool)
    ).not.toContain('save_active_workflow')
    const offeredTools = provider.requests[0].tools.map(({ name }) => name)
    for (const { tool, prerequisites } of graphActions.actions) {
      expect(offeredTools).toContain(tool)
      for (const { from } of prerequisites)
        expect(offeredTools).toContain(from.tool)
    }
    expect(offeredTools).toEqual(
      expect.arrayContaining([
        'get_active_graph_nodes',
        'inspect_active_instance',
        'inspect_workflow_run',
        'prepare_active_dashboard_run',
        'preview_workflow_artifact',
        'edit_workflow_graph',
        'edit_workflow_dashboard',
        'propose_workflow',
        'add_configuration_entry',
      ])
    )
    for (const action of [
      'apply_active_workflow',
      'save_active_workflow',
      'submit_workflow',
      'submit_active_dashboard_run',
      'write_active_parameter_resource',
    ])
      expect(offeredTools).not.toContain(action)
    expect(JSON.stringify(provider.requests[1].input)).toContain('mock::Stage')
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
    const log = assistant.getByRole('log')
    await expect(log.getByRole('columnheader').locator('strong')).toHaveText(
      'Stage'
    )
    await expect(log.getByRole('link')).toHaveCount(1)
    await expect(log.getByRole('link', { name: 'Guide' })).toHaveAttribute(
      'href',
      'https://example.org/guide'
    )
    await expect(log).toContainText('<img src=x onerror=alert(1)>')
    await expect(log.locator('img')).toHaveCount(0)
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
    expect(JSON.stringify(provider.requests[9].input)).toContain(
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
    await expect.poll(() => readFile(file, 'utf8')).toContain('"ai_assistant"')
    await expect(assistant).toBeVisible()
    await open('Open')
    await expect(
      dashboard
        .getByTestId('workflow-assistant')
        .getByRole('textbox', { name: 'Message' })
    ).toBeVisible()
    await expect(assistant).toHaveCount(0)
    await dashboard.getByRole('button', { name: 'Heart', exact: true }).click()
    const heartAssistant = dashboard.getByTestId('workflow-assistant')
    await expect(
      heartAssistant.getByRole('button', {
        name: /Expand assistant|Minimize assistant/,
      })
    ).toHaveCount(0)
    const firstDashboardRequest = provider.requests.length
    await heartAssistant
      .getByRole('textbox', { name: 'Message' })
      .fill('Use another series in the bottom-left plot')
    await heartAssistant.getByRole('button', { name: 'Send' }).click()
    await expect
      .poll(() => provider.requests.length)
      .toBe(firstDashboardRequest + 4)
    const context = modelContext(provider.requests[firstDashboardRequest].input)
    expect(context).toMatchObject({
      view_name: 'Heart',
      panels: expect.arrayContaining([
        expect.objectContaining({
          id: 'bottom-left',
          widgets: expect.arrayContaining([
            expect.objectContaining({ id: 'heart-pressure' }),
          ]),
        }),
      ]),
      action_catalog: {
        context: {
          surface: 'dashboard',
          view_path: expect.arrayContaining(['heart']),
        },
        actions: expect.arrayContaining([
          { tool: 'get_active_dashboard', prerequisites: [] },
        ]),
      },
    })
    expect(
      JSON.stringify(provider.requests[firstDashboardRequest + 1].input)
    ).toContain('Ventricular pressures')
    const diagnostics = provider.requests[
      firstDashboardRequest + 3
    ].input.flatMap(({ type, output }) =>
      type === 'function_call_output' && output ? [output] : []
    )
    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.stringContaining('"node_path":["missing"]'),
        expect.stringContaining('"next_offset"'),
      ])
    )
    await expect(heartAssistant.getByRole('log')).not.toContainText(
      'Coral editor context:'
    )
  } finally {
    await close()
  }
})
test('Pi registers a dynamic executable in a workflow without a launch configuration file', async ({}, info) => {
  const xdg = info.outputPath('config')
  const profileFile = resolve(xdg, 'dealiix/orchestrator.json')
  const workflowFile = info.outputPath('workflow.json')
  const piProfile = info.outputPath('pi-profile')
  const backend = resolve('backends/python/src/orchestrator')
  const leaf = (value: string) => ({
    ...backendConfiguration.Greeting,
    value,
    default_value: value,
  })
  const configuration = {
    General: { runs_directory: leaf(info.outputPath('runs')) },
    Hosts: {
      local: {
        connection: leaf('Local'),
        root: leaf(info.outputPath('work')),
        directories: {
          workdir: leaf(info.outputPath('work')),
          rundir: leaf(info.outputPath('host-runs')),
        },
      },
    },
    Executables: {},
    'Default node settings': { Parameters: { Parameters: {} } },
  }
  const profile = { backend: { id: 'orchestrator' }, configuration }
  const profileContents = JSON.stringify(profile)
  await mkdir(dirname(profileFile), { recursive: true })
  await mkdir(info.outputPath('work'), { recursive: true })
  await writeFile(profileFile, profileContents)
  await writeFile(
    workflowFile,
    JSON.stringify({
      version: 1,
      registry: 'orchestrator',
      registries: { orchestrator: {} },
      workflow: { nodes: {}, edges: {} },
    })
  )
  const env = {
    ...process.env,
    E2E_TEST: '1',
    ELECTRON_USERDATA: info.outputPath('userdata'),
    CORAL_BACKEND_COMMAND: JSON.stringify([backend]),
    CORAL_CONFIGURATION: '',
    XDG_CONFIG_HOME: xdg,
    XDG_STATE_HOME: info.outputPath('state'),
    PI_CODING_AGENT_DIR: piProfile,
    OPENAI_API_KEY: '',
  }
  const discovery = JSON.parse(
    execFileSync(backend, ['exchange'], {
      env,
      encoding: 'utf8',
      input: JSON.stringify({ version: 1, operation: 'describe' }),
    })
  )
  expect(discovery.error).toBeUndefined()
  const instanceArguments = [
    resolve('e2e/fixtures/text-to-csv.py'),
    resolve('README.md'),
    '{output:table}',
  ]
  const instanceOutputs = [{ id: 'table', port_id: 'table' }]
  const addPython = {
    name: 'add_workflow_node',
    arguments: JSON.stringify({
      type: 'orchestrator::RunPythonScript',
      id: 'run_python',
      settings: {
        name: 'Read text with Python',
        file_outputs: instanceOutputs,
        configuration: { arguments: JSON.stringify(instanceArguments) },
      },
    }),
  }
  const propose = { name: 'propose_workflow', arguments: '{}' }
  const addOutput = {
    name: 'add_workflow_node',
    arguments: JSON.stringify({
      type: 'orchestrator::LocalFile',
      id: 'output_table',
      settings: {
        name: 'CSV output',
        configuration: {
          path: 'table.csv',
          location: 'rundir',
          target: 'RunPythonScript',
          input_file: false,
          output_file: true,
        },
      },
    }),
  }
  const connectOutput = {
    name: 'connect_workflow_ports',
    arguments: JSON.stringify({
      source: { node: 'run_python', port: 'table' },
      target: { node: 'output_table', port: 'Produced by' },
    }),
  }
  const instanceProposal = [
    addPython,
    addOutput,
    connectOutput,
    propose,
    undefined,
  ]
  const provider = await fixtureProvider(
    {
      name: 'add_configuration_entry',
      arguments: JSON.stringify({
        section_path: ['Executables'],
        entry: 'RunPythonScript',
        configuration_digest: discovery.result.__backend.configuration_digest,
        definition: {
          target: leaf('local'),
          kind: leaf('General executable'),
          node_id: leaf('RunPythonScript'),
          binary: leaf('/usr/bin/python3'),
          instance_file_ports: leaf('true'),
          instance_argv: leaf('true'),
        },
      }),
    },
    [...instanceProposal, ...instanceProposal, ...instanceProposal]
  )
  try {
    await writePiProfile(piProfile, provider.endpoint)
    const app = await electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env,
    })
    try {
      const page = await app.firstWindow()
      const reopenWorkflow = async () => {
        await page.getByTestId('import-graph-input').setInputFiles(workflowFile)
      }
      await reopenWorkflow()
      await expect(page.getByText('New graph was loaded').last()).toBeVisible()

      const assistant = page.getByTestId('workflow-assistant')
      await assistant
        .getByRole('button', { name: 'Toggle AI Assistant sidebar' })
        .click()
      await assistant
        .getByRole('textbox', { name: 'Message' })
        .fill('Create RunPythonScript with dynamic file ports and arguments')
      await assistant.getByRole('button', { name: 'Send' }).click()
      await expect(assistant.getByRole('log')).toContainText(
        'Updated the workflow backend configuration.'
      )
      const added = provider.requests[2].input.findLast(
        ({ type }) => type === 'function_call_output'
      )
      expect(added?.output).toContain(
        '"added_types":["orchestrator::RunPythonScript"]'
      )
      expect(added?.output).toContain('"destination":"active_workflow"')
      expect(added?.output).toContain('"save_required":true')
      await expect(
        page
          .getByTestId('sidebar')
          .getByText('RunPythonScript', { exact: true })
      ).toBeVisible()
      const described = await page.evaluate(async () => {
        const reply = await window.electron.workflow.exchange({
          version: 1,
          operation: 'describe',
        })
        return 'result' in reply && reply.operation === 'describe'
          ? reply.result['orchestrator::RunPythonScript']
          : undefined
      })
      expect(described).toMatchObject({
        dynamic_ports: {
          inputs: expect.any(Object),
          outputs: expect.any(Object),
        },
        configuration: { arguments: { value: '[]' } },
      })
      expect(await readFile(profileFile, 'utf8')).toBe(profileContents)

      const proposeInstance = async () => {
        const requestCount = provider.requests.length
        await assistant
          .getByRole('textbox', { name: 'Message' })
          .fill(
            'Add a RunPythonScript node with a table output and the script arguments'
          )
        await assistant.getByRole('button', { name: 'Send' }).click()
        await expect
          .poll(() => provider.requests.length)
          .toBe(requestCount + instanceProposal.length)
        const proposal = provider.requests
          .at(-1)
          ?.input.findLast(
            ({ type }) => type === 'function_call_output'
          )?.output
        expect(proposal).toContain('ready for user approval')
        await expect(
          assistant.getByRole('button', { name: 'Apply to workflow' })
        ).toBeVisible()
      }
      const instance = page.getByRole('group', {
        name: 'Read text with Python',
        exact: true,
      })
      await proposeInstance()
      await assistant.getByRole('button', { name: 'Discard' }).click()
      await expect(instance).toHaveCount(0)
      await proposeInstance()
      await page.getByRole('button', { name: 'Add empty group' }).click()
      await page.getByLabel('Network node name').fill('Concurrent edit')
      await page.getByRole('button', { name: 'Create', exact: true }).click()
      await assistant.getByRole('button', { name: 'Apply to workflow' }).click()
      await expect(assistant.getByText(/The canvas changed/)).toBeVisible()
      await expect(instance).toHaveCount(0)
      const concurrentGroup = page.getByRole('group', {
        name: 'Concurrent edit',
        exact: true,
      })
      await expect(concurrentGroup).toBeVisible()
      // Wait for the dialog to leave the DOM before testing undo.
      await expect(page.locator('#create-network-node')).toHaveCount(0)
      await page.keyboard.press(
        process.platform === 'darwin' ? 'Meta+z' : 'Control+z'
      )
      await expect(concurrentGroup).toHaveCount(0)

      await proposeInstance()
      await assistant.getByRole('button', { name: 'Apply to workflow' }).click()
      await expect(instance).toBeVisible()

      await page.getByTitle('File', { exact: true }).click()
      await page
        .getByRole('menu')
        .getByRole('button', { name: 'Save', exact: true })
        .click()
      await expect
        .poll(async () => {
          const saved = JSON.parse(await readFile(workflowFile, 'utf8'))
          return saved.backend_configuration?.configuration.Executables
            .RunPythonScript
        })
        .toMatchObject({
          instance_file_ports: { value: 'true' },
          instance_argv: { value: 'true' },
        })
      const saved = JSON.parse(await readFile(workflowFile, 'utf8'))
      expect(Object.values(saved.workflow.nodes)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: 'run_python',
            configuration: expect.objectContaining({
              arguments: JSON.stringify(instanceArguments),
            }),
            file_outputs: instanceOutputs,
          }),
        ])
      )
      await reopenWorkflow()
      await expect(instance).toBeVisible()
      await expect(
        page
          .getByTestId('sidebar')
          .getByText('RunPythonScript', { exact: true })
      ).toBeVisible()
      expect(await readFile(profileFile, 'utf8')).toBe(profileContents)
    } finally {
      await app.close()
    }
  } finally {
    provider.close()
  }
})

test('opens native Pi from the dashboard chat and keeps the terminal when hidden', async ({}, info) => {
  test.skip(
    process.platform === 'win32',
    'The fixture uses a POSIX Pi launcher.'
  )
  const file = info.outputPath('native-pi-workflow.json')
  const profile = info.outputPath('selected-pi-profile')
  const launcher = info.outputPath('installed-pi.mjs')
  const cli = resolve(
    'node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js'
  )
  const provider = await fixtureProvider()
  await mkdir(dirname(file), { recursive: true })
  try {
    await writePiProfile(profile, provider.endpoint)
    const extensions = resolve(profile, 'extensions')
    await mkdir(extensions)
    await writeFile(
      resolve(extensions, 'coral-test.ts'),
      `
      export default (pi) => pi.registerCommand('coral-test', {
        description: 'Open the native Pi test panel',
        handler: async (_args, ctx) => {
          await ctx.ui.custom((_tui, _theme, _keys, close) => ({
            render: () => ['Native Pi extension panel'],
            invalidate() {},
            handleInput() { close() },
          }))
        },
      })
    `
    )
    await writeFile(
      launcher,
      `#!/usr/bin/env node
process.argv.splice(2, 0, '--offline', '--no-session')
await import(${JSON.stringify(pathToFileURL(cli).href)})
`,
      { mode: 0o700 }
    )
    const workflow = JSON.parse(
      await readFile(resolve('examples/workflows/dashboard-mock.json'), 'utf8')
    )
    const dashboard = templateDashboard('execution_left')
    dashboard.panels[0].items.push({ id: 'pi-chat', kind: 'ai_assistant' })
    workflow.extensions = {
      ...workflow.extensions,
      [dashboardKey]: {
        version: 1,
        default_view: 'overview',
        views: { overview: dashboard },
      },
    }
    await writeFile(file, JSON.stringify(workflow))
    const app = await electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        DEALIIX_E2E_BACKGROUND: '1',
        ELECTRON_USERDATA: info.outputPath('userdata'),
        CORAL_BACKEND_COMMAND: JSON.stringify([
          process.execPath,
          resolve('backends/mock/src/backend.cjs'),
        ]),
        CORAL_PI_EXECUTABLE: launcher,
        PI_CODING_AGENT_DIR: info.outputPath('default-pi-profile'),
      },
    })
    try {
      const page = await app.firstWindow()
      await page.getByTestId('import-graph-input').setInputFiles(file)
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
      await settings
        .getByRole('button', { name: 'Cancel', exact: true })
        .click()
      await page
        .getByRole('navigation', { name: 'Editor views' })
        .getByRole('button', { name: 'Dashboard', exact: true })
        .click()
      const chat = page
        .getByRole('dialog', { name: 'native-pi-workflow.json' })
        .getByTestId('workflow-assistant')
      const open = chat.getByRole('button', { name: 'Open Pi' })
      await expect(chat.getByRole('textbox', { name: 'Message' })).toBeVisible()
      await open.click()
      const panel = page.getByRole('dialog', { name: 'Pi', exact: true })
      const screen = panel.locator('.xterm-rows')
      await expect(
        panel.getByText(dirname(file), { exact: true })
      ).toBeVisible()
      await expect(screen).toContainText('workflow-test')
      const input = panel.getByRole('textbox', { name: 'Pi terminal input' })
      await input.pressSequentially('/coral-test')
      await input.press('Enter')
      await expect(screen).toContainText('Native Pi extension panel')
      await panel.getByRole('button', { name: 'Hide Pi' }).click()
      await expect(panel).toBeHidden()
      await expect(chat.getByRole('textbox', { name: 'Message' })).toBeVisible()
      await open.click()
      await expect(screen).toContainText('Native Pi extension panel')
      await panel.getByRole('button', { name: 'End session' }).click()
      await expect(
        panel.getByRole('button', { name: 'Start Pi' })
      ).toBeVisible()
      expect(provider.requests).toHaveLength(0)
    } finally {
      await app.close()
    }
  } finally {
    provider.close()
  }
})

test('desktop MCP and Pi describe the Browser mock selected in Frontend Settings', async ({}, info) => {
  const userData = info.outputPath('userdata')
  const profile = info.outputPath('pi-profile')
  const port = await localPort()
  await mkdir(userData, { recursive: true })
  const provider = await fixtureProvider('describe')
  try {
    await writePiProfile(profile, provider.endpoint)
    const app = await electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: userData,
        CORAL_BACKEND_COMMAND: JSON.stringify([
          process.execPath,
          resolve('backends/mock/src/backend.cjs'),
        ]),
        OPENAI_API_KEY: '',
        PI_CODING_AGENT_DIR: profile,
      },
    })
    try {
      const page = await app.firstWindow()
      await page.getByTitle('Settings', { exact: true }).click()
      await page
        .getByRole('menu')
        .getByRole('button', { name: 'Frontend Settings' })
        .click()
      const settings = page.locator('#frontend-settings-modal')
      await expect(
        settings.getByRole('checkbox', { name: 'Enable MCP' })
      ).toBeChecked()
      await settings.getByLabel('MCP port', { exact: true }).fill(String(port))
      await settings.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(
        settings.getByText(`http://127.0.0.1:${port}/mcp`, { exact: true })
      ).toBeVisible()
      await settings.getByLabel('Backend', { exact: true }).selectOption('mock')
      await settings.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(
        page.getByRole('group', { name: 'Generate samples', exact: true })
      ).toBeVisible()
      const token = (
        await readFile(resolve(userData, 'mcp-token'), 'utf8')
      ).trim()
      const client = await connect(`http://127.0.0.1:${port}/mcp`, token)
      try {
        const reply = await client.callTool({
          name: 'describe_service',
          arguments: {},
        })
        expect(reply.structuredContent?.id).toBe('browser-demo')
      } finally {
        await client.close()
      }
      const assistant = page.getByTestId('workflow-assistant')
      await assistant
        .getByRole('button', { name: 'Toggle AI Assistant sidebar' })
        .click()
      await assistant
        .getByRole('textbox', { name: 'Message' })
        .fill('Which backend is active?')
      await assistant.getByRole('button', { name: 'Send' }).click()
      await expect(assistant.getByRole('log')).toContainText(
        'Read backend information.'
      )
      const output = provider.requests[1].input.findLast(
        ({ type }) => type === 'function_call_output'
      )?.output
      expect(JSON.parse(output ?? '{}').id).toBe('browser-demo')
    } finally {
      await app.close()
    }
  } finally {
    provider.close()
  }
})
