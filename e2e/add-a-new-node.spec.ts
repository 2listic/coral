import { test, expect } from './fixtures'
import { pinNodesPanel, tutorial } from './tutorials/capture'

test('Add a new node', async ({ page }) => {
  const clip = tutorial('add-a-new-node')
  const pin = page.getByTitle('Switch between fixed and collapsible menu')
  const initiallyPinned = await pin.getAttribute('aria-pressed')
  await pinNodesPanel(page)
  try {
    const canvas = page.getByTestId('flow-canvas')
    const tile = page.getByTestId('sidebar-node').filter({
      has: page.getByText('int', { exact: true }),
    })
    await clip.dragNodeToCanvas(
      page,
      'Drag the int node from the Nodes panel to the canvas.',
      tile
    )

    const value = page.getByRole('textbox', { name: 'Input value for Int' })
    await expect(value).toBeVisible()
    await clip.frameNodes(
      canvas,
      canvas.locator('.svelte-flow__node').filter({ has: value })
    )
    await clip.step(page, 'Enter 5 as the input value.', { target: value })
    await value.click()
    await value.fill('5')
    await canvas.locator('.svelte-flow__pane').click()
    await expect(value).toHaveValue('5')

    await clip.step(page, 'The Int node now has an input value of 5.', {
      target: value,
    })
    await clip.finish()
  } finally {
    if ((await pin.getAttribute('aria-pressed')) !== initiallyPinned)
      await pin.click()
  }
})
