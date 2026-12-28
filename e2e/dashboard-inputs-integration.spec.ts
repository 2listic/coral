import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { simulateDragToCanvas } from './helpers'

test('stages a local JSON file and reads a parent-bound primitive through the orchestrator', async ({}, info) => {
  const profile = info.outputPath('profile.json')
  const runs = info.outputPath('runs')
  const leaf = (value: string) => ({
    value,
    default_value: value,
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
  })
  await mkdir(dirname(profile), { recursive: true })
  await writeFile(
    profile,
    JSON.stringify({
      backend: { id: 'orchestrator' },
      configuration: {
        General: { runs_directory: leaf(runs), max_parallel_stages: leaf('2') },
        Hosts: {},
        Executables: {},
        'Default node settings': { Parameters: { Parameters: {} } },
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
        resolve('backends/python/src/orchestrator'),
      ]),
    },
  })
  try {
    const page = await app.firstWindow()
    const pin = page.getByTitle('Switch between fixed and collapsible menu')
    if ((await pin.getAttribute('aria-pressed')) !== 'true') await pin.click()
    await page.getByRole('button', { name: 'Add empty group' }).click()
    await page.getByLabel('Network node name').fill('Group')
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    const group = page.getByRole('group', { name: 'Group', exact: true })
    await group.getByTitle('Open subnetwork').click()
    const zoomOut = async () => {
      const flow = page.locator('.svelte-flow')
      const bounds = (await flow.boundingBox())!
      await page.mouse.move(
        bounds.x + bounds.width * 0.85,
        bounds.y + bounds.height * 0.3
      )
      await page.mouse.wheel(0, 750)
      await expect
        .poll(() =>
          flow
            .locator('.svelte-flow__viewport')
            .evaluate(
              (viewport) =>
                new DOMMatrixReadOnly(getComputedStyle(viewport).transform).a
            )
        )
        .toBeLessThan(0.85)
    }
    await zoomOut()
    const add = async (type: string, x: number, y = 0.4) => {
      const tile = page
        .getByTestId('sidebar-node')
        .filter({ hasText: new RegExp('^' + type + '$') })
      await simulateDragToCanvas(page, tile, { x, y })
    }
    await add('int', 0.32)
    await add('double', 0.56)
    await add('string', 0.8)
    const int = page
      .locator('.svelte-flow__node')
      .filter({ has: page.locator('.node-name', { hasText: /^int$/i }) })
    await int.locator('[data-handleid="value"]').dblclick()
    await expect(int.locator('[data-handleid="value"]')).toHaveClass(
      /group-port-exposed/
    )
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await zoomOut()
    await add('int', 0.65)
    await add('LocalFile', 0.12, 0.65)
    await add('Read JSON field', 0.78, 0.65)
    const reader = page.getByRole('group', {
      name: 'Read JSON field',
      exact: true,
    })
    await reader
      .getByRole('combobox', { name: 'Choose variant' })
      .selectOption({ label: 'int' })
    const file = page.getByRole('group', { name: 'LocalFile', exact: true })
    const output = file.locator('[data-handleid="Read by"]')
    const destination = reader.locator('[data-handleid="Input file"]')
    await output.dragTo(destination)
    await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)

    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    const palette = page.getByRole('complementary', {
      name: 'Dashboard palette',
    })
    const scopes = (name: string) =>
      palette.locator('.port-section').filter({
        has: page.getByRole('heading', { name, exact: true }),
      })
    const mainInputs = scopes('Main workflow').first()
    const groupInputs = scopes('Group').first()
    const groupOutputs = scopes('Group').last()
    await expect(mainInputs.getByRole('button')).toHaveCount(3)
    await expect(groupInputs.getByRole('button')).toHaveCount(2)
    await expect(groupInputs.getByRole('button', { name: /int/i })).toHaveCount(
      0
    )
    await expect(groupOutputs.getByRole('button')).toHaveCount(3)

    await groupOutputs.getByRole('button', { name: /^int · result$/i }).click()
    await page.getByRole('button', { name: 'Add item', exact: true }).click()
    await mainInputs
      .getByRole('button', { name: 'LocalFile', exact: true })
      .click()
    await page.getByRole('button', { name: 'Add item', exact: true }).click()
    await page
      .getByRole('dialog', { name: 'Unsaved Project' })
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    const result = page.getByRole('status', {
      name: 'int · result',
      exact: true,
    })
    await expect(result).toHaveText('Available after the run')
    const input = page
      .getByRole('spinbutton', { name: 'value', exact: true })
      .first()
    await input.fill('17')
    await input.blur()
    await expect(
      page.getByRole('button', { name: 'Select a file before running' })
    ).toBeVisible()
    const selected = info.outputPath('settings.json')
    await writeFile(selected, '{"result":5}')
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [file],
      })
    }, selected)
    await page.getByRole('button', { name: 'Start run', exact: true }).click()
    await expect(result).toHaveText('17', { timeout: 15_000 })
    await expect(
      page.getByRole('status', { name: 'Result', exact: true })
    ).toHaveText('5')
    await expect(
      page.getByRole('status').filter({ hasText: 'nodes finished' })
    ).toContainText('succeeded')
    await expect(
      page.getByRole('button', { name: 'Open file', exact: true })
    ).toBeEnabled()
  } finally {
    await app.close()
  }
})
