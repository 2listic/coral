import { test, expect } from './fixtures'
import { connectRecorder } from '../site/scripts/start-recording.mjs'

test('tutorial recorder emits a locator and a click in Electron', async ({
  page,
}) => {
  const actions: string[] = []
  const stop = await connectRecorder(page, (code: string) => actions.push(code))
  try {
    const settings = page.getByTitle('Settings', { exact: true })
    await expect(settings).toBeVisible()
    const box = await settings.boundingBox()
    if (!box) throw new Error('Settings button has no bounds')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page.getByRole('menu')).toBeVisible()
    await expect.poll(() => actions.join('\n')).toMatch(/Settings.*\.click\(/)
  } finally {
    await stop()
  }
})
