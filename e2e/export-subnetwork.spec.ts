import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const read = async (path: string) => JSON.parse(await readFile(path, 'utf8'))

test('exports a reusable group with scalar and file ports and only links it on request', async ({}, info) => {
  const parent = info.outputPath('parent.json')
  const copy = info.outputPath('parts', 'copy.json')
  const child = info.outputPath('parts', 'solver.network.json')
  const standalone = info.outputPath('standalone.json')
  const profile = info.outputPath('backend.json')
  await mkdir(dirname(child), { recursive: true })
  const original = await read(
    resolve('test_files/protocol-mock/example-workflow.json')
  )
  const { nodes, edges } = original.workflow
  const group = {
    id: 'solver',
    kind: 'group',
    name: 'Solver group',
    position: { x: 400, y: 0 },
    inputs: { signal: edges[0].target },
    outputs: {
      receipt: { node: 'result', port: 'Read by' },
      seconds: { node: 'reader', port: 'Duration' },
    },
    workflow: {
      nodes: {
        1: nodes[1],
        2: nodes[2],
        4: nodes[3],
        3: {
          kind: 'group',
          name: 'Dependency',
          inputs: {},
          outputs: {},
          link: { path: 'dependency.json' },
        },
      },
      edges: { 0: edges[1], 1: edges[2] },
    },
  }
  original.workflow = {
    nodes: {
      0: { ...nodes[0], position: { x: 0, y: 0 } },
      1: group,
      2: {
        kind: 'registered',
        type: 'mock::Executable',
        id: 'downstream',
        file_inputs: [{ port_id: 'input', path: 'receipt.txt' }],
        position: { x: 800, y: 0 },
      },
    },
    edges: {
      0: {
        source: edges[0].source,
        target: { node: 'solver', port: 'signal' },
      },
      1: {
        source: { node: 'solver', port: 'receipt' },
        target: { node: 'downstream', port: 'input' },
      },
    },
  }
  await writeFile(parent, JSON.stringify(original))
  await writeFile(standalone, JSON.stringify(original))
  await writeFile(
    info.outputPath('dependency.json'),
    JSON.stringify({
      version: 1,
      registry: 'demo',
      registries: { demo: {} },
      workflow: { nodes: {}, edges: {} },
    })
  )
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
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      CORAL_CONFIGURATION: profile,
      CORAL_BACKEND_COMMAND: JSON.stringify([
        process.execPath,
        resolve('test_files/protocol-mock/backend.cjs'),
      ]),
    },
  })
  try {
    const page = await app.firstWindow()
    const linkedActions = [
      'Export selected subnetwork',
      'Link from file',
      'Embed a copy',
      'Save with selected subnetwork as linked interface',
      'Clear linked interface and save',
    ]
    const menu = async (
      name: string,
      title = linkedActions.includes(name) ? 'Linked workflows' : 'File'
    ) => {
      await page.getByTitle(title, { exact: true }).click()
      await page
        .getByRole('menu')
        .getByRole('button', { name, exact: true })
        .click()
    }
    await app.evaluate(
      ({ dialog }, { parent, child, copy, standalone }) => {
        const open = [parent, child, parent, standalone, standalone]
        const save = ['', parent, copy, child]
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [open.shift()!],
        })
        dialog.showSaveDialog = async () => {
          const filePath = save.shift()!
          return { canceled: !filePath, filePath }
        }
      },
      { parent, child, copy, standalone }
    )
    await expect
      .poll(() =>
        page.evaluate(
          async () =>
            (
              await window.electron.workflow.exchange({
                version: 1,
                operation: 'describe',
              })
            ).operation
        )
      )
      .toBe('describe')
    await menu('Import Graph')
    const selected = page.getByRole('group', {
      name: 'Solver group',
      exact: true,
    })
    const link = 'Linked workflow: parts/solver.network.json'
    const exportGroup = () => menu('Export selected subnetwork')
    await selected.locator('.node-name').click()
    await exportGroup()
    await expect(readFile(copy)).rejects.toMatchObject({ code: 'ENOENT' })
    await exportGroup()
    await expect(
      page.getByText('Choose a new name.', { exact: false })
    ).toBeVisible()
    expect(await read(parent)).toEqual(original)
    await exportGroup()
    await page.getByRole('button', { name: 'Keep embedded' }).click()
    await expect(selected).not.toHaveAttribute('title', link)
    const exported = await read(copy)
    expect(Object.keys(exported.workflow.nodes)).toEqual(['1'])
    expect(exported.workflow.edges).toEqual({})
    expect(exported.workflow.nodes[1]).toMatchObject({
      id: 'solver',
      inputs: group.inputs,
      outputs: group.outputs,
      workflow: {
        edges: group.workflow.edges,
        nodes: {
          2: {
            file_inputs: nodes[2].file_inputs,
            file_outputs: nodes[2].file_outputs,
          },
          3: { link: { path: '../dependency.json' } },
        },
      },
    })
    await exportGroup()
    await page.getByRole('button', { name: 'Replace with link' }).click()
    await expect(selected).toHaveAttribute('title', link)
    expect(await read(child)).toEqual(exported)
    expect(await read(parent)).toEqual(original)
    await menu('Save')
    await expect
      .poll(async () => (await read(parent)).workflow.nodes[1].link)
      .toEqual({ path: 'parts/solver.network.json' })
    const saved = await read(parent)
    expect(saved.workflow.nodes[1]).not.toHaveProperty('workflow')
    expect(saved.workflow.nodes[1]).toMatchObject({
      id: group.id,
      inputs: group.inputs,
      outputs: group.outputs,
      position: group.position,
    })
    expect(saved.workflow.edges).toEqual(original.workflow.edges)
    await menu('Import Graph')
    await expect(page.locator('.svelte-flow__node')).toHaveCount(1)
    await page.getByRole('button', { name: 'Validate', exact: true }).click()
    await expect(page.getByText('Workflow is valid')).toBeVisible()
    await menu('Import Graph')
    await expect(selected).toHaveAttribute('title', link)
    await expect(page.locator('.svelte-flow__edge')).toHaveCount(2)

    await menu('Import Graph')
    await expect(selected).not.toHaveAttribute('title', link)
    await selected.locator('.node-name').click()
    await menu('Save with selected subnetwork as linked interface')
    const selector = 'dealiix.linked_interface.v1'
    await expect
      .poll(async () => (await read(standalone)).extensions?.[selector])
      .toBe('1')
    const complete = await read(standalone)
    expect(Object.keys(complete.workflow.nodes)).toEqual(['0', '1', '2'])
    expect(complete.workflow.edges).toEqual(original.workflow.edges)
    await menu('Import Graph')
    await expect(selected).toBeVisible()
    await menu('Clear linked interface and save')
    await expect
      .poll(async () => (await read(standalone)).extensions?.[selector])
      .toBeUndefined()
  } finally {
    await app.close()
  }
})
