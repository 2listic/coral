import { expect, type Page } from '@playwright/test'

export async function nodesPanel(page: Page) {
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

  async function reveal() {
    await tile.hover()
    await expect(search).toBeVisible()
    await expect
      .poll(async () => (await panel.boundingBox())?.width ?? 0)
      .toBeGreaterThan(200)
  }
  async function pinOpen() {
    await pin.click()
    await expect(pin).toHaveAttribute('aria-pressed', 'true')
    await leavePanel()
    await expect(search).toBeVisible()
  }
  async function collapse() {
    await pin.click()
    await expect(pin).toHaveAttribute('aria-pressed', 'false')
    await leavePanel()
    await expect(search).toHaveCount(0)
    await expect
      .poll(async () => (await panel.boundingBox())?.width ?? 0)
      .toBeLessThan(60)
  }
  return { panel, pin, tile, reveal, pinOpen, collapse }
}
