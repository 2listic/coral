import { test, expect } from './fixtures'
import { simulateDragToCanvas } from './helpers'
import { integerScene } from './fixtures/add-a-new-node'

test('Add a new node', async ({ page }) => {
  const { tile, value, edit, restore } = await integerScene(page)
  try {
    await simulateDragToCanvas(page, tile)
    await expect(value).toBeVisible()
    await edit()
  } finally {
    await restore()
  }
})
