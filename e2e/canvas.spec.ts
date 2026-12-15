import { tutorial } from './tutorials/capture'
import path from 'path'
import { test, expect } from './fixtures'
import { simulateDragToCanvas } from './helpers'

const EMPTY_GRAPH = path.resolve('e2e/fixtures/empty-graph.json')

test('dragging a node from sidebar creates it on the canvas', async ({
  page,
}) => {
  const clip = tutorial('add-node')
  await clip.pinNodesPanel(page)
  await page
    .locator('[data-testid="import-graph-input"]')
    .setInputFiles(EMPTY_GRAPH)
  await expect(page.locator('.svelte-flow__node')).toHaveCount(0)

  await expect(
    page.locator('[data-testid="sidebar-node"]').first()
  ).toBeVisible()
  const tile = page.getByTestId('sidebar-node').first()
  await clip.step(page, 'Drag a node from the Nodes panel to the canvas.', {
    target: tile,
  })
  await simulateDragToCanvas(page, '[data-testid="sidebar-node"]')

  // @xyflow renders each canvas node inside a .svelte-flow__node wrapper
  const node = page.locator('.svelte-flow__node').first()
  await expect(node).toBeVisible()
  await clip.frameNodes(page.getByTestId('flow-canvas'), node)
  await clip.step(page, 'The node is now on the canvas.', { target: node })
  await clip.finish()
})
