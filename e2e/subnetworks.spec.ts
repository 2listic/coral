import { readFileSync } from 'node:fs'
import { tutorial } from './tutorials/capture'
import path from 'path'
import { test, expect } from './fixtures'

const TWO_NODES_FIXTURE = path.resolve('e2e/fixtures/two-nodes-no-edges.json')

test('collapsing a selection into a subnetwork and exploding it restores the nodes', async ({
  page,
}) => {
  await page
    .locator('[data-testid="import-graph-input"]')
    .setInputFiles(TWO_NODES_FIXTURE)

  const nodes = page.locator('.svelte-flow__node')
  await expect(nodes).toHaveCount(2)

  // Select the headers once the import has laid out both nodes. Body clicks can
  // land on an inline editor or port as the viewport fits the new graph.
  await nodes.first().locator('.node-name').click()
  await expect(nodes.first()).toHaveClass(/selected/)
  await nodes
    .last()
    .locator('.node-name')
    .click({ modifiers: ['ControlOrMeta'] })
  await expect(page.locator('.svelte-flow__node.selected')).toHaveCount(2)
  await page.getByRole('button', { name: 'Create Subnetwork' }).click()
  await page.locator('#network-node-name-input').fill('test-net')
  await page.getByRole('button', { name: 'Create', exact: true }).click()

  // If "test-net" already exists from a previous run, confirm the override
  const overrideConfirm = page.getByRole('button', { name: 'Override' })
  if (await overrideConfirm.isVisible({ timeout: 500 })) {
    await overrideConfirm.click()
  }

  // Both nodes are now encapsulated in one network node
  await expect(nodes).toHaveCount(1)

  // Explode restores the original two nodes
  await page.locator('.node-button[title="Explode subnetwork"]').click()
  await expect(nodes).toHaveCount(2)
})

test('exposes only declared group ports and preserves the parent edge while editing', async ({
  page,
}) => {
  const clip = tutorial('expose-port')
  await clip.pinNodesPanel(page)
  const input = {
    name: 'Value',
    type: 'int',
    max_connections: 1,
  }
  const workflow = {
    version: 1,
    registry: 'example',
    registries: {
      example: {
        'example::Source': { inputs: {}, outputs: { value: input } },
        'example::Stage': {
          inputs: { a: input, b: { ...input, name: 'Other' } },
          outputs: {},
        },
      },
    },
    workflow: {
      nodes: {
        0: {
          kind: 'registered',
          type: 'example::Source',
          position: { x: 0, y: 0 },
        },
        1: {
          kind: 'group',
          name: 'Lungs',
          position: { x: 450, y: 0 },
          inputs: { supplied: { node: 'first', port: 'a' } },
          outputs: {},
          workflow: {
            nodes: {
              0: {
                kind: 'registered',
                type: 'example::Stage',
                id: 'first',
                name: 'First stage',
                position: { x: 0, y: 0 },
              },
              1: {
                kind: 'registered',
                type: 'example::Stage',
                id: 'second',
                name: 'Second stage',
                position: { x: 450, y: 0 },
              },
              2: {
                kind: 'registered',
                type: 'example::Source',
                name: 'Internal source',
                position: clip.enabled ? { x: 0, y: 245 } : { x: -350, y: 150 },
              },
            },
            edges: {},
          },
        },
      },
      edges: {
        0: {
          source: { node: '0', port: 'value' },
          target: { node: '1', port: 'supplied' },
        },
      },
    },
  }
  await page.getByTestId('import-graph-input').setInputFiles({
    name: 'groups.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workflow)),
  })

  const group = page.getByRole('group', { name: 'Lungs', exact: true })
  await expect(group.locator('.svelte-flow__handle.target')).toHaveCount(1)
  const open = group.getByTitle('Open subnetwork')
  await clip.step(page, 'Open the group.', { target: open })
  await open.click()
  const first = page.getByRole('group', { name: 'First stage', exact: true })
  const wired = first.getByRole('button', { name: 'Exposed port a, int' })
  await expect(wired).toHaveAttribute('title', /parent canvas/)
  await wired.dblclick()
  await expect(wired).toBeVisible()

  const free = first.locator('[data-handleid="b"]')
  await expect(free).toHaveClass(/group-port-internal/)
  await clip.step(page, 'Double-click an unconnected port to expose it.', {
    target: free,
  })
  await free.dblclick()
  await expect(free).toHaveClass(/group-port-exposed/)
  const back = page.getByRole('button', { name: 'Back', exact: true })
  await clip.step(page, 'The port turns green. Click Back.', { target: back })
  await back.click()
  await expect(group.locator('.svelte-flow__handle.target')).toHaveCount(2)
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
  await clip.step(page, 'The port is available on the group node.', {
    target: group,
  })
  await open.click()
  await expect(free).toHaveClass(/group-port-exposed/)
  await clip.step(page, 'Double-click again to remove the exposure.', {
    target: free,
  })
  await free.dblclick()
  await expect(free).toHaveClass(/group-port-internal/)
  await free.dblclick()
  const internalSource = page.getByRole('group', {
    name: 'Internal source',
    exact: true,
  })
  await clip.connectPorts(
    page,
    'Drag from the internal source to connect the port inside the group.',
    internalSource.locator('.svelte-flow__handle.source'),
    free
  )
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
  await expect(free).toHaveClass(/group-port-internal/)
  await expect(free).toHaveAttribute('title', /no remaining capacity/)
  await clip.step(page, 'The connected input has no capacity left to expose.', {
    target: free,
  })
  await free.dblclick()
  await expect(free).toHaveClass(/group-port-internal/)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(group.locator('.svelte-flow__handle.target')).toHaveCount(1)
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
  await clip.finish()
})

