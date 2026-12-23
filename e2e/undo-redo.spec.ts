import path from 'path'
import { test, expect } from './fixtures'
import { simulateDragToCanvas } from './helpers'

const EMPTY_GRAPH = path.resolve('e2e/fixtures/empty-graph.json')

test('undo removes a node and redo restores it', async ({ page }) => {
  await page
    .locator('[data-testid="import-graph-input"]')
    .setInputFiles(EMPTY_GRAPH)
  await expect(page.locator('.svelte-flow__node')).toHaveCount(0)

  await expect(
    page.locator('[data-testid="sidebar-node"]').first()
  ).toBeVisible()
  await simulateDragToCanvas(page, '[data-testid="sidebar-node"]')

  const nodes = page.locator('.svelte-flow__node')
  await expect(nodes.first()).toBeVisible()
  const countAfterAdd = await nodes.count()

  // Undo — node should disappear
  await page.keyboard.press('Control+Z')
  await expect(nodes).toHaveCount(countAfterAdd - 1)

  // Redo — node should reappear
  await page.keyboard.press('Control+Shift+Z')
  await expect(nodes).toHaveCount(countAfterAdd)
})

test('undo applies while a closed dialog is still fading out', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Add empty group' }).click()
  await page.getByLabel('Network node name').fill('Fading')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  const group = page.getByRole('group', { name: 'Fading', exact: true })
  await expect(group).toBeVisible()

  // No wait for the dialog to leave the DOM: the key lands during its exit transition.
  await page.keyboard.press('Control+Z')
  await expect(group).toHaveCount(0)
})
