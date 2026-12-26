import {
  _electron as electron,
  expect,
  type ElectronApplication,
  type TestInfo,
} from '@playwright/test'
import { localPort } from '../desktopMcp'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export async function openSettings(app: ElectronApplication) {
  const page = await app.firstWindow()
  await page.getByTitle('Settings', { exact: true }).click()
  await page
    .getByRole('menu')
    .getByRole('button', { name: 'Frontend Settings', exact: true })
    .click()
  return page.locator('#frontend-settings-modal')
}
export async function mcpSetup(info: TestInfo) {
  const backend = info.outputPath('backend.cjs')
  const profile = info.outputPath('backend-profile.json')
  const userData = info.outputPath('userdata')
  const workflowDirectory = info.outputPath('workflows')
  const port = await localPort()
  const url = `http://127.0.0.1:${port}`
  await mkdir(dirname(backend), { recursive: true })
  await mkdir(workflowDirectory, { recursive: true })
  await writeFile(
    backend,
    `require(${JSON.stringify(join(process.cwd(), 'test_files/protocol-mock/backend.cjs'))})`
  )
  await writeFile(
    profile,
    JSON.stringify({
      backend: { id: 'mock' },
      configuration: {
        Greeting: {
          value: 'hello',
          default_value: 'hello',
          documentation: '',
          pattern: '[Anything]',
          pattern_description: '[Anything]',
        },
      },
    })
  )
  // Legacy companion descriptors must not be loaded.
  await writeFile(backend + '.mcp.json', 'invalid')
  const launch = () =>
    electron.launch({
      args: [process.cwd(), '--no-sandbox'],
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: userData,
        PI_CODING_AGENT_DIR: info.outputPath('pi-profile'),
        OPENAI_API_KEY: '',
        XDG_CONFIG_HOME: info.outputPath('config'),
        XDG_STATE_HOME: info.outputPath('state'),
        CORAL_BACKEND_COMMAND: JSON.stringify([process.execPath, backend]),
        CORAL_CONFIGURATION: profile,
      },
    })
  async function initialSettings(app: ElectronApplication) {
    const firstPage = await app.firstWindow()
    await firstPage.waitForSelector('[data-testid="flow-canvas"]')
    const notice = firstPage.getByText('MCP is listening at', { exact: false })
    const initialStatus = await firstPage.evaluate(() =>
      window.electron.frontendSettings.mcpStatus()
    )
    if (initialStatus.platform) {
      await expect(notice).toContainText(initialStatus.platform)
      // The canvas can receive a drop even while the notice is visible.
      expect(
        await notice.evaluate((message) => {
          const { left, top, width, height } = message.getBoundingClientRect()
          const target = document.elementFromPoint(
            left + width / 2,
            top + height / 2
          )
          return !!target && !message.closest('section')?.contains(target)
        })
      ).toBe(true)
      await firstPage
        .locator('article.info')
        .getByRole('button', { name: 'Dismiss notification' })
        .click()
    }
    const settings = await openSettings(app)
    async function copyConfiguration() {
      await expect(
        settings.getByRole('checkbox', { name: 'Enable MCP' })
      ).toBeChecked()
      await settings.getByLabel('MCP port', { exact: true }).fill(String(port))
      await settings
        .getByLabel('Workflow directory', { exact: true })
        .fill(workflowDirectory)
      await settings.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(
        settings.getByText(url + '/mcp', { exact: true })
      ).toBeVisible()
      if (!initialStatus.platform)
        await expect(notice).toContainText(url + '/mcp')
      await expect(
        settings.getByRole('textbox', { name: 'Backend MCP command' })
      ).toHaveCount(0)

      await app.evaluate(({ clipboard }) => {
        clipboard.writeText = (text) => {
          Object.assign(globalThis, { copiedMcpConfiguration: text })
        }
      })
      await settings
        .getByRole('button', { name: 'Copy Codex configuration' })
        .click()
      await expect(settings.getByText('Configuration copied.')).toBeVisible()
    }
    return { settings, copyConfiguration }
  }
  return { launch, port, url, userData, workflowDirectory, initialSettings }
}
