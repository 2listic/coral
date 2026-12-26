import { expect, type Page } from '@playwright/test'
import { pinNodesPanel } from '../helpers'

export async function integerScene(page: Page) {
  const pin = page.getByTitle('Switch between fixed and collapsible menu')
  const initiallyPinned = await pin.getAttribute('aria-pressed')
  await pinNodesPanel(page)
  const canvas = page.getByTestId('flow-canvas')
  const tile = page.getByTestId('sidebar-node').filter({
    has: page.getByText('int', { exact: true }),
  })
  const value = page.getByRole('textbox', { name: 'Input value for Int' })

  async function edit() {
    await value.click()
    await value.fill('5')
    await canvas.locator('.svelte-flow__pane').click()
    await expect(value).toHaveValue('5')
  }
  async function restore() {
    if ((await pin.getAttribute('aria-pressed')) !== initiallyPinned)
      await pin.click()
  }
  return { canvas, tile, value, edit, restore }
}
