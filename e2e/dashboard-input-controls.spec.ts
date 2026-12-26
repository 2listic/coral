import { _electron as electron, expect, test } from '@playwright/test'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('slider and switch take ownership of exposed inputs and edit only the run draft', async ({}, info) => {
  const profile = info.outputPath('profile.json')
  const file = info.outputPath('dashboard-controls.json')
  await mkdir(dirname(profile), { recursive: true })
  await copyFile(resolve('examples/workflows/dashboard-mock.json'), file)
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
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path],
      })
    }, file)
    await page.getByTitle('Import / Export', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    await expect(
      page.getByRole('button', { name: 'Configure Prepared stage' })
    ).toBeVisible()

    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    const dashboard = page.getByRole('dialog', {
      name: 'dashboard-controls.json',
    })
    const palette = dashboard.getByRole('complementary', {
      name: 'Dashboard palette',
    })
    const settings = page.locator('#dashboard-item-settings')
    const destination = settings.getByLabel('Destination')
    const add = settings.getByRole('button', { name: 'Add item', exact: true })

    await palette.getByRole('button', { name: 'Slider', exact: true }).click()
    await expect(
      destination.getByRole('option', { name: 'Prepared stage / enabled' })
    ).toHaveCount(0)
    await destination.selectOption({ label: 'Prepared stage / iterations' })
    await settings.getByLabel('Start', { exact: true }).fill('9')
    await settings.getByLabel('End', { exact: true }).fill('8')
    await expect(add).toBeDisabled()
    await settings.getByLabel('Start', { exact: true }).fill('1')
    await add.click()

    await palette.getByRole('button', { name: 'Switch', exact: true }).click()
    await expect(
      destination.getByRole('option', { name: 'Prepared stage / iterations' })
    ).toHaveCount(0)
    await destination.selectOption({ label: 'Prepared stage / enabled' })
    await add.click()

    await palette.getByRole('button', { name: 'Slider', exact: true }).click()
    await expect(
      destination.getByRole('option', { name: 'Prepared stage / iterations' })
    ).toHaveCount(0)
    await expect(add).toBeDisabled()
    await settings.getByRole('button', { name: 'Cancel', exact: true }).click()

    await dashboard
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await expect(dashboard).toBeHidden()
    await expect
      .poll(async () => JSON.parse(await readFile(file, 'utf8')).extensions)
      .toBeDefined()
    const saved = JSON.parse(await readFile(file, 'utf8'))
    const items =
      saved.extensions['dealiix.dashboard.v1'].views.dashboard.panels[0].items
    const input = (name: string) => ({
      node_path: ['prepared_stage'],
      configuration_path: [name],
    })
    expect(items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'slider',
          destination: input('iterations'),
          start: 1,
          end: 8,
        }),
        expect.objectContaining({
          kind: 'toggle',
          destination: input('enabled'),
        }),
      ])
    )

    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    await expect(
      dashboard.getByRole('spinbutton', { name: 'iterations' })
    ).toHaveCount(0)
    await expect(
      dashboard.getByRole('textbox', { name: 'message' })
    ).toHaveValue('Baseline')
    const slider = dashboard.getByRole('slider', { name: 'iterations' })
    const toggle = dashboard.getByRole('checkbox', { name: 'enabled' })
    await expect(slider).toHaveValue('2')
    await expect(toggle).toHaveCount(1)
    await expect(toggle).toBeChecked()
    await slider.press('End')
    await expect(slider).toHaveValue('8')
    await toggle.press('Space')
    await expect(toggle).not.toBeChecked()
    await dashboard
      .getByRole('button', { name: 'Start run', exact: true })
      .click()
    await expect(
      dashboard.locator('[data-panel="status"]').getByRole('status')
    ).toContainText('succeeded', {
      timeout: 30000,
    })
    await dashboard.getByText('Run details', { exact: true }).click()
    await expect(dashboard.locator('code')).toBeVisible()
    const runId = await dashboard.locator('code').innerText()
    const run = JSON.parse(
      await readFile(profile + '.runs/' + runId + '.json', 'utf8')
    )
    expect(run.document.workflow.nodes['0'].configuration).toMatchObject({
      iterations: '8',
      enabled: 'false',
    })
    expect(
      JSON.parse(await readFile(file, 'utf8')).workflow.nodes['0'].configuration
    ).toMatchObject({
      iterations: '2',
      enabled: 'true',
    })
  } finally {
    await app.close()
  }
})
