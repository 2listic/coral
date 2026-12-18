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

  await canvas.getByRole('button', { name: /Mini Map/ }).dblclick()
  await expect
    .poll(async () => {
      const [frame, child] = await Promise.all([
        canvas.boundingBox(),
        node('Grandchild action').boundingBox(),
      ])
      if (!frame || !child) return Infinity
      return Math.hypot(
        child.x + child.width / 2 - (frame.x + frame.width / 2),
        child.y + child.height / 2 - (frame.y + frame.height / 2)
      )
    })
    .toBeLessThan(2)
  await back('Child action')
  await assertView(outerView)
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

test('fits a wide imported workflow and allows zooming out further', async ({
  page,
}) => {
  const stage = { kind: 'registered', type: 'example::Operation' }
  await page.getByTestId('import-graph-input').setInputFiles({
    name: 'wide-workflow.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        registry: 'example',
        registries: {
          example: { 'example::Operation': { inputs: {}, outputs: {} } },
        },
        workflow: {
          nodes: {
            0: { ...stage, name: 'West end', position: { x: 0, y: 0 } },
            1: { ...stage, name: 'East end', position: { x: 5000, y: 0 } },
          },
          edges: {},
        },
      })
    ),
  })

  const canvas = page.getByTestId('flow-canvas')
  const west = canvas.getByRole('group', { name: 'West end', exact: true })
  const east = canvas.getByRole('group', { name: 'East end', exact: true })
  const viewport = canvas.locator('.svelte-flow__viewport')
  const zoom = () =>
    viewport.evaluate(
      (element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).a
    )

  await expect(west).toHaveCount(1)
  await expect(east).toHaveCount(1)
  await expect.poll(zoom).toBeLessThan(0.5)
  await expect
    .poll(async () => {
      const [frame, left, right] = await Promise.all([
        canvas.boundingBox(),
        west.boundingBox(),
        east.boundingBox(),
      ])
      return (
        frame &&
        left &&
        right &&
        left.x >= frame.x &&
        right.x + right.width <= frame.x + frame.width
      )
    })
    .toBe(true)

  const fitted = await zoom()
  const bounds = (await canvas.boundingBox())!
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2
  )
  await page.mouse.wheel(0, 1000)
  await expect.poll(zoom).toBeLessThan(fitted)
  await canvas.getByRole('button', { name: /Mini Map/ }).dblclick()
  await expect.poll(zoom).toBeCloseTo(fitted, 4)
})
