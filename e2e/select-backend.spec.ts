import { _electron as electron, expect, test } from '@playwright/test'
import { chmod, mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

test('select a backend directory, verify on Save and switch to the protocol mock', async ({}, info) => {
  test.skip(
    process.platform === 'win32',
    'These two fixtures use POSIX launchers.'
  )
  const userData = info.outputPath('editor data')
  const root = info.outputPath('Test backend')
  const entry = join(root, 'bin', 'coral-backend')
  const marker = join(root, 'discovered')
  const mock = resolve('test_files/protocol-mock')
  await mkdir(join(root, 'bin'), { recursive: true })
  await writeFile(
    entry,
    `#!/bin/sh
touch "$(dirname "$0")/../discovered"
echo '{}'
`,
    { mode: 0o600 }
  )

  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: userData,
      XDG_CONFIG_HOME: join(userData, 'config'),
      DEALIIX_BACKEND_COMMAND: '',
      DEALIIX_CONFIGURATION: '',
    },
  })
  try {
    const page = await app.firstWindow()
    const settings = page.locator('#frontend-settings-modal')
    const open = async () => {
      await page.getByTitle('Settings', { exact: true }).click()
      await page
        .getByRole('menu')
        .getByRole('button', { name: 'Frontend Settings' })
        .click()
    }
    const select = async (directory?: string) => {
      await app.evaluate(({ dialog }, directory) => {
        dialog.showOpenDialog = async () => ({
          canceled: !directory,
          filePaths: directory ? [directory] : [],
        })
      }, directory)
      const button = settings.getByRole('button', { name: 'Select backend…' })
      await button.click()
      await expect(button).toBeEnabled()
    }
    const command = settings.getByRole('textbox', {
      name: 'Backend command',
      exact: true,
    })
    const save = settings.getByRole('button', { name: 'Save', exact: true })
    await open()
    await command.fill('keep this edit')
    await select()
    await expect(command).toHaveValue('keep this edit')
    await select(join(root, 'bin'))
    await expect(settings.getByRole('alert')).toContainText('bin/coral-backend')
    await select(root)
    await expect(settings.getByRole('alert')).toContainText('executable')
    await expect(command).toHaveValue('keep this edit')
    await chmod(entry, 0o755)
    await select(root)
    await expect(command).toHaveValue(JSON.stringify([entry]))
    await expect(realpath(marker)).rejects.toHaveProperty('code', 'ENOENT')
    await settings.getByRole('button', { name: 'Cancel', exact: true }).click()
    await open()
    await expect(command).toHaveValue('')
    await select(root)
    await save.click()
    await expect(settings.getByRole('alert')).toContainText(
      'invalid execution response'
    )
    await expect(
      readFile(join(userData, 'frontend.config.json'))
    ).rejects.toHaveProperty('code', 'ENOENT')
    await expect(realpath(marker)).resolves.toBeTruthy()
    const profile = settings.getByRole('textbox', {
      name: 'Backend configuration file',
      exact: true,
    })
    const companion = settings.getByRole('textbox', {
      name: 'Backend MCP command',
      exact: true,
    })
    await profile.fill('/previous/profile.json')
    await companion.fill('["/previous/mcp"]')
    await select(mock)
    await expect(profile).toHaveValue('')
    await expect(companion).toHaveValue('')
    await save.click()
    await expect(settings).toBeHidden()
    const sidebar = page.getByTestId('sidebar')
    await sidebar.hover()
    await expect(
      sidebar.getByTestId('sidebar-node').filter({ hasText: 'Model controls' })
    ).toBeVisible()
    const saved = JSON.parse(
      await readFile(join(userData, 'frontend.config.json'), 'utf8')
    )
    expect(JSON.parse(saved['Backend command'].value)).toEqual([
      join(mock, 'bin', 'coral-backend'),
    ])
  } finally {
    await app.close()
  }
})
