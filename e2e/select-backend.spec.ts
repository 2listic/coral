import { _electron as electron, expect, test } from '@playwright/test'
import { chmod, mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { connect, localPort } from './desktopMcp'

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
      CORAL_BACKEND_COMMAND: '',
      CORAL_CONFIGURATION: '',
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
    const backendError = settings.getByRole('alert', { name: '', exact: true })
    await select(join(root, 'bin'))
    await expect(backendError).toContainText('bin/coral-backend')
    await select(root)
    await expect(backendError).toContainText('executable')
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
    await expect(backendError).toContainText('invalid execution response')
    await expect(
      readFile(join(userData, 'frontend.config.json'))
    ).rejects.toHaveProperty('code', 'ENOENT')
    await expect(realpath(marker)).resolves.toBeTruthy()
    const profile = settings.getByRole('textbox', {
      name: 'Backend configuration file',
      exact: true,
    })
    await expect(
      settings.getByRole('textbox', {
        name: 'Backend MCP command',
        exact: true,
      })
    ).toHaveCount(0)
    const port = await localPort()
    await settings.getByLabel('MCP port', { exact: true }).fill(String(port))
    await profile.fill('/previous/profile.json')
    await select(mock)
    await expect(profile).toHaveValue('')
    await save.click()
    // A changed MCP port keeps the dialog open to display the new endpoint.
    const endpoint = `http://127.0.0.1:${port}/mcp`
    await expect(settings.getByText(endpoint, { exact: true })).toBeVisible()
    await settings.getByRole('button', { name: 'Cancel', exact: true }).click()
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
    expect(saved).not.toHaveProperty('Backend MCP command')
    const token = (await readFile(join(userData, 'mcp-token'), 'utf8')).trim()
    const client = await connect(endpoint, token)
    try {
      const description = await client.callTool({
        name: 'describe_service',
        arguments: {},
      })
      expect(description.structuredContent).toMatchObject({
        id: 'mock',
        operations: expect.arrayContaining([
          'discover_nodes',
          'inspect_discovered_nodes',
          'import_workflow_source',
        ]),
      })
      const discovery = await client.callTool({
        name: 'discover_nodes',
        arguments: {
          query: 'Gain',
          configuration_digest:
            description.structuredContent?.configuration_digest,
        },
      })
      expect(discovery.structuredContent).toMatchObject({
        candidates: [{ label: 'Gain' }],
      })
    } finally {
      await client.close()
    }
  } finally {
    await app.close()
  }
})
