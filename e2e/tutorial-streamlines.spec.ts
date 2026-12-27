import { expect, test } from '@playwright/test'
import { manualSnapshot } from './tutorials/manual-snapshot'
import { tutorial } from './tutorials/capture'

test.use({ trace: 'off', video: 'off' })

test('traces velocity in the Lethe cavity', async ({ browser }) => {
  const clip = tutorial('lethe-streamlines')
  test.skip(
    !clip.enabled && !process.env.CORAL_MANUAL_CAPTURE,
    'Only recorded for the Lethe tutorial'
  )
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
  })
  const button = (label: string) =>
    page.locator(`button:visible:has-text("${label}")`).first()
  const menu = (label: string) =>
    page.locator(`.v-list-item__title:visible:has-text("${label}")`).first()
  try {
    await page.goto(process.env.CORAL_TUTORIAL_VISUALIZER_URL!)
    await button('Enter Edit Mode').waitFor()
    await page.waitForTimeout(1100)
    await clip.step(
      page,
      'Open lethe-cavity.vtu with the supplied state file in the same folder'
    )
    await page
      .locator('div.v-input:visible:has(label:has-text("Color by"))')
      .first()
      .click()
    const velocity = menu('velocity')
    await velocity.waitFor()
    await clip.step(page, 'Color by point velocity to see the speed', {
      target: velocity,
    })
    await velocity.click()
    await page.waitForTimeout(1000)
    await manualSnapshot(
      page,
      'lethe-velocity',
      page.locator('.coral-main-viewport')
    )
    await clip.step(
      page,
      'The lid moves to the right. Where does the flow return?',
      { seconds: 3 }
    )
    await button('Filter').click()
    const stream = menu('Streamline')
    await stream.scrollIntoViewIfNeeded()
    await clip.step(page, 'Choose Streamline to trace the velocity field', {
      target: stream,
    })
    await stream.click()
    await page.getByText('Streamline 1', { exact: true }).first().waitFor()
    await page.waitForTimeout(1200)
    await clip.step(
      page,
      'The default seeds produce too many curves to follow',
      { seconds: 3 }
    )
    await clip.step(page, 'Load a saved pipeline with a shorter seed line', {
      target: button('Load State'),
    })
    await button('Load State').click()
    const state = page
      .getByText('lethe.coral.state.json', { exact: true })
      .last()
    await state.waitFor()
    await clip.step(page, 'Select the preset with 18 seeds at y = 0.63', {
      target: state,
      seconds: 3,
    })
    await state.click()
    const loaded = page.getByText(
      'Loaded application state from lethe.coral.state.json'
    )
    await expect(loaded).toBeVisible({ timeout: 15000 })
    await loaded.waitFor({ state: 'hidden', timeout: 11000 })
    await page.waitForTimeout(900)
    await manualSnapshot(page, 'lethe-streamlines')
    await clip.step(
      page,
      'Follow the clockwise return flow below the lid. Red marks speeds of 0.5 or higher.',
      { seconds: 4 }
    )
    await clip.step(page, 'Save the curves separately from the cavity mesh', {
      target: button('Save Result'),
    })
    await button('Save Result').click()
    await page
      .locator(
        'div.v-input:visible:has(label:has-text("Output filename")) input'
      )
      .first()
      .fill('lines.vtp')
    await clip.step(page, 'Use VTP for the streamline geometry')
    await page
      .locator('.v-dialog--active button:visible:has-text("Save")')
      .click()
    await expect(
      page.getByText('Saved pipeline result to lines.vtp')
    ).toBeVisible()
    await clip.step(page, 'Each seed gives a forward and a backward trace', {
      seconds: 3,
    })
    await clip.finish()
  } finally {
    await page.close()
  }
})
