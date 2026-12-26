import { test, expect } from './fixtures'
import { addNodeScene, connectScene } from './fixtures/canvas-scenes'
import { connectHandles } from './helpers'
import { tutorial } from './tutorials/capture'
import { manualSnapshot } from './tutorials/manual-snapshot'

const closeTogether = { x: 355, y: 330 }

test('record adding a node to the canvas', async ({ page }) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const clip = tutorial('add-node')
  await clip.pinNodesPanel(page)
  const { nodes, tile } = await addNodeScene(page)
  await clip.dragNodeToCanvas(
    page,
    'Drag a node from the Nodes panel to the canvas.',
    tile
  )
  await expect(nodes).toHaveCount(1)
  await clip.frameNodes(page.getByTestId('flow-canvas'), nodes.first())
  await clip.step(page, 'The node is now on the canvas.', {
    target: nodes.first(),
  })
  await clip.finish()
})

test('record connecting two ports', async ({ page }) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const clip = tutorial('connect-ports')
  await clip.pinNodesPanel(page)
  const { nodes, source, target } = await connectScene(page, closeTogether)
  const canvas = page.getByTestId('flow-canvas')
  const bounds = await canvas.boundingBox()
  if (!bounds) throw new Error('Canvas is unavailable for recording')
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + 120)
  await page.mouse.wheel(0, 300)
  await clip.frameNodes(canvas, nodes.first(), nodes.last())
  await clip.connectPorts(
    page,
    'Drag from the output port to the input port.',
    source,
    target
  )
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
  await clip.step(page, 'The line shows the connection.')
  await clip.finish()
})

test('capture the connected ports manual figure', async ({ page }) => {
  test.skip(!process.env.CORAL_MANUAL_CAPTURE, 'Manual screenshot only')
  const { source, target } = await connectScene(page, closeTogether)
  await connectHandles(page, source, target)
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
  await manualSnapshot(page, 'connected-ports')
})
