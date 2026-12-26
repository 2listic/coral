import { expect, test } from './fixtures'

test('navigates the action menus by keyboard in a short window', async ({
  page,
}) => {
  const previous = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }))
  try {
    await page.setViewportSize({ width: 980, height: 360 })
    const menu = page.getByRole('menu')
    for (const title of ['File', 'Layout', 'Settings']) {
      const trigger = page.getByTitle(title, { exact: true })
      await trigger.press('Enter')
      await expect(menu).toBeInViewport({ ratio: 0.99 })
      const enabled = menu.locator('button:enabled')
      await expect(enabled.first()).toBeFocused()
      await page.keyboard.press('ArrowUp')
      await expect(enabled.last()).toBeFocused()
      await page.keyboard.press('ArrowDown')
      await expect(enabled.first()).toBeFocused()
      if ((await enabled.count()) > 1) {
        await page.keyboard.press('ArrowDown')
        await expect(enabled.nth(1)).toBeFocused()
      }
      await page.keyboard.press('End')
      await expect(enabled.last()).toBeFocused()
      await page.keyboard.press('Home')
      await expect(enabled.first()).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(menu).toHaveCount(0)
      await expect(trigger).toBeFocused()
      await trigger.press('ArrowUp')
      await expect(enabled.last()).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
    }
  } finally {
    await page.setViewportSize(previous)
  }
})

test('returns focus to the trigger after a keyboard selection', async ({
  page,
}) => {
  const trigger = page.getByTitle('Layout', { exact: true })
  await trigger.press('Enter')
  const menu = page.getByRole('menu')
  await expect(menu.getByRole('button', { name: 'Horizontal' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(menu).toHaveCount(0)
  await expect(trigger).toBeFocused()
})
