import { test, expect } from './fixtures'
import { manualSnapshot } from './tutorials/manual-snapshot'
import { tutorial } from './tutorials/capture'

test('shows, pins and collapses the Nodes panel', async ({ page }) => {
  const clip = tutorial('nodes-panel')
  const panel = page.getByTestId('sidebar')
  const search = panel.getByTestId('sidebar-search')
  const pin = page.getByTitle('Switch between fixed and collapsible menu')
  const leavePanel = () =>
    page.getByTestId('flow-canvas').hover({ position: { x: 250, y: 160 } })

  if ((await pin.getAttribute('aria-pressed')) === 'true') await pin.click()
  await expect(pin).toHaveAttribute('aria-pressed', 'false')
  await leavePanel()
  await expect(search).toHaveCount(0)

  const tile = panel.getByTestId('sidebar-node').first()
  await clip.step(page, 'Move the pointer onto the left rail.', {
    target: tile,
  })
  await tile.hover()
  await expect(search).toBeVisible()
  await expect
    .poll(async () => (await panel.boundingBox())?.width ?? 0)
    .toBeGreaterThan(200)
  await clip.step(page, 'Click the menu icon to pin the Nodes panel.', {
    target: pin,
  })

  await pin.click()
  await expect(pin).toHaveAttribute('aria-pressed', 'true')
  await leavePanel()
  await expect(search).toBeVisible()
  await manualSnapshot(page, 'nodes-panel-pinned', panel)
  await clip.step(page, 'Click again to unpin, then move away.', {
    target: pin,
  })

  await pin.click()
  await expect(pin).toHaveAttribute('aria-pressed', 'false')
  await leavePanel()
  await expect(search).toHaveCount(0)
  await expect
    .poll(async () => (await panel.boundingBox())?.width ?? 0)
    .toBeLessThan(60)
  await clip.step(page, 'The panel is collapsed.')
  await clip.finish()
})
