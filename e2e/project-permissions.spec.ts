import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

test('saving one project permission keeps the other pending edits', async ({}, info) => {
  const profile = info.outputPath('userdata')
  await mkdir(profile, { recursive: true })
  await writeFile(
    join(profile, 'dealiix-storage.json'),
    JSON.stringify({ access_token: 'fixture', username: 'owner' })
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: profile,
      CORAL_SETTINGS_PRESET: resolve('docker/presets/dev-stack.json'),
    },
  })
  try {
    const page = await app.firstWindow()
    const users = ['Anna', 'Bruno'].map((username, index) => ({
      user_id: index + 1,
      username,
      permission_level: 'read',
    }))
    const writes: number[] = []
    await page.route('**/api/projects/**', async (route) => {
      const request = route.request()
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
    expect(writes).toEqual([1, 2])
  } finally {
    await app.close()
  }
})
