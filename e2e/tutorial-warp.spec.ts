import { expect, test } from '@playwright/test'
import { manualSnapshot } from './tutorials/manual-snapshot'
import { tutorial } from './tutorials/capture'

test.use({ trace: 'off', video: 'off' })

test('deforms the 4C solid with Warp by Vector', async ({ browser }) => {
  const clip = tutorial('warp-by-vector')
  test.skip(
    !clip.enabled && !process.env.CORAL_MANUAL_CAPTURE,
    'Only recorded for the 4C tutorial'
  )
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
  })
  const button = (label: string) =>
    page.locator(`button:visible:has-text("${label}")`).first()
  const menu = (label: string) =>
    page.locator(`.v-list-item__title:visible:has-text("${label}")`).first()
  const scale = page
    .locator('.v-expansion-panel-content:visible input:visible')
    .first()
  async function applyScale(value: string) {
    await scale.fill(value)
    await scale.press('Tab')
    await button('Apply').click()
    await expect(button('Apply')).toBeDisabled()
    // The remote render arrives after the property update.
    await page.waitForTimeout(900)
  }

  try {
    await page.goto(process.env.CORAL_TUTORIAL_VISUALIZER_URL!)
    await button('Enter Edit Mode').waitFor()
    await page.waitForTimeout(1100)
    // Frame the inner curve and both end faces before the comparison.
    await page.mouse.move(770, 490)
    await page.mouse.down()
    await page.mouse.move(670, 400, { steps: 24 })
    await page.mouse.up()
    await page.waitForTimeout(900)
    await clip.step(page, 'Open the final 4C solid at time 50')
    const color = page
      .locator('div.v-input:visible:has(label:has-text("Color by"))')
      .first()
    await color.click()
    const displacement = menu('displacement')
    await displacement.waitFor()
    await clip.step(page, 'Color the original mesh by point displacement', {
      target: displacement,
    })
    await displacement.click()
    await page.waitForTimeout(700)
    await clip.step(
      page,
      'Color shows magnitude. The mesh still has its original shape.',
      { seconds: 3 }
    )
    await manualSnapshot(
      page,
      'fourc-displacement',
      page.locator('.coral-main-viewport')
    )
    await button('Filter').click()
    const warp = menu('Warp by Vector')
    await warp.scrollIntoViewIfNeeded()
    await clip.step(
      page,
      'Choose Warp by Vector to move points along displacement',
      { target: warp, seconds: 3 }
    )
    await warp.click()
    await page.waitForTimeout(1100)
    await page.getByText('Properties', { exact: true }).first().click()
    await button('Default').click()
    await expect(scale).toHaveValue(/^1(\.0+)?$/)
    await clip.step(page, 'Scale Factor 1 shows the physical displacement', {
      target: scale,
      seconds: 3,
    })
    await applyScale('0')
    await clip.step(
      page,
      'At scale 0, compare the original outline and the color bar',
      { seconds: 3 }
    )
    await applyScale('10')
    await clip.step(
      page,
      'At scale 10, the mesh expands. The displacement values stay the same.',
      { seconds: 4 }
    )
    await manualSnapshot(page, 'fourc-warp')
    await clip.step(page, 'Save the exaggerated geometry as a separate VTU', {
      target: button('Save Result'),
    })
    await button('Save Result').click()
    await page
      .locator(
        'div.v-input:visible:has(label:has-text("Output filename")) input'
      )
      .first()
      .fill('warped.vtu')
    await clip.step(page, 'Keep fourc-solid.vtu as the reference mesh')
    await page
      .locator('.v-dialog--active button:visible:has-text("Save")')
      .click()
    await expect(
      page.getByText('Saved pipeline result to warped.vtu')
    ).toBeVisible()
    await page.waitForTimeout(1100)
    await applyScale('1')
    await clip.step(page, 'Return to scale 1 for the physical shape', {
      seconds: 3,
    })
    await clip.finish()
  } finally {
    await page.close()
  }
})
