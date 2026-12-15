import { tutorial } from './tutorials/capture'
import path from 'path'
import { test, expect } from './fixtures'
import { connectHandles } from './helpers'

const TWO_NODES_FIXTURE = path.resolve('e2e/fixtures/two-nodes-no-edges.json')

test('connecting an output handle to a compatible input handle creates an edge', async ({
  page,
}) => {
  const clip = tutorial('connect-ports')
  await clip.pinNodesPanel(page)
  await page
    .locator('[data-testid="import-graph-input"]')
    .setInputFiles(TWO_NODES_FIXTURE)

  const nodes = page.locator('.svelte-flow__node')
  await expect(nodes).toHaveCount(2)

  const sourceHandle = nodes.first().locator('.svelte-flow__handle-right')
  const targetHandle = nodes.last().locator('.svelte-flow__handle-left').first()

  const canvas = page.getByTestId('flow-canvas')
  if (clip.enabled) {
    const bounds = await canvas.boundingBox()
    if (!bounds) throw new Error('Canvas is unavailable for recording')
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + 120)
    await page.mouse.wheel(0, 300)
  }
  await clip.frameNodes(canvas, nodes.first(), nodes.last())
  await clip.step(page, 'Start at the output port.', { target: sourceHandle })
  await clip.step(page, 'Drag to the compatible input port.', {
    target: targetHandle,
  })
  await connectHandles(page, sourceHandle, targetHandle)

  await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
  await clip.step(page, 'The line shows the connection.')
  await clip.finish()
})
