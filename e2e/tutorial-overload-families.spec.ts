import { test, expect } from './fixtures'
import { overloadFamilies } from './fixtures/overload-families'
import { manualSnapshot } from './tutorials/manual-snapshot'

test('choosing a variant on one family narrows the family connected to it', async ({
  page,
}) => {
  test.skip(!process.env.CORAL_MANUAL_CAPTURE, 'Manual screenshot only')
  const { triangulation, generator, finalize } = await overloadFamilies(page)
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.getByTitle('Layout', { exact: true }).click()
  await page.getByRole('button', { name: 'Horizontal', exact: true }).click()
  await expect(page.getByText('Horizontal graph layout updated')).toBeVisible()
  await manualSnapshot(page, 'unified-node-overload', triangulation)
  await finalize()
  await manualSnapshot(page, 'unified-node-passthrough', generator)
})
