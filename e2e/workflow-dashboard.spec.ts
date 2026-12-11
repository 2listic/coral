import { _electron as electron, expect, test } from '@playwright/test'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('runs a draft from exposed inputs and keeps the prepared workflow defaults', async ({}, info) => {
  const profile = info.outputPath('profile.json')
  const file = info.outputPath('dashboard-mock.json')
  await mkdir(dirname(profile), { recursive: true })
  await copyFile(resolve('examples/workflows/dashboard-mock.json'), file)
  const original = await readFile(file, 'utf8')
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
      DEALIIX_CONFIGURATION: profile,
      DEALIIX_BACKEND_COMMAND: JSON.stringify([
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
    await page.getByTitle('Import / Export', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    await expect(
      page.getByRole('button', { name: 'Configure Prepared stage' })
    ).toBeVisible()
    const open = async () => {
      await page.getByTitle('Run', { exact: true }).click()
      await page.getByRole('button', { name: 'Workflow dashboard' }).click()
    }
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
    await expect(panel.getByRole('status')).toContainText('succeeded', {
      timeout: 30000,
    })
    await info.attach('Workflow dashboard after a mock run', {
      body: await panel.screenshot(),
      contentType: 'image/png',
    })
    const runId = await panel.locator('code').innerText()
    const record = JSON.parse(
      await readFile(profile + '.runs/' + runId + '.json', 'utf8')
    )
    expect(record.document.workflow.nodes['0'].configuration).toMatchObject({
      message: 'Changed for this run',
      iterations: '5',
      enabled: 'false',
      outcome: 'success',
    })
    await panel.getByRole('button', { name: 'Back to editor' }).click()
    await open()
    await expect(panel.getByRole('textbox', { name: 'message' })).toHaveValue(
      'Baseline'
    )
    await expect(panel.getByRole('status')).toContainText(runId)
    expect(await readFile(file, 'utf8')).toBe(original)
  } finally {
    await app.close()
  }
})
