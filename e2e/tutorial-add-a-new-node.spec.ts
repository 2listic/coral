import { test, expect } from './fixtures'
import { tutorial } from './tutorials/capture'
import { integerScene } from './fixtures/add-a-new-node'

test('Add a new node', async ({ page }) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const clip = tutorial('add-a-new-node')
  const { canvas, tile, value, edit, restore } = await integerScene(page)
  try {
    await clip.dragNodeToCanvas(
      page,
      'Drag the int node from the Nodes panel to the canvas.',
      tile
    )

    await expect(value).toBeVisible()
    await clip.frameNodes(
      canvas,
      canvas.locator('.svelte-flow__node').filter({ has: value })
    )
    await clip.step(page, 'Enter 5 as the input value.', { target: value })
    await edit()
    await clip.step(page, 'The Int node now has an input value of 5.', {
      target: value,
    })
    await clip.finish()
  } finally {
    await restore()
  }
})
