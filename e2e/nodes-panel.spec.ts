import { expect } from '@playwright/test'
import { test } from './fixtures'
import { nodesPanel } from './fixtures/nodes-panel'

test('shows, pins and collapses the Nodes panel', async ({ page }) => {
  const panel = await nodesPanel(page)
  await panel.reveal()
  await panel.pinOpen()
  await panel.pin.click()
  await expect(panel.pin).toHaveAttribute('aria-pressed', 'false')
  await expect(panel.panel.getByTestId('sidebar-search')).toHaveCount(0)
  await expect(page.locator('.palette.expanded')).toHaveCount(0)
})

test('keeps Nodes open when moving to the pin by mouse or keyboard', async ({
  page,
}) => {
  const panel = await nodesPanel(page)
  const search = panel.panel.getByTestId('sidebar-search')
  await panel.reveal()
  await panel.pin.hover()
  await expect(page.locator('.palette.expanded')).toBeVisible()
  await search.focus()
  await page.getByTestId('flow-canvas').hover({ position: { x: 250, y: 160 } })
  // Saved subnetworks add a Remove button each before the search field.
  const removeButtons = panel.panel.getByRole('button', { name: /^Remove / })
  for (let i = (await removeButtons.count()) - 1; i >= 0; i--) {
    await page.keyboard.press('Shift+Tab')
    await expect(removeButtons.nth(i)).toBeFocused()
    await expect(page.locator('.palette.expanded')).toBeVisible()
  }
  await page.keyboard.press('Shift+Tab')
  await expect(panel.pin).toBeFocused()
  await expect(page.locator('.palette.expanded')).toBeVisible()
  await panel.pin.press('Enter')
  await expect(panel.pin).toHaveAttribute('aria-pressed', 'true')
  await panel.pin.press('Enter')
  await expect(search).toHaveCount(0)
})
