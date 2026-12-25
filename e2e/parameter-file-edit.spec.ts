import {
  actionCatalogSchema,
  actionCatalogUri,
} from '../protocol/actionCatalog'
import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

test('edits the embedded ADAN56 parameters from inside a CORAL graph', async ({}, info) => {
  const profile = info.outputPath('backend.json')
  const graph = info.outputPath('adan56.network.json')
  const socketDirectory = await mkdtemp('/tmp/coral-resource-')
  const socket = join(socketDirectory, 'session.sock')
  await mkdir(dirname(profile), { recursive: true })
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
  // Start with a published resource revision, independent of the mock defaults.
  const leaf = (value: string, pattern_description = '[Anything]') => ({
    value,
    default_value: value,
    documentation: '',
    pattern: '0',
    pattern_description,
  })
  await mkdir(profile + '.parameters')
  await writeFile(
    profile + '.parameters/1',
    JSON.stringify({
      'Time step': leaf('0.001'),
      Archive: leaf('false', '[Bool]'),
      Method: leaf('steady', '[Selection steady|dynamic|adaptive ]'),
      Greeting: leaf('hello'),
    })
  )
  const child = {
    backend: { id: 'coral', plugin: 'fixture' },
    workflow: {
      nodes: {
        0: {
          type: 'std::string',
          node_type: 'elementary_constructor',
          name: 'Application request',
          value: 'demo-controls',
          parameter_resource: true,
          position: { x: 100, y: 100 },
        },
      },
      edges: {},
    },
  }
  await writeFile(
    graph,
    JSON.stringify({
      version: 1,
      backend: { id: 'mock' },
      workflow: {
        nodes: {
          0: {
            type: 'std::string',
            name: 'Time from orchestrator',
            value: '0.004',
            position: { x: 100, y: 100 },
          },
          1: {
            type: 'mock::Child',
            node_type: 'network',
            name: 'ADAN56',
            value: child,
            position: { x: 500, y: 100 },
          },
        },
        edges: {},
      },
    })
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      CORAL_MCP_SOCKET: socket,
      ELECTRON_USERDATA: info.outputPath('userdata'),
      CORAL_CONFIGURATION: profile,
      CORAL_BACKEND_COMMAND: JSON.stringify([
        process.execPath,
        resolve('test_files/protocol-mock/backend.cjs'),
      ]),
    },
  })
  const client = new Client({ name: 'parameter-resource-test', version: '1' })
  try {
    const page = await app.firstWindow()
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [filePath],
      })
    }, graph)
    const sidebar = page.getByTestId('sidebar')
    await sidebar.hover()
    await expect(
      sidebar.getByTestId('sidebar-node').filter({ hasText: 'Model controls' })
    ).toBeVisible()
    await page.getByTestId('flow-canvas').hover()
    await page.getByTitle('Import / Export', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    const source = page.getByRole('group', {
      name: 'Time from orchestrator',
      exact: true,
    })
    await expect(source.getByRole('textbox')).toHaveValue('0.004')
    // A primitive's value is edited on its port: with no other setting, it has no configuration.
    await expect(
      source.getByRole('button', { name: 'Configure Time from orchestrator' })
    ).toHaveCount(0)
    await expect(source.getByRole('textbox')).toBeEditable()
    const parent = page.getByRole('group', { name: 'ADAN56', exact: true })
    const openChild = () => parent.getByTitle('Open subnetwork').click()
    const back = () =>
      page.getByRole('button', { name: 'Back', exact: true }).click()
    const timeStep = 'time_step'
    const parentInput = parent
      .locator('.input-port')
      .filter({ hasText: 'Time step' })
      .locator('.svelte-flow__handle')
    await expect(parentInput).toHaveCount(0)
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          resolve('dist-electron/tools/workflow-mcp/server.mjs'),
          '--desktop-socket',
          socket,
        ],
      })
    )
    const { contents } = await client.readResource({ uri: actionCatalogUri })
    const resource = contents[0]
    if (!('text' in resource)) throw new Error('Expected catalog JSON')
    const catalog = actionCatalogSchema.parse(JSON.parse(resource.text))
    expect(catalog.coverage).toBe('complete')
    expect(
      catalog.actions.find(
        ({ tool }) => tool === 'write_active_parameter_resource'
      )?.prerequisites
    ).toEqual([
      {
        argument: 'revision',
        from: { tool: 'read_active_parameter_resource', path: ['revision'] },
      },
      {
        argument: 'expected_revision',
        from: {
          tool: 'read_active_parameter_resource',
          path: ['resource_revision'],
        },
      },
    ])
    const node_path = ['1', '0']
    const read = await client.callTool({
      name: 'read_active_parameter_resource',
      arguments: { node_path },
    })
    expect(read.structuredContent).toMatchObject({
      source: { target_type: 'mock::Child', resource_id: 'demo-controls' },
      writable: true,
      parameters: { 'Time step': { value: '0.001' } },
    })
    const settings = read.structuredContent?.parameters as Record<
      string,
      { value: string }
    >
    settings['Time step'].value = '0.0015'
    const write = {
      node_path,
      revision: read.structuredContent?.revision,
      expected_revision: read.structuredContent?.resource_revision,
      parameters: settings,
    }
    const savedResource = await client.callTool({
      name: 'write_active_parameter_resource',
      arguments: write,
    })
    expect(savedResource.isError).toBeFalsy()
    expect(savedResource.structuredContent?.resource_revision).not.toBe(
      write.expected_revision
    )
    const stale = await client.callTool({
      name: 'write_active_parameter_resource',
      arguments: write,
    })
    expect(stale.structuredContent?.error).toMatchObject({
      code: 'parameter_conflict',
    })
    await expect(parent).toBeVisible()
    await openChild()
    const configure = page.getByRole('button', {
      name: 'Configure Application request',
      exact: true,
    })
    await configure.click()
    await expect(page.getByText('demo-controls', { exact: true })).toBeVisible()
    const step = page.getByRole('textbox', { name: 'Time step', exact: true })
    await expect(step).toHaveValue('0.0015')
    const archive = page.getByRole('checkbox', { name: 'Archive', exact: true })
    const method = page.getByRole('combobox', { name: 'Method', exact: true })
    const greeting = page.getByRole('textbox', {
      name: 'Greeting',
      exact: true,
    })
    await expect(archive).not.toBeChecked()
    await expect(method.locator('option')).toHaveText([
      'steady',
      'dynamic',
      'adaptive',
    ])
    await archive.locator('..').locator('.slider').click()
    await method.selectOption('adaptive')
    await greeting.fill('new value')
    for (const value of ['0.002', '0.003']) {
      await step.fill(value)
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      // Save closes the modal once the backend has recorded the values.
      await expect(page.locator('#node-configuration-modal')).toBeHidden()
      await configure.click()
      await expect(step).toHaveValue(value)
      await expect(archive).toBeChecked()
      await expect(method).toHaveValue('adaptive')
      await expect(greeting).toHaveValue('new value')
    }
    // Expose creates the port on the node; a double-click forwards it to the stage.
    await page.getByTitle('Expose Time step as a graph input').click()
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page
      .getByRole('group', { name: 'Application request', exact: true })
      .locator(`[data-handleid="${timeStep}"]`)
      .dblclick()
    await back()
    await expect(parent.getByText('Time step', { exact: true })).toBeVisible()
    await expect(parentInput).toBeVisible()
    await source.locator('.svelte-flow__handle-right').click()
    await parentInput.click()
    const edges = page.locator('.svelte-flow__edge')
    await expect(edges).toHaveCount(1)
    await openChild()
    await back()
    await expect(edges).toHaveCount(1)
    const fileMenu = page.getByTitle('Import / Export', { exact: true })
    const menu = page.getByRole('menu')
    await fileMenu.click()
    await menu.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
      page.getByText('Graph saved in', { exact: false })
    ).toBeVisible()
    const saved = JSON.parse(await readFile(graph, 'utf8'))
    const stage = saved.workflow.nodes['1']
    const [edge] = Object.values(saved.workflow.edges) as {
      target: { node: string; port: string }
    }[]
    expect(edge.target.port).toBe('Time step')
    expect(stage.inputs['Time step']).toEqual({ node: '0', port: timeStep })
    const input = stage.workflow.nodes['0'].instance_ports.inputs[0]
    expect(input).toMatchObject({
      port_id: timeStep,
      configuration_path: ['Time step'],
    })
    // A user can edit the label in the document without rewiring the stage.
    input.name = 'Integration interval'
    await writeFile(graph, JSON.stringify(saved))
    const revision = async () => (await stat(graph, { bigint: true })).mtimeNs
    const beforeSave = await revision()
    const loaded = page.getByText('New graph was loaded', { exact: true })
    await expect(loaded).toBeHidden()
    await fileMenu.click()
    await menu
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    await expect(loaded).toBeVisible()
    await expect(edges).toHaveCount(1)
    await fileMenu.click()
    await menu.getByRole('button', { name: 'Save', exact: true }).click()
    // The first save notification may still be visible. Wait for the new file.
    await expect.poll(revision).not.toBe(beforeSave)
    const roundTrip = JSON.parse(await readFile(graph, 'utf8'))
    const reopened = roundTrip.workflow.nodes['1']
    expect(reopened.workflow.nodes['0'].instance_ports.inputs[0]).toEqual(input)
    expect(reopened.inputs).toEqual(stage.inputs)
    expect(roundTrip.workflow.edges).toEqual(saved.workflow.edges)

    // Fail before invoking the mock's migration or replacing the current graph.
    await writeFile(
      graph,
      JSON.stringify({
        version: 1,
        backend: { id: 'mock' },
        workflow: {
          nodes: {
            0: {
              type: 'mock::Controls',
              configuration_exposures: { exposures: [] },
            },
          },
          edges: {},
        },
      })
    )
    await fileMenu.click()
    await menu
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    await expect(
      page.getByText(/Replace configuration_exposures.*migrate-v1-ports/)
    ).toBeVisible()
    await expect(edges).toHaveCount(1)
    await expect(parentInput).toBeVisible()
    await page.getByTitle('Run', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Validate graph', exact: true })
      .click()
    await expect(
      page.getByText('Workflow is valid', { exact: true })
    ).toBeVisible()
    await expect(source).toHaveAttribute('data-run-state', 'succeeded')
    await page.getByTitle('Run', { exact: true }).click()
    await page.getByRole('button', { name: 'Run new job', exact: true }).click()
    await expect(page.getByText('succeeded', { exact: true })).toBeVisible({
      timeout: 15_000,
    })
    await expect(source).toHaveAttribute('data-run-state', 'succeeded')
    await writeFile(
      graph,
      JSON.stringify({
        version: 1,
        backend: { id: 'mock' },
        workflow: {
          nodes: { 0: { type: 'mock::Controls', name: 'Root controls' } },
          edges: {},
        },
      })
    )
    await page.getByTitle('Import / Export', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    const rootControls = page.getByRole('group', {
      name: 'Root controls',
      exact: true,
    })
    await rootControls
      .getByRole('button', { name: 'Configure Root controls' })
      .click()
    await expect(
      page.getByRole('textbox', { name: 'Time step', exact: true })
    ).toHaveValue('0.003')
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  } finally {
    await client.close()
    await app.close()
    await rm(socketDirectory, { recursive: true, force: true })
  }
})
