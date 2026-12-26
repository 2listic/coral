import { _electron as electron, expect, type TestInfo } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

export async function dashboardRun(info: TestInfo) {
  const profile = info.outputPath('profile.json')
  const file = info.outputPath('dashboard-mock.json')
  await mkdir(dirname(profile), { recursive: true })
  const fixture = JSON.parse(
    await readFile(resolve('examples/workflows/dashboard-mock.json'), 'utf8')
  )
  fixture.workflow.nodes['0'].configuration.wait_ms = '6500'
  const original = JSON.stringify(fixture)
  await writeFile(file, original)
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
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      CORAL_CONFIGURATION: profile,
      CORAL_BACKEND_COMMAND: JSON.stringify([
        process.execPath,
        resolve('test_files/protocol-mock/backend.cjs'),
      ]),
    },
  })
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('sidebar-node').first()).toBeVisible()
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [file],
      })
    }, file)
    await page
      .getByRole('complementary', { name: 'Workflow actions' })
      .getByRole('button', { name: 'Import / Export', exact: true })
      .click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    await expect(
      page.getByRole('button', { name: 'Configure Prepared stage' })
    ).toBeVisible()
    const open = (action: 'Open' | 'Configure' = 'Open') =>
      page
        .getByRole('navigation', { name: 'Editor views' })
        .getByRole('button', {
          name: action === 'Open' ? 'Dashboard' : 'Dashboard editor',
          exact: true,
        })
        .click()
    await open()
    const panel = page.getByRole('dialog', { name: 'dashboard-mock.json' })
    await expect(panel.getByRole('textbox', { name: 'message' })).toHaveValue(
      'Baseline'
    )
    await panel
      .getByRole('textbox', { name: 'message' })
      .fill('Changed for this run')
    await panel.getByRole('spinbutton', { name: 'iterations' }).fill('5')
    await panel.getByRole('checkbox', { name: 'enabled' }).uncheck()
    await expect(panel.getByRole('combobox', { name: 'outcome' })).toHaveValue(
      'success'
    )
    await expect(panel.getByLabel('run_policy')).toHaveCount(0)
    await panel.getByRole('button', { name: 'Start run' }).click()
    await expect(panel.getByRole('status')).toContainText('running')
    const activeRunId = await panel.locator('code').innerText()
    await panel
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await expect(panel).toBeHidden()
    const stage = page.getByRole('group', {
      name: 'Prepared stage',
      exact: true,
    })
    await expect(stage).toHaveAttribute('data-run-state', 'running')
    await open()
    await expect(panel.getByRole('status')).toContainText(activeRunId)
    await expect(panel.getByRole('status')).toContainText('succeeded', {
      timeout: 30000,
    })
    return { app, page, file, original, profile, panel, open }
  } catch (error) {
    await app.close()
    throw error
  }
}
