import { expect, test } from '@playwright/test'
import { tutorial } from './tutorials/capture'
import { manualSnapshot } from './tutorials/manual-snapshot'
import { thermalDashboard } from './fixtures/dashboard-file-input'

test('thermal inspection compares files and detection settings', async ({}, info) => {
  test.skip(
    !process.env.CORAL_TUTORIAL_DIR && !process.env.CORAL_MANUAL_CAPTURE,
    'Documentation capture only'
  )
  test.setTimeout(110000)
  const { app, page, start, dashboard, runScan } = await thermalDashboard(
    info,
    process.env.CORAL_MANUAL_PYTHON || 'python3'
  )
  try {
    await page.setViewportSize({ width: 1390, height: 1210 })
    const clip = tutorial('compare-thermal-scans')
    await clip.step(page, 'Choose a scan, then run the prepared workflow.', {
      target: start,
    })
    await runScan('board-a', 8, 6, true, [75, 17])
    await manualSnapshot(page, 'thermal-dashboard', dashboard)
    await clip.step(page, 'Read the CSV profile and heat map for board A.')
    await clip.step(page, 'Replace the input with board B and run again.')
    await runScan('board-b', 8, 6, true, [17])
    await clip.step(page, 'Compare board B using the results of its new run.')
    await clip.finish()

    if (process.env.CORAL_MANUAL_CAPTURE) {
      await page.setViewportSize({ width: 2200, height: 1000 })
      await page
        .getByRole('complementary', { name: 'Dashboard actions' })
        .getByRole('button', { name: 'Graph editor', exact: true })
        .click()
      await page.getByTitle('Layout', { exact: true }).click()
      await page
        .getByRole('button', { name: 'Horizontal', exact: true })
        .click()
      await expect(
        page.getByText('Horizontal graph layout updated')
      ).toBeVisible()
      await manualSnapshot(
        page,
        'thermal-graph',
        page.locator('.svelte-flow').first()
      )
    }
  } finally {
    await app.close()
  }
})
