import { expect, test, type Locator, type Page } from '@playwright/test'
import { waitForToasts } from '../helpers'

export async function manualSnapshot(page: Page, id: string, target?: Locator) {
  if (!process.env.CORAL_MANUAL_CAPTURE) return
  await waitForToasts(page)
  const info = test.info()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  if (target) await expect(target).toBeVisible()
  const path = info.outputPath(`${id}.png`)
  const clip = await target?.boundingBox()
  if (target && !clip)
    throw new Error(`The manual figure ${id} has no capture area`)
  // Hidden Electron windows may not deliver the animation frames that
  // Playwright's element screenshot uses to establish layout stability.
  await page.screenshot({
    path,
    ...(clip && { clip }),
    scale: 'css',
    animations: 'disabled',
    caret: 'hide',
  })
  await info.attach(`manual:${id}`, { path, contentType: 'image/png' })
}
