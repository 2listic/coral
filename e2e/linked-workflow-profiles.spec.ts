import {
  _electron as electron,
  expect,
  test,
  type Page,
} from '@playwright/test'
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import type { LinkedDocument } from '../protocol/linkedWorkflows'

const leaf = (value: string) => ({
  value,
  default_value: value,
  documentation: '',
  pattern: '[Anything]',
  pattern_description: '[Anything]',
})
const read = async (file: string) => JSON.parse(await readFile(file, 'utf8'))
const write = (file: string, value: unknown) =>
  writeFile(file, JSON.stringify(value))
const canonical = (nodes = {}, edges = {}) => ({
  version: 1,
  registry: 'orchestrator',
  registries: { orchestrator: {} },
  workflow: { nodes, edges },
})
const menu = async (page: Page, group: string, action: string) => {
  await page.getByTitle(group, { exact: true }).click()
  await page
    .getByRole('menu')
    .getByRole('button', { name: action, exact: true })
    .click()
}

test('reopens a workflow with a scoped profile and mirrors linked edits', async ({}, info) => {
  const parent = info.outputPath('overview.json')
  const child = info.outputPath('organ.json')
  const profile = info.outputPath('desktop.json')
  const associated = info.outputPath('organ-profile.json')
  const portable = info.outputPath('portable.json')
  const configuration = (parallel: string) => ({
    backend: { id: 'orchestrator' },
    configuration: {
      General: {
        runs_directory: leaf(info.outputPath('runs')),
        max_parallel_stages: leaf(parallel),
      },
      Hosts: {},
      Executables: {},
      'Default node settings': { Parameters: { Parameters: {} } },
    },
  })
  const baseline = configuration('2')
  await mkdir(dirname(profile), { recursive: true })
  await write(profile, baseline)
  await write(associated, configuration('3'))
  await write(parent, canonical())
  const childDocument = canonical({
    0: {
      kind: 'group',
      name: 'Organ entry',
      inputs: { Levels: { node: '0', port: 'value' } },
      outputs: {},
      workflow: {
        nodes: {
          0: {
            kind: 'registered',
            type: 'int',
            name: 'Original label',
            position: { x: 150, y: 120 },
            configuration: { value: '1' },
          },
        },
        edges: {},
      },
    },
  })
  childDocument.registries.orchestrator = {
    int: {
      inputs: {
        value: { name: 'value', type: 'int', configuration_path: ['value'] },
      },
      outputs: { result: { type: 'int', name: 'result' } },
    },
  }
  await write(child, childDocument)
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      CORAL_CONFIGURATION: profile,
      CORAL_BACKEND_COMMAND: JSON.stringify([
        resolve('backends/python/src/orchestrator'),
      ]),
    },
  })
  try {
    const page = await app.firstWindow()
    const pickOpen = (file: string) =>
      app.evaluate(({ dialog }, path) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [path],
        })
      }, file)
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, portable)
    const describe = async () =>
      page.evaluate(async () => {
        const reply = await window.electron.workflow.exchange({
          version: 1,
          operation: 'describe',
        })
        if ('error' in reply) throw new Error(reply.error.message)
        if (reply.operation !== 'describe') throw new Error('Expected describe')
        return reply.result.__backend
      })
    await expect.poll(async () => (await describe()).id).toBe('orchestrator')
    const candidate = await page.evaluate(
      async (data) => window.electron.workflow.inspectProfile(data),
      configuration('3')
    )
    await write(parent, {
      ...canonical(),
      backend_configuration: {
        path: 'organ-profile.json',
        backend: { id: 'orchestrator' },
        digest: candidate!.registry.__backend.configuration_digest,
      },
    })
    await pickOpen(parent)
    await menu(page, 'File', 'Import Graph')
    await expect(page.getByText('New graph was loaded').last()).toBeVisible()
    await expect
      .poll(
        async () =>
          (await describe()).configuration?.General?.max_parallel_stages
      )
      .toMatchObject({ value: '3' })
    expect(await read(profile)).toEqual(baseline)

    await pickOpen(child)
    await menu(page, 'Linked workflows', 'Link from file')
    const linked = page.getByRole('group', { name: 'Organ', exact: true })
    await expect(linked).toHaveAttribute('title', 'Linked workflow: organ.json')
    const levels = linked.getByRole('textbox', {
      name: 'Input value for Levels',
    })
    await expect(levels).toHaveValue('1')
    await levels.fill('6')
    await levels.blur()
    await expect
      .poll(
        async () =>
          (await read(child)).workflow.nodes['0'].workflow.nodes['0']
            .configuration.value
      )
      .toBe('6')
    await linked.getByRole('button', { name: 'Open subnetwork' }).click()
    await expect(
      page.getByRole('group', { name: 'Original label' })
    ).toBeVisible()

    const external = await read(child)
    external.workflow.nodes['0'].workflow.nodes['0'].name = 'Changed on disk'
    await write(child, external)
    const onDisk = page.getByRole('group', { name: 'Changed on disk' })
    await expect(onDisk).toBeVisible()
    await onDisk.getByTitle('Edit name').click()
    const name = page.getByRole('textbox', { name: 'Network node name' })
    await name.fill('Changed in Coral')
    await name.press('Enter')
    await expect
      .poll(
        async () =>
          (await read(child)).workflow.nodes['0'].workflow.nodes['0'].name
      )
      .toBe('Changed in Coral')

    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await menu(page, 'File', 'Save')
    await expect
      .poll(async () => (await read(parent)).workflow.nodes['0'])
      .toMatchObject({
        kind: 'group',
        link: { path: 'organ.json' },
      })
    expect((await read(parent)).workflow.nodes['0']).not.toHaveProperty(
      'workflow'
    )
    await menu(page, 'File', 'Export with backend configuration')
    await expect
      .poll(
        async () =>
          (await read(portable).catch(() => undefined))?.backend_configuration
      )
      .toMatchObject({
        configuration: { General: { max_parallel_stages: { value: '3' } } },
      })
    expect((await read(portable)).backend_configuration).toHaveProperty(
      'portable',
      true
    )
    expect(
      (await read(portable)).backend_configuration.configuration
    ).not.toHaveProperty('Hosts')
    expect(
      (await read(portable)).backend_configuration.configuration.General
    ).not.toHaveProperty('runs_directory')
    expect((await read(portable)).workflow.nodes['0']).toHaveProperty(
      'workflow'
    )
    expect((await read(portable)).workflow.nodes['0']).not.toHaveProperty(
      'link'
    )
    await pickOpen(portable)
    await menu(page, 'File', 'Import Graph')
    await expect(linked).not.toHaveAttribute(
      'title',
      'Linked workflow: organ.json'
    )
    await expect
      .poll(
        async () =>
          (await describe()).configuration?.General?.max_parallel_stages
      )
      .toMatchObject({ value: '3' })

    await unlink(associated)
    await pickOpen(parent)
    await menu(page, 'File', 'Import Graph')
    await page
      .getByRole('button', { name: 'Open for inspection', exact: true })
      .click()
    await expect(linked).toHaveAttribute('title', 'Linked workflow: organ.json')
    await expect
      .poll(async () => {
        const profile = await describe().catch(() => undefined)
        return profile?.configuration?.General?.max_parallel_stages
      })
      .toMatchObject({ value: '2' })
    const blocked = await page.evaluate(async () => {
      const digest = 'sha256:' + '0'.repeat(64)
      const reply = await window.electron.workflow.exchange({
        version: 1,
        operation: 'validate',
        registry_digest: digest,
        configuration_digest: digest,
        network: {
          version: 1,
          registry: 'orchestrator',
          registries: { orchestrator: {} },
          workflow: { nodes: {}, edges: {} },
        },
      })
      return 'error' in reply ? reply.error.code : reply.operation
    })
    expect(blocked).toBe('missing_workflow_profile')
    expect(await read(profile)).toEqual(baseline)
  } finally {
    await app.close()
  }
})