test('creates an empty group, enters it and builds a nested group there', async ({
  page,
}) => {
  const create = async (name: string) => {
    await page.getByRole('button', { name: 'Add empty group' }).click()
    await page.getByLabel('Network node name').fill(name)
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    return page.getByRole('group', { name, exact: true })
  }
  const organ = await create('Heart')
  await organ.getByTitle('Open subnetwork').click()
  await expect(page.locator('.svelte-flow__node')).toHaveCount(0)
  const preparation = await create('Input preparation')
  await preparation.getByTitle('Open subnetwork').click()
  await expect(page.locator('.svelte-flow__node')).toHaveCount(0)
  const back = page.getByRole('button', { name: 'Back', exact: true })
  await back.click()
  await expect(preparation).toBeVisible()
  await back.click()
  await expect(organ).toBeVisible()
  await organ.getByTitle('Open subnetwork').click()
  await preparation.getByTitle('Delete', { exact: true }).click()
  await back.click()
  await organ.getByTitle('Open subnetwork').click()
  await expect(page.locator('.svelte-flow__node')).toHaveCount(0)
})

function nestedGroups() {
  const port = { name: 'Value', type: 'int', max_connections: 1 }
  const workflow = {
    version: 1,
    registry: 'example',
    registries: {
      example: {
        'example::Source': { inputs: {}, outputs: { value: port } },
        'example::Pass': { inputs: { a: port }, outputs: { value: port } },
        'example::Sink': { inputs: { a: port }, outputs: {} },
      },
    },
    workflow: {
      nodes: {
        0: {
          kind: 'registered',
          type: 'example::Source',
          position: { x: 0, y: 0 },
        },
        1: {
          kind: 'group',
          name: 'Lungs',
          position: { x: 450, y: 0 },
          inputs: { supplied: { node: 'simulation', port: 'in' } },
          outputs: { result: { node: 'simulation', port: 'out' } },
          workflow: {
            nodes: {
              0: {
                kind: 'group',
                id: 'simulation',
                name: 'Simulation',
                position: { x: 0, y: 0 },
                inputs: { in: { node: 'first', port: 'a' } },
                outputs: { out: { node: 'second', port: 'value' } },
                workflow: {
                  nodes: {
                    0: {
                      kind: 'registered',
                      type: 'example::Pass',
                      id: 'first',
                      name: 'First pass',
                      position: { x: 0, y: 0 },
                    },
                    1: {
                      kind: 'registered',
                      type: 'example::Pass',
                      id: 'second',
                      name: 'Second pass',
                      position: { x: 450, y: 0 },
                    },
                  },
                  edges: {
                    0: {
                      source: { node: 'first', port: 'value' },
                      target: { node: 'second', port: 'a' },
                    },
                  },
                },
              },
            },
            edges: {},
          },
        },
        2: {
          kind: 'registered',
          type: 'example::Sink',
          position: { x: 900, y: 0 },
        },
      },
      edges: {
        0: {
          source: { node: '0', port: 'value' },
          target: { node: '1', port: 'supplied' },
        },
        1: {
          source: { node: '1', port: 'result' },
          target: { node: '2', port: 'a' },
        },
      },
    },
  }
  return workflow
}

