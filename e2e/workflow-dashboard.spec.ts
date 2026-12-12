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
    const open = async (mode: 'Open' | 'Configure' = 'Open') => {
      await page.getByTitle('Dashboard', { exact: true }).click()
      await page
        .getByRole('menu')
        .getByRole('button', { name: mode, exact: true })
        .click()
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
    const backToDashboardEditor = () =>
      panel
        .getByRole('navigation', { name: 'Dashboard breadcrumb' })
        .getByRole('button', { name: 'Back to dashboard editor', exact: true })
        .click()
    await backToDashboardEditor()
    await panel
      .getByRole('complementary', { name: 'Dashboard actions' })
      .getByRole('button', { name: 'Back to editor', exact: true })
      .click()
    await open()
    await expect(panel.getByRole('textbox', { name: 'message' })).toHaveValue(
      'Baseline'
    )
    await expect(panel.getByRole('status')).toContainText(runId)
    expect(await readFile(file, 'utf8')).toBe(original)
    await backToDashboardEditor()
    await panel
      .getByRole('complementary', { name: 'Dashboard actions' })
      .getByRole('button', { name: 'Back to editor', exact: true })
      .click()
    await open('Configure')
    const inputs = panel.locator('[data-panel="inputs"]')
    const stages = panel.locator('[data-panel="stages"]')
    await expect(inputs).toHaveAttribute('gs-h', '8')
    const corner = await inputs.locator('.ui-resizable-se').boundingBox()
    expect(corner).not.toBeNull()
    await page.mouse.move(
      corner!.x + corner!.width / 2,
      corner!.y + corner!.height / 2
    )
    await page.mouse.down()
    await page.mouse.move(
      corner!.x + corner!.width / 2,
      corner!.y + corner!.height / 2 + 55,
      { steps: 10 }
    )
    await page.mouse.up()
    await expect(inputs).toHaveAttribute('gs-h', '9')
    const stageHeading = await stages
      .getByRole('heading', { name: 'Run stages' })
      .boundingBox()
    expect(stageHeading).not.toBeNull()
    await page.mouse.move(stageHeading!.x + 25, stageHeading!.y + 10)
    await page.mouse.down()
    await page.mouse.move(stageHeading!.x + 25, stageHeading!.y + 65, {
      steps: 10,
    })
    await page.mouse.up()
    await expect(stages).toHaveAttribute('gs-y', '5')
    await panel
      .getByRole('button', { name: 'Open dashboard', exact: true })
      .click()
    await expect(inputs).toHaveAttribute('gs-h', '9')
    await expect(stages).toHaveAttribute('gs-y', '5')
    await backToDashboardEditor()
    await expect(inputs).toHaveAttribute('gs-h', '9')
    await expect(stages).toHaveAttribute('gs-y', '5')
    await panel.screenshot({
      path: info.outputPath('gridstack-dashboard.png'),
      scale: 'css',
    })
    await panel.getByRole('button', { name: 'Save dashboard' }).click()
    await expect
      .poll(() => readFile(file, 'utf8'))
      .toContain('dealiix.dashboard.v1')
    await expect(
      panel.getByRole('complementary', { name: 'Dashboard actions' })
    ).toBeVisible()
    await panel
      .getByRole('button', { name: 'Back to editor', exact: true })
      .click()
    const saved = JSON.parse(await readFile(file, 'utf8')).extensions[
      'dealiix.dashboard.v1'
    ]
    expect(
      saved.views[saved.default_view].panels.map(
        ({ id, grid }: { id: string; grid: object }) => ({ id, ...grid })
      )
    ).toEqual([
      { id: 'inputs', x: 0, y: 0, w: 7, h: 9 },
      { id: 'status', x: 7, y: 0, w: 5, h: 4 },
      { id: 'stages', x: 7, y: 5, w: 5, h: 4 },
    ])
    await page.getByTitle('Import / Export', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    await open()
    await expect(inputs).toHaveAttribute('gs-h', '9')
    await expect(stages).toHaveAttribute('gs-y', '5')
  } finally {
    await app.close()
  }
})