test('edits a YAML Parameters node in the profile of its linked workflow', async ({}, info) => {
  const parent = info.outputPath('overview.json')
  const child = info.outputPath('pulmonary.json')
  const profile = info.outputPath('desktop.json')
  const template = info.outputPath('lung-template.yaml')
  const type = 'orchestrator::PulmonaryDeck'
  const socketDirectory = await mkdtemp('/tmp/coral-profile-')
  const socket = join(socketDirectory, 'session.sock')
  const baseline = {
    backend: { id: 'orchestrator' },
    configuration: {
      General: {
        runs_directory: leaf(info.outputPath('runs')),
        max_parallel_stages: leaf('2'),
      },
      Hosts: {},
      Executables: {},
      'Default node settings': { Parameters: { Parameters: {} } },
    },
  }
  await mkdir(dirname(profile), { recursive: true })
  await write(profile, baseline)
  const yaml = 'PROBLEM SIZE:\n  DIM: 3\n  ELEMENTS: 8\n'
  await writeFile(template, yaml)
  await write(
    parent,
    canonical({
      0: {
        kind: 'group',
        id: 'lungs',
        name: 'Lungs',
        inputs: {},
        outputs: {},
        link: { path: 'pulmonary.json' },
      },
    })
  )
  const saved = canonical({
    0: {
      kind: 'group',
      name: 'Execution',
      inputs: {},
      outputs: {},
      workflow: {
        nodes: {
          0: {
            kind: 'group',
            id: 'native',
            name: 'Native 4C setup',
            inputs: {},
            outputs: {},
            workflow: {
              nodes: {
                0: {
                  kind: 'registered',
                  id: 'deck',
                  type,
                  name: '4C simulation parameters',
                },
                1: {
                  kind: 'registered',
                  id: 'dimension',
                  type: 'int',
                  configuration: { value: '3', output_value: '{value}' },
                },
              },
              edges: {},
            },
          },
        },
        edges: {},
      },
    },
  })
  await write(child, {
    ...saved,
    registries: {
      orchestrator: {
        int: {
          inputs: {
            value: {
              name: 'value',
              type: 'int',
              configuration_path: ['value'],
            },
          },
          outputs: { result: { name: 'result', type: 'int' } },
        },
        [type]: {
          inputs: {
            // Stale offline signature. The child profile now fixes the template.
            template: { name: 'Template', type: 'orchestrator::file' },
            schema: { name: 'JSON Schema', type: 'orchestrator::file' },
          },
          outputs: {
            'Output files': {
              name: 'Parameter file',
              type: 'orchestrator::file',
            },
          },
        },
      },
    },
    backend_configuration: {
      ...baseline,
      configuration: {
        ...baseline.configuration,
        'Default node settings': {
          Parameters: {
            PulmonaryDeck: {
              template: leaf(template),
              filename: leaf('lung.4C.yaml'),
              dependency_ports: leaf('false'),
            },
          },
        },
      },
    },
  })
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      CORAL_MCP_SOCKET: socket,
      ELECTRON_USERDATA: info.outputPath('userdata'),
      CORAL_CONFIGURATION: profile,
      CORAL_BACKEND_COMMAND: JSON.stringify([
        resolve('backends/python/src/orchestrator'),
      ]),
    },
  })
  const client = new Client({ name: 'linked-profile-test', version: '1' })
  try {
    const page = await app.firstWindow()
    const desktopTarget = () =>
      page.evaluate(async (type) => {
        const reply = await window.electron.workflow.exchange({
          version: 1,
          operation: 'describe',
        })
        if (reply.operation !== 'describe' || 'error' in reply) return null
        return Object.hasOwn(reply.result, type)
      }, type)
    await expect.poll(desktopTarget).toBe(false)
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path],
      })
    }, parent)
    await menu(page, 'File', 'Import Graph')
    await expect(
      page.getByRole('group', { name: 'Lungs', exact: true })
    ).toBeVisible()
    const openLungGroups = async () => {
      for (const name of ['Lungs', 'Native 4C setup'])
        await page
          .getByRole('group', { name, exact: true })
          .getByRole('button', { name: 'Open subnetwork' })
          .click()
    }
    await openLungGroups()
    const generator = page.getByRole('group', {
      name: '4C simulation parameters',
      exact: true,
    })
    await expect(
      generator.getByText('JSON Schema', { exact: true })
    ).toBeVisible()
    await expect(generator.getByText('Template', { exact: true })).toHaveCount(
      0
    )
    await generator.getByTitle('Edit name').click()
    const name = page.getByRole('textbox', { name: 'Network node name' })
    await name.fill('4C parameters')
    await name.press('Enter')
    await expect
      .poll(async () => {
        const document = await read(child)
        const native = document.workflow.nodes['0'].workflow.nodes['0']
        return native.workflow.nodes['0'].name
      })
      .toBe('4C parameters')
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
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
    await app.evaluate(({ dialog }) => {
      dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] })
    })
    const beforeLink = await client.callTool({
      name: 'get_active_workflow',
      arguments: {},
    })
    const cancelled = await client.callTool({
      name: 'run_workflow_editor_action',
      arguments: {
        operation: 'link',
        revision: beforeLink.structuredContent?.revision,
      },
    })
    expect(cancelled.structuredContent?.error).toMatchObject({
      code: 'editor_action_cancelled',
    })
    const node_path = ['lungs', 'native', 'deck']
    const preview = await client.callTool({
      name: 'inspect_active_instance',
      arguments: { node_path },
    })
    expect(preview.structuredContent).toMatchObject({
      type,
      backend: { linked_profile: true },
      overrides: {},
      effective: { parameters: { 'PROBLEM SIZE': { DIM: { value: '3' } } } },
    })
    const savedChild = await readFile(child, 'utf8')
    const groupPreview = await client.callTool({
      name: 'preview_active_workflow_graph',
      arguments: {
        revision: preview.structuredContent?.revision,
        operations: [{ action: 'group', id: 'thorax', nodes: ['lungs'] }],
        preflight: true,
      },
    })
    expect(groupPreview.structuredContent).toMatchObject({
      validation: { result: { valid: true } },
    })
    const applyPreview = async (proposal: typeof groupPreview) => {
      const applied = await client.callTool({
        name: 'apply_active_workflow',
        arguments: {
          document: proposal.structuredContent?.document,
          revision: proposal.structuredContent?.revision,
        },
      })
      expect(applied.structuredContent?.error).toBeUndefined()
      return applied.structuredContent?.revision
    }
    const grouped = await applyPreview(groupPreview)
    const moved = await client.callTool({
      name: 'inspect_active_instance',
      arguments: { node_path: ['thorax', ...node_path], revision: grouped },
    })
    expect(moved.structuredContent).toMatchObject({
      type,
      backend: { linked_profile: true },
      effective: { parameters: { 'PROBLEM SIZE': { DIM: { value: '3' } } } },
    })
    const savedParent = await readFile(parent, 'utf8')
    const planned = await client.callTool({
      name: 'preview_active_workflow_save',
      arguments: { revision: grouped },
    })
    expect(planned.structuredContent).toMatchObject({
      revision: grouped,
      target: { kind: 'local', source: { fileName: 'overview.json' } },
      linked_sources: [],
    })
    expect(await readFile(parent, 'utf8')).toBe(savedParent)
    const stored = await client.callTool({
      name: 'save_active_workflow',
      arguments: { revision: grouped },
    })
    expect(stored.structuredContent).toMatchObject({ saved: true })
    const storedParent = JSON.parse(
      await readFile(parent, 'utf8')
    ) as LinkedDocument
    const outer = Object.values(storedParent.workflow.nodes).find(
      ({ id }) => id === 'thorax'
    )
    expect(Object.values(outer!.workflow!.nodes)).toMatchObject([
      { id: 'lungs', link: { path: 'pulmonary.json' } },
    ])
    expect(await readFile(child, 'utf8')).toBe(savedChild)

    const copyPlan = await client.callTool({
      name: 'preview_active_workflow_save',
      arguments: {
        revision: stored.structuredContent?.revision,
        copy: true,
        interface_group: 'thorax',
      },
    })
    expect(copyPlan.structuredContent).toMatchObject({
      target: { kind: 'choose_local_file' },
      interface_group: 'thorax',
      backend_configuration: {
        source: 'desktop',
        inclusion: 'choice_required',
      },
      linked_sources: [],
    })
    const ambiguous = await client.callTool({
      name: 'save_active_workflow',
      arguments: { revision: stored.structuredContent?.revision, copy: true },
    })
    expect(ambiguous.structuredContent?.error).toMatchObject({
      code: 'backend_configuration_required',
    })
    const omitted = await client.callTool({
      name: 'preview_active_workflow_save',
      arguments: {
        revision: stored.structuredContent?.revision,
        copy: true,
        include_backend_configuration: false,
      },
    })
    expect(omitted.structuredContent?.backend_configuration).toMatchObject({
      inclusion: 'omitted',
    })
    const portable = info.outputPath('overview-copy.json')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, portable)
    const copy = await client.callTool({
      name: 'save_active_workflow',
      arguments: {
        revision: copyPlan.structuredContent?.revision,
        copy: true,
        include_backend_configuration: true,
        interface_group: 'thorax',
      },
    })
    expect(copy.structuredContent).toMatchObject({ saved: true })
    const copied = (await read(portable)) as LinkedDocument
    const wrapper = copied.extensions?.['dealiix.linked_interface.v1']
    expect(typeof wrapper).toBe('string')
    expect(copied.workflow.nodes[String(wrapper)].id).toBe('thorax')
    expect(copied.backend_configuration).toMatchObject({
      portable: true,
      backend: { id: 'orchestrator' },
    })
    expect(copy.structuredContent?.backend_configuration).toMatchObject({
      inclusion: 'embedded',
    })
    const copiedOuter = Object.values(copied.workflow.nodes).find(
      ({ id }) => id === 'thorax'
    )
    const copiedLungs = Object.values(copiedOuter!.workflow!.nodes)[0]
    expect(copiedLungs).toHaveProperty('workflow')
    expect(copiedLungs).not.toHaveProperty('link')
    expect(await read(parent)).toEqual(storedParent)
    expect(await readFile(child, 'utf8')).toBe(savedChild)

    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, parent)
    const overwriteCopy = await client.callTool({
      name: 'save_active_workflow',
      arguments: {
        revision: copy.structuredContent?.revision,
        copy: true,
        include_backend_configuration: false,
      },
    })
    expect(overwriteCopy.structuredContent).toMatchObject({ saved: false })
    expect(await read(parent)).toEqual(storedParent)
    expect(await readFile(child, 'utf8')).toBe(savedChild)

    const ungroupPreview = await client.callTool({
      name: 'preview_active_workflow_graph',
      arguments: {
        revision: overwriteCopy.structuredContent?.revision,
        operations: [{ action: 'ungroup', node: 'thorax' }],
      },
    })
    expect(ungroupPreview.structuredContent?.error).toBeUndefined()
    const restoredRevision = await applyPreview(ungroupPreview)
    const restored = await client.callTool({
      name: 'inspect_active_instance',
      arguments: { node_path, revision: restoredRevision },
    })
    expect(restored.structuredContent).toMatchObject({
      type,
      backend: { linked_profile: true },
    })
    await expect(
      page.getByRole('group', { name: 'Lungs', exact: true })
    ).toBeVisible()
    await expect(page.locator('#node-configuration-modal')).toBeHidden()

    const edits = [
      {
        action: 'set',
        configuration_path: ['parameters', 'PROBLEM SIZE', 'DIM'],
        value: '4',
      },
      {
        action: 'set',
        configuration_path: ['parameters', 'PROBLEM SIZE', 'ELEMENTS'],
        value: '12',
      },
    ]
    const proposed = await client.callTool({
      name: 'prepare_active_instance_configuration',
      arguments: {
        node_path,
        revision: restoredRevision,
        edits,
      },
    })
    expect(proposed.structuredContent).toMatchObject({
      revision: restoredRevision,
      overrides: {
        parameters: { 'PROBLEM SIZE': { DIM: '4', ELEMENTS: '12' } },
      },
    })
    const stillInherited = await client.callTool({
      name: 'inspect_active_instance',
      arguments: { node_path, revision: restoredRevision },
    })
    expect(stillInherited.structuredContent).toMatchObject({ overrides: {} })

    const invalid = await client.callTool({
      name: 'apply_active_instance_configuration',
      arguments: {
        node_path,
        revision: stillInherited.structuredContent?.revision,
        edits: [edits[0], { ...edits[1], value: 'invalid' }],
      },
    })
    expect(invalid.structuredContent?.error).toMatchObject({
      code: 'invalid_parameters',
      node_path,
    })
    const applied = await client.callTool({
      name: 'apply_active_instance_configuration',
      arguments: {
        node_path,
        revision: stillInherited.structuredContent?.revision,
        edits,
      },
    })
    expect(applied.structuredContent).toMatchObject({
      history: { can_undo: true },
      overrides: {
        parameters: { 'PROBLEM SIZE': { DIM: '4', ELEMENTS: '12' } },
      },
    })
    const staleEdit = await client.callTool({
      name: 'apply_active_instance_configuration',
      arguments: {
        node_path,
        revision: preview.structuredContent?.revision,
        edits,
      },
    })
    expect(staleEdit.structuredContent?.error).toMatchObject({
      code: 'workflow_conflict',
      node_path,
    })
    const current = await client.callTool({
      name: 'inspect_active_instance',
      arguments: { node_path },
    })
    const reset = await client.callTool({
      name: 'apply_active_instance_configuration',
      arguments: {
        node_path,
        revision: current.structuredContent?.revision,
        edits: [
          { action: 'reset', configuration_path: edits[0].configuration_path },
        ],
      },
    })
    expect(reset.structuredContent).toMatchObject({
      overrides: { parameters: { 'PROBLEM SIZE': { ELEMENTS: '12' } } },
      effective: {
        parameters: {
          'PROBLEM SIZE': { DIM: { value: '3' }, ELEMENTS: { value: '12' } },
        },
      },
    })
    expect(JSON.stringify(reset.structuredContent?.overrides)).not.toContain(
      'DIM'
    )
    expect(await readFile(template, 'utf8')).toBe(yaml)

    const configuration_path = edits[0].configuration_path
    const expose = { configuration_path, input: true, output: true }
    const removeInput = { ...expose, input: false }
    const editExposure = (
      action: 'prepare' | 'apply',
      revision: unknown,
      edit: typeof expose,
      disconnect?: boolean
    ) =>
      client.callTool({
        name: `${action}_active_parameter_exposure`,
        arguments: { node_path, revision, edit, disconnect },
      })
    const exposed = await editExposure(
      'apply',
      reset.structuredContent?.revision,
      expose
    )
    expect(exposed.structuredContent).toMatchObject({
      history: { can_undo: true },
      exposures: [
        {
          path: configuration_path,
          input_port_id: 'dim',
          type: 'int',
          input: true,
          output: true,
        },
      ],
    })
    const deckGraph = (document: LinkedDocument) =>
      Object.values(
        Object.values(document.workflow.nodes)[0].workflow!.nodes
      )[0].workflow!
    const document = exposed.structuredContent?.document as LinkedDocument
    const connectedEdge = {
      source: { node: 'dimension', port: 'result' },
      target: {
        node: 'deck',
        port: 'dim',
      },
    }
    deckGraph(document).edges['0'] = connectedEdge
    const connected = await client.callTool({
      name: 'apply_active_workflow',
      arguments: { document, revision: exposed.structuredContent?.revision },
    })
    expect(connected.isError).not.toBe(true)
    const connectedRevision = connected.structuredContent?.revision
    const removal = await editExposure(
      'prepare',
      connectedRevision,
      removeInput
    )
    expect(removal.structuredContent).toMatchObject({
      revision: connectedRevision,
      removed_connections: [{ id: '0', ...connectedEdge }],
      exposures: [{ input: false, output: true }],
    })
    const refused = await editExposure('apply', connectedRevision, removeInput)
    expect(refused.structuredContent?.error).toMatchObject({
      code: 'parameter_port_in_use',
      configuration_path,
    })
    const disconnected = await editExposure(
      'apply',
      connectedRevision,
      removeInput,
      true
    )
    expect(disconnected.structuredContent).toMatchObject({
      removed_connections: [{ id: '0', ...connectedEdge }],
      exposures: [{ input: false, output: true }],
    })
    expect(
      deckGraph(disconnected.structuredContent?.document as LinkedDocument)
        .edges
    ).toEqual({})
    const undone = await client.callTool({
      name: 'step_active_history',
      arguments: {
        scope: 'graph',
        direction: 'undo',
        revision: disconnected.structuredContent?.revision,
      },
    })
    expect(
      deckGraph(undone.structuredContent?.document as LinkedDocument).edges
    ).toEqual({
      0: connectedEdge,
    })
    const clear = await editExposure(
      'apply',
      undone.structuredContent?.revision,
      {
        configuration_path,
        input: false,
        output: false,
      },
      true
    )
    expect(clear.structuredContent).toMatchObject({ exposures: [] })
    expect(await readFile(template, 'utf8')).toBe(yaml)

    await openLungGroups()

    const configure = page.getByRole('button', {
      name: 'Configure 4C parameters',
      exact: true,
    })
    await configure.click()
    const editor = page.locator('#node-configuration-modal')
    const problemSize = editor.locator('summary').filter({
      has: page.getByText('PROBLEM SIZE', { exact: true }),
    })
    await problemSize.click()
    const dimension = editor.getByRole('spinbutton', {
      name: 'DIM',
      exact: true,
    })
    await expect(dimension).toHaveValue('3')
    await dimension.fill('2')
    await editor.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(editor).toBeHidden()

    await expect
      .poll(async () => {
        const linked = await read(child)
        const setup = Object.values(linked.workflow.nodes)[0] as {
          workflow: { nodes: Record<string, { workflow: { nodes: object } }> }
        }
        const nested = Object.values(setup.workflow.nodes)[0]
        return Object.values(nested.workflow.nodes)[0]?.configuration
      })
      .toMatchObject({ parameters: { 'PROBLEM SIZE': { DIM: '2' } } })
    expect(await readFile(template, 'utf8')).toBe(yaml)
    expect(await desktopTarget()).toBe(false)
    await configure.click()
    await problemSize.click()
    await expect(dimension).toHaveValue('2')
    const edited = await client.callTool({
      name: 'inspect_active_instance',
      arguments: { node_path },
    })
    expect(edited.structuredContent).toMatchObject({
      overrides: { parameters: { 'PROBLEM SIZE': { DIM: '2' } } },
      effective: { parameters: { 'PROBLEM SIZE': { DIM: { value: '2' } } } },
    })
    const stale = await client.callTool({
      name: 'inspect_active_instance',
      arguments: { node_path, revision: preview.structuredContent?.revision },
    })
    expect(stale.structuredContent?.error).toMatchObject({
      code: 'workflow_conflict',
      node_path,
    })
    await expect(editor).toBeVisible()
  } finally {
    await client.close()
    await app.close()
    await rm(socketDirectory, { recursive: true, force: true })
  }
})