test('exploding a nested group moves its exposed ports to the internal nodes', async ({
  page,
}) => {
  const workflow = nestedGroups()
  await page.getByTestId('import-graph-input').setInputFiles({
    name: 'nested-groups.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workflow)),
  })

  const lungs = page.getByRole('group', { name: 'Lungs', exact: true })
  const first = page.getByRole('group', { name: 'First pass', exact: true })
  const second = page.getByRole('group', { name: 'Second pass', exact: true })
  const exposedInput = first.getByRole('button', {
    name: 'Exposed port a, int',
  })
  const exposedOutput = second.getByRole('button', {
    name: 'Exposed port value, int',
  })
  await lungs.getByTitle('Open subnetwork').click()
  const simulation = page.getByRole('group', {
    name: 'Simulation',
    exact: true,
  })
  await expect(
    simulation.getByRole('button', { name: 'Exposed port in, int' })
  ).toBeVisible()
  await expect(
    simulation.getByRole('button', { name: 'Exposed port out, int' })
  ).toBeVisible()
  await simulation.getByTitle('Explode subnetwork').click()
  await expect(page.locator('.svelte-flow__node')).toHaveCount(2)
  await expect(exposedInput).toBeVisible()
  await expect(exposedOutput).toBeVisible()

  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(lungs.locator('.svelte-flow__handle.target')).toHaveCount(1)
  await expect(lungs.locator('.svelte-flow__handle.source')).toHaveCount(1)
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(2)

  await lungs.getByTitle('Open subnetwork').click()
  await expect(exposedInput).toBeVisible()
  await expect(exposedOutput).toBeVisible()
})

for (const mode of ['Create', 'Merge']) {
  test(
    mode +
      ' preserves parent-only ports and allows opening the new group immediately',
    async ({ page }) => {
      const workflow = nestedGroups()
      if (mode === 'Merge') {
        Object.assign(workflow.workflow.nodes[1].workflow.nodes, {
          1: {
            kind: 'registered',
            type: 'example::Pass',
            id: 'extra',
            name: 'Extra',
            position: { x: 450, y: 0 },
          },
        })
      }
      await page.getByTestId('import-graph-input').setInputFiles({
        name: 'parent-ports.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(workflow)),
      })
      const lungs = page.getByRole('group', { name: 'Lungs', exact: true })
      await lungs.getByTitle('Open subnetwork').click()
      if (mode === 'Create') await page.getByTitle('Explode subnetwork').click()
      const nodes = page.locator('.svelte-flow__node')
      await expect(nodes).toHaveCount(2)
      const pane = page.locator('.svelte-flow__pane')
      const bounds = await pane.boundingBox()
      if (!bounds) throw Error('Missing canvas')
      await page.keyboard.down('Shift')
      await page.mouse.move(bounds.x + 10, bounds.y + 10)
      await page.mouse.down()
      await page.mouse.move(
        bounds.x + bounds.width - 10,
        bounds.y + bounds.height - 10,
        { steps: 12 }
      )
      await page.mouse.up()
      await page.keyboard.up('Shift')
      await expect(page.locator('.svelte-flow__node.selected')).toHaveCount(2)
      await page
        .getByRole('button', {
          name: mode === 'Create' ? 'Create Subnetwork' : 'Merge Subgraphs',
        })
        .click()
      await page.getByLabel('Network node name').fill('Wrapped' + mode)
      await page.getByRole('button', { name: mode, exact: true }).click()
      const wrapped = page.getByRole('group', {
        name: 'Wrapped' + mode,
        exact: true,
      })
      await wrapped.getByTitle('Open subnetwork').click()
      await expect(page.getByText('First pass', { exact: true })).toBeVisible()
      const back = page.getByRole('button', { name: 'Back', exact: true })
      await back.click()
      await expect(
        wrapped.getByTitle(/Already connected or exposed on the parent canvas/)
      ).toHaveCount(2)
      await back.click()
      await expect(page.locator('.svelte-flow__edge')).toHaveCount(2)
      await lungs.getByTitle('Open subnetwork').click()
      await expect(
        wrapped.getByRole('button', { name: /Exposed port/ })
      ).toHaveCount(2)
    }
  )
}

test('imports free native ports as editable marks and locks parent wiring', async ({
  page,
}) => {
  const document = JSON.parse(
    readFileSync(
      'test_files/network-mwe-simplified-network-node-qualified.json',
      'utf8'
    )
  )
  Object.assign(document.workflow.nodes['12'], {
    arguments: [],
    inputs: [],
    outputs: [],
  })
  await page.getByTestId('import-graph-input').setInputFiles({
    name: 'native-network.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(document)),
  })
  const group = page.getByRole('group', { name: 'Step1', exact: true })
  await expect(group.locator('.svelte-flow__handle.target')).toHaveCount(5)
  await group.getByTitle('Open subnetwork').click()
  const locked = page.locator(
    '.target.group-port-exposed[title*="parent canvas"]'
  )
  await expect(locked).toHaveCount(5)
  await locked.first().dblclick()
  await expect(locked).toHaveCount(5)
  const output = page.locator('.source.group-port-exposed')
  await expect(output).toHaveCount(1)
  await output.dblclick()
  await expect(output).toHaveCount(0)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(group.locator('.svelte-flow__handle.target')).toHaveCount(5)
  await expect(group.locator('.svelte-flow__handle.source')).toHaveCount(0)
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(5)
})
