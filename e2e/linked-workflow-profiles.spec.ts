import {
  _electron as electron,
  expect,
  test,
  type Page,
} from '@playwright/test'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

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
      runs_directory: leaf(info.outputPath('runs')),
      max_parallel_stages: leaf(parallel),
      Hosts: {},
      Executables: {},
      Parameters: { Parameters: {} },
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
      outputs: { self: { type: 'int', name: 'self' } },
    },
  }
  await write(child, childDocument)
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      DEALIIX_CONFIGURATION: profile,
      DEALIIX_BACKEND_COMMAND: JSON.stringify([
        resolve('backend/orchestrator'),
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
    await menu(page, 'Import / Export', 'Import Graph')
    await expect(page.getByText('New graph was loaded').last()).toBeVisible()
    await expect
      .poll(async () => (await describe()).configuration?.max_parallel_stages)
      .toMatchObject({ value: '3' })
    expect(await read(profile)).toEqual(baseline)

    await pickOpen(child)
    await menu(page, 'Import / Export', 'Link from file')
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
    await menu(page, 'Import / Export', 'Save')
    await expect
      .poll(async () => (await read(parent)).workflow.nodes['0'])
      .toMatchObject({
        kind: 'group',
        link: { path: 'organ.json' },
      })
    expect((await read(parent)).workflow.nodes['0']).not.toHaveProperty(
      'workflow'
    )
    await menu(page, 'Import / Export', 'Export with backend configuration')
    await expect
      .poll(
        async () =>
          (await read(portable).catch(() => undefined))?.backend_configuration
      )
      .toMatchObject({ configuration: { max_parallel_stages: { value: '3' } } })
    expect((await read(portable)).backend_configuration).toHaveProperty(
      'portable',
      true
    )
    expect(
      (await read(portable)).backend_configuration.configuration
    ).not.toHaveProperty('Hosts')
    expect(
      (await read(portable)).backend_configuration.configuration
    ).not.toHaveProperty('runs_directory')
    expect((await read(portable)).workflow.nodes['0']).toHaveProperty(
      'workflow'
    )
    expect((await read(portable)).workflow.nodes['0']).not.toHaveProperty(
      'link'
    )
    await pickOpen(portable)
    await menu(page, 'Import / Export', 'Import Graph')
    await expect(linked).not.toHaveAttribute(
      'title',
      'Linked workflow: organ.json'
    )
    await expect
      .poll(async () => (await describe()).configuration?.max_parallel_stages)
      .toMatchObject({ value: '3' })

    await unlink(associated)
    await pickOpen(parent)
    await menu(page, 'Import / Export', 'Import Graph')
    await page
      .getByRole('button', { name: 'Open for inspection', exact: true })
      .click()
    await expect(linked).toHaveAttribute('title', 'Linked workflow: organ.json')
    await expect
      .poll(async () => {
        const profile = await describe().catch(() => undefined)
        return profile?.configuration?.max_parallel_stages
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
  const baseline = {
    backend: { id: 'orchestrator' },
    configuration: {
      runs_directory: leaf(info.outputPath('runs')),
      max_parallel_stages: leaf('2'),
      Hosts: {},
      Executables: {},
      Parameters: { Parameters: {} },
    },
  }
  await mkdir(dirname(profile), { recursive: true })
  await write(profile, baseline)
  const yaml = 'PROBLEM SIZE:\n  DIM: 3\n'
  await writeFile(template, yaml)
  await write(
    parent,
    canonical({
      0: {
        kind: 'group',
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
            name: 'Native 4C setup',
            inputs: {},
            outputs: {},
            workflow: {
              nodes: {
                0: {
                  kind: 'registered',
                  type,
                  name: '4C simulation parameters',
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
        [type]: {
          inputs: {
            template: { name: 'Template', type: 'orchestrator::file' },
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
        Parameters: {
          PulmonaryDeck: {
            template: leaf(template),
            filename: leaf('lung.4C.yaml'),
            dependency_ports: leaf('false'),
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
      ELECTRON_USERDATA: info.outputPath('userdata'),
      DEALIIX_CONFIGURATION: profile,
      DEALIIX_BACKEND_COMMAND: JSON.stringify([
        resolve('backend/orchestrator'),
      ]),
    },
  })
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
    await menu(page, 'Import / Export', 'Import Graph')
    for (const name of ['Lungs', 'Native 4C setup'])
      await page
        .getByRole('group', { name, exact: true })
        .getByRole('button', { name: 'Open subnetwork' })
        .click()

    const configure = page.getByRole('button', {
      name: 'Configure 4C simulation parameters',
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
  } finally {
    await app.close()
  }
})
