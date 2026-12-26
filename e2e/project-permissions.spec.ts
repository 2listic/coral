import { _electron as electron, expect, test } from '@playwright/test'
import { resolve } from 'node:path'

test('saving one project permission keeps the other pending edits', async ({}, info) => {
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      CORAL_SETTINGS_PRESET: resolve('docker/presets/dev-stack.json'),
    },
  })
  try {
    const page = await app.firstWindow()
    // Keep this test login independent of the host keyring.
    await app.evaluate(({ safeStorage }) => {
      safeStorage.isEncryptionAvailable = () => false
    })
    await page.route('**/api/users/login', (route) =>
      route.fulfill({ json: { token: 'fixture' } })
    )
    const users = ['Anna', 'Bruno'].map((username, index) => ({
      user_id: index + 1,
      username,
      permission_level: 'read',
    }))
    const writes: number[] = []
    await page.route(/\/api\/projects(?:\/.*)?$/, async (route) => {
      const request = route.request()
      expect(request.headers().authorization).toBe('Bearer fixture')
      if (request.method() === 'PUT') {
        const id = Number(request.url().split('/').pop())
        const user = users[id - 1]
        user.permission_level = request.postDataJSON().permission_level
        writes.push(id)
        return route.fulfill({ json: { user } })
      }
      return route.fulfill({
        json: [
          {
            id: 7,
            name: 'Sample',
            description: 'Shared project',
            owner: { username: 'owner' },
            shared_users: users,
            updated_at: '2026-01-01',
          },
        ],
      })
    })
    await page.getByTitle('Login', { exact: true }).click()
    await page.locator('#login-username').fill('owner')
    await page.locator('#login-password').fill('fixture-password')
    await page
      .getByTestId('login-form')
      .locator('button[type="submit"]')
      .click()
    await expect(page.getByTitle('Log out (owner)')).toBeVisible()
    await page.getByTitle('Project', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Load Projects', exact: true })
      .click()
    const anna = page.getByLabel('Permission for Anna', { exact: true })
    const bruno = page.getByLabel('Permission for Bruno', { exact: true })
    await anna.selectOption('write')
    await bruno.selectOption('write')
    await page.getByRole('button', { name: 'Save permission for Anna' }).click()
    await expect(page.getByText('Anna (write)', { exact: true })).toBeVisible()
    await expect(page.getByText('Bruno (read)', { exact: true })).toBeVisible()
    await expect(bruno).toHaveValue('write')
    expect(writes).toEqual([1])
    await page
      .getByRole('button', { name: 'Save permission for Bruno' })
      .click()
    await expect(page.getByText('Bruno (write)', { exact: true })).toBeVisible()
    await anna.selectOption('read')
    await page.getByRole('button', { name: 'Save permission for Anna' }).click()
    await expect(page.getByText('Anna (read)', { exact: true })).toBeVisible()
    await expect(bruno).toHaveValue('write')
    expect(writes).toEqual([1, 2, 1])
  } finally {
    await app.close()
  }
})
