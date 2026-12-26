import { expect } from '@playwright/test'
import { test } from './fixtures'
import { nodesPanel } from './fixtures/nodes-panel'

test('shows, pins and collapses the Nodes panel', async ({ page }) => {
  const panel = await nodesPanel(page)
  await panel.reveal()
  await panel.pinOpen()
  await panel.collapse()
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
  await page.keyboard.press('Shift+Tab')
  await expect(panel.pin).toBeFocused()
  await expect(page.locator('.palette.expanded')).toBeVisible()
  await panel.pin.press('Enter')
  await expect(panel.pin).toHaveAttribute('aria-pressed', 'true')
  await panel.pin.press('Enter')
  await expect(search).toHaveCount(0)
})
