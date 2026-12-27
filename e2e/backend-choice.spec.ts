import { _electron as electron, expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { startPythonBridge } from './pythonBridge'

test('Frontend Settings switches between the desktop command, mock and Python connections', async ({}, info) => {
  const origin = 'http://127.0.0.1:4173'
  const bridge = await startPythonBridge(info, origin, 'demo')
  try {
    const token = await bridge.ready
    const userData = info.outputPath('userdata')
    const app = await electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: userData,
        CORAL_BACKEND_COMMAND: JSON.stringify([
          process.cwd() + '/backends/python/src/orchestrator',
        ]),
        CORAL_CONFIGURATION: info.outputPath('backend.config.json'),
      },
    })
    try {
      const page = await app.firstWindow()
      const settings = page.getByTitle('Settings', { exact: true })
      const button = (name: string) =>
        page.getByRole('button', { name, exact: true })
      const frontend = async () => {
        await settings.click()
        await button('Frontend Settings').click()
      }
      const backend = page.getByLabel('Backend', { exact: true })
      const dialog = page.locator('#frontend-settings-modal')
      await settings.click()
      await expect(button('Backend Settings')).toBeVisible({ timeout: 15000 })
      await button('Frontend Settings').click()
      await expect(backend).toHaveValue('command')
      await expect(backend.locator('option')).toHaveCount(4)
      const command = dialog.getByRole('textbox', {
        name: 'Backend command',
        exact: true,
      })
      const config = dialog.getByRole('textbox', {
        name: 'Backend configuration file',
        exact: true,
      })
      const savedCommand = await command.inputValue()
      const savedConfig = await config.inputValue()
      await command.fill('unfinished')
      await config.fill('relative.json')
      await backend.selectOption('mock')
      await expect(command).toBeHidden()
      await dialog.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(
        page.getByRole('group', { name: 'Generate samples', exact: true })
      ).toBeVisible()
      const view = (name: string) =>
        page
          .getByRole('navigation', { name: 'Editor views' })
          .getByRole('button', { name, exact: true })
          .last()
          .click()
      await view('Dashboard')
      await button('Start run').click()
      const grid = page.getByRole('region', { name: 'Dashboard grid' })
      await expect(grid.getByLabel('Sample count', { exact: true })).toHaveText(
        '3',
        { timeout: 14000 }
      )
      await expect(grid.getByRole('img', { name: 'map.png' })).toBeVisible()
      await view('Graph editor')
      await settings.click()
      await expect(button('Backend Settings')).toHaveCount(0)
      await button('Frontend Settings').click()
      await backend.selectOption('command')
      await expect(command).toHaveValue(savedCommand)
      await expect(config).toHaveValue(savedConfig)
      // A valid but uncommitted command must not become the next startup default.
      await command.fill(JSON.stringify([process.execPath, '--version']))
      await config.fill(info.outputPath('draft.json'))
      await backend.selectOption('remote')
      await page
        .getByLabel('HTTPS exchange URL')
        .fill('http://127.0.0.1:1/exchange')
      await page.getByLabel('Session token').fill('dummy')
      await button('Connect').click()
      await button('Switch backend').click()
      await expect(dialog.getByRole('alert')).toContainText(
        'HTTPS exchange URL'
      )
      await expect(page.locator('.svelte-flow__node')).toHaveCount(6)
      await backend.selectOption('local')
      await page.getByLabel('Port on 127.0.0.1').fill(String(bridge.port))
      await page.getByLabel('Bridge origin').fill(origin)
      await expect(page.getByLabel('Session token')).toHaveValue('')
      await page.getByLabel('Session token').fill('incorrect')
      await button('Connect').click()
      await button('Switch backend').click()
      await expect(dialog.getByRole('alert')).toContainText(
        'rejected the session token (HTTP 401)'
      )
      await page.getByLabel('Session token').fill(token)
      await button('Connect').click()
      await button('Switch backend').click()
      await expect(dialog).toBeHidden({ timeout: 15000 })
      await expect(page.locator('.svelte-flow__node')).toHaveCount(3)
      expect(
        await readFile(userData + '/frontend.config.json', 'utf8')
      ).not.toContain(token)
      await settings.click()
      await button('Backend Settings').click()
      await expect(
        page.getByRole('heading', { name: 'Backend Settings' })
      ).toBeVisible()
      await expect(button('Save to workflow')).toBeVisible()
      await button('Cancel').click()
      await frontend()
      await expect(backend).toHaveValue('local')
      await expect(page.getByLabel('Session token')).toHaveValue('')
      // Route just the test URL to the local bridge. The main process still
      // constructs the HTTPS request and the bridge checks origin and token.
      const remote = 'https://coral-test.invalid/exchange'
      await app.evaluate(
        (_, { remote, endpoint }) => {
          const send = globalThis.fetch
          globalThis.fetch = (input, init) =>
            send(input === remote ? endpoint : input, init)
        },
        { remote, endpoint: bridge.endpoint }
      )
      await backend.selectOption('remote')
      await page.getByLabel('HTTPS exchange URL').fill(remote)
      await page.getByLabel('Session token').fill(token)
      await button('Connect').click()
      await button('Switch backend').click()
      await expect(dialog).toBeHidden({ timeout: 15000 })
      await frontend()
      await expect(backend).toHaveValue('remote')
      await expect(page.getByLabel('HTTPS exchange URL')).toHaveValue(remote)
      await expect(page.getByLabel('Session token')).toHaveValue('')
      const saved = await readFile(userData + '/frontend.config.json', 'utf8')
      expect(saved).not.toContain(token)
      expect(saved).not.toContain(remote)
      const preferences = JSON.parse(saved)
      expect(preferences['Backend command'].value).toBe(savedCommand)
      expect(preferences['Backend configuration file'].value).toBe(savedConfig)
      await backend.selectOption('command')
      await dialog.getByRole('button', { name: 'Save', exact: true }).click()
      await button('Switch backend').click()
      await expect(dialog).toBeHidden({ timeout: 15000 })
      await expect(page.locator('.svelte-flow__node')).toHaveCount(0)
      await frontend()
      await expect(backend).toHaveValue('command')
    } finally {
      await app.close()
    }
  } finally {
    await bridge.close()
  }
})
