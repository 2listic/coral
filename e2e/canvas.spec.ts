import { test, expect } from './fixtures'
import { addNodeScene } from './fixtures/canvas-scenes'
import { simulateDragToCanvas } from './helpers'

test('dragging a node from sidebar creates it on the canvas', async ({
  page,
}) => {
  const { nodes, tile } = await addNodeScene(page)
  await simulateDragToCanvas(page, tile)
  await expect(nodes).toHaveCount(1)
  await expect(nodes.first()).toBeVisible()
})
