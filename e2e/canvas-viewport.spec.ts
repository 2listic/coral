import { expect, test } from './fixtures'

test('restores pan and zoom independently for each visited graph', async ({
  page,
}) => {
  const action = {
    kind: 'registered',
    type: 'example::Operation',
    position: { x: 0, y: 0 },
  }
  const group = {
    kind: 'group',
    position: { x: 180, y: 0 },
    inputs: {},
    outputs: {},
  }
  const workflow = (prefix: string) => ({
    version: 1,
    registry: 'example',
    registries: {
      example: { 'example::Operation': { inputs: {}, outputs: {} } },
    },
    workflow: {
      nodes: {
        0: { ...action, name: prefix + 'Root action' },
        1: {
          ...group,
          name: prefix + 'Outer group',
          workflow: {
            nodes: {
              0: { ...action, name: prefix + 'Child action' },
              1: {
                ...group,
                name: prefix + 'Inner group',
                workflow: {
                  nodes: {
                    0: { ...action, name: prefix + 'Grandchild action' },
                  },
                  edges: {},
                },
              },
            },
            edges: {},
          },
        },
        2: {
          ...group,
          name: prefix + 'Sibling group',
          position: { x: 180, y: 120 },
          workflow: {
            nodes: {
              0: { ...action, name: prefix + 'Sibling action' },
            },
            edges: {},
          },
        },
      },
      edges: {},
    },
  })

  const canvas = page.getByTestId('flow-canvas')
  const viewport = canvas.locator('.svelte-flow__viewport')
  const view = () =>
    viewport.evaluate((element) => {
      const current = new DOMMatrixReadOnly(getComputedStyle(element).transform)
      return [current.e, current.f, current.a]
    })
  const assertView = async (position: number[]) =>
    expect.poll(view).toEqual(position)
  const node = (name: string) =>
    canvas.getByRole('group', { name, exact: true })
  const openGroup = async (groupName: string, expectedNode: string) => {
    await node(groupName).getByTitle('Open subnetwork').click()
    await expect(node(expectedNode)).toBeVisible()
  }
  const back = async (expectedNode: string) => {
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(node(expectedNode)).toBeVisible()
  }
  const load = async (prefix: string) => {
    const previousView = await view()
    await page.getByTestId('import-graph-input').setInputFiles({
      name: 'viewport-workflow.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(workflow(prefix))),
    })
    await expect(node(prefix + 'Root action')).toBeVisible()
    // The imported nodes can appear before the canvas fits their bounds.
    await expect.poll(view).not.toEqual(previousView)
  }
  const moveView = async (x: number, y: number, scroll: number) => {
    const [panX, panY, zoom] = await view()
    const bounds = (await canvas.boundingBox())!
    const pointerX = bounds.x + bounds.width * 0.63
    const pointerY = bounds.y + bounds.height * 0.7
    await page.mouse.move(pointerX, pointerY)
    await page.mouse.down()
    await page.mouse.move(pointerX + x, pointerY + y, { steps: 4 })
    await page.mouse.up()
    await expect
      .poll(async () => (await view()).slice(0, 2))
      .toEqual([panX + x, panY + y])
    await page.mouse.wheel(0, scroll)
    await expect.poll(async () => (await view())[2]).not.toBe(zoom)
    return view()
  }

  await load('')
  const rootView = await moveView(50, 37, 92)
  await openGroup('Outer group', 'Child action')
  await assertView(rootView)

  const outerView = await moveView(-28, -35, 101)
  await openGroup('Inner group', 'Grandchild action')
  await assertView(outerView)

  const innerView = await moveView(60, -35, -156)
  await back('Child action')
  await assertView(outerView)
  await openGroup('Inner group', 'Grandchild action')
  await assertView(innerView)
  await back('Child action')
  await back('Root action')
  await assertView(rootView)

  await openGroup('Sibling group', 'Sibling action')
  await assertView(rootView)
  const siblingView = await moveView(-43, 26, 132)
  await back('Root action')
  await assertView(rootView)
  await openGroup('Outer group', 'Child action')
  await assertView(outerView)
  await back('Root action')
  await openGroup('Sibling group', 'Sibling action')
  await assertView(siblingView)
  await back('Root action')

  await load('Replacement ')
  const replacementView = await view()
  await openGroup('Replacement Outer group', 'Replacement Child action')
  await assertView(replacementView)
  expect(await view()).not.toEqual(outerView)
})
