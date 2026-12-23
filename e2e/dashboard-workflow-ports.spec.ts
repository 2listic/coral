import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { connectHandles, simulateDragToCanvas } from './helpers'

test('authors dashboard ports at their visible level and reads a completed output', async ({}, info) => {
  const profile = info.outputPath('profile.json')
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
      backend: { id: 'mock' },
      configuration: {
        Greeting: leaf('hello'),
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
    await page.getByRole('button', { name: 'Add empty group' }).click()
    await page.getByLabel('Network node name').fill('Gruppo')
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    const group = page.getByRole('group', { name: 'Gruppo', exact: true })
    await group.getByTitle('Open subnetwork').click()
    const dashboardView = page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
    await expect(dashboardView).toBeDisabled()
    await expect(dashboardView).toHaveAttribute(
      'title',
      'Dashboard: dashboards belong to the whole workflow, go back to Unsaved Project'
    )
    const add = async (type: string, x: number, y = 0.4) => {
      await page.getByTestId('sidebar').hover()
      const tile = page
        .getByTestId('sidebar-node')
        .filter({ hasText: new RegExp('^' + type + '$') })
      await simulateDragToCanvas(page, tile, { x, y })
    }
    const renameInt = async (name: string) => {
      await page
        .getByRole('group', { name: /^int$/i })
        .getByTitle('Edit name', { exact: true })
        .click()
      const field = page
        .locator('.modal-backdrop.visible')
        .getByPlaceholder('Enter node name', { exact: true })
      await field.fill(name)
      await field.press('Enter')
      await expect(field).not.toBeVisible()
      return page.getByRole('group', { name, exact: true })
    }
    await add('int', 0.28)
    const source = await renameInt('Nested value')
    await add('int', 0.65)
    const sink = await renameInt('Nested readout')
    await add('double', 0.28, 0.65)
    await add('std::string', 0.65, 0.65)
    await connectHandles(
      page,
      source.locator('[data-handleid="self"]'),
      sink.locator('[data-handleid="value"]')
    )
    await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await add('int', 0.65)
    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    const palette = page.getByRole('complementary', {
      name: 'Dashboard palette',
    })
    await page
      .getByRole('dialog', { name: 'Unsaved Project' })
      .getByRole('button', {
        name: 'Switch between fixed and collapsible menu',
      })
      .click()
    const scopes = (name: string) =>
      palette.locator('.port-section').filter({
        has: page.getByRole('heading', { name, exact: true }),
      })
    const mainInputs = scopes('Main workflow').first()
    const groupInputs = scopes('Gruppo').first()
    const groupOutputs = scopes('Gruppo').last()
    await expect(mainInputs.getByRole('button')).toHaveCount(1)
    await expect(groupInputs.getByRole('button')).toHaveCount(3)
    await expect(
      groupInputs.getByRole('button', { name: /Nested readout/ })
    ).toHaveCount(0)
    await expect(groupOutputs.getByRole('button')).toHaveCount(3)

    await groupOutputs
      .getByRole('button', { name: 'Nested readout · self', exact: true })
      .click()
    await page.getByRole('button', { name: 'Add item', exact: true }).click()
    await groupInputs
      .getByRole('button', { name: 'Nested value · value', exact: true })
      .click()
    await page.getByRole('button', { name: 'Add item', exact: true }).click()
    await page
      .getByRole('dialog', { name: 'Unsaved Project' })
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    const result = page
      .locator('output[aria-label]')
      .filter({ hasText: 'Available after the run' })
    await expect(result).toHaveCount(1)
    const input = page
      .getByRole('group', { name: 'Gruppo / Nested value', exact: true })
      .getByRole('spinbutton', { name: 'value', exact: true })
    await input.fill('17')
    await input.blur()
    await page.getByRole('button', { name: 'Start run', exact: true }).click()
    await expect(page.locator('output[aria-label]')).toHaveText('17', {
      timeout: 15_000,
    })
    await expect(
      page.getByRole('status').filter({ hasText: 'nodes finished' })
    ).toContainText('succeeded')

    const dialog = page.getByRole('dialog', { name: 'Unsaved Project' })
    const dashboardEditor = () =>
      dialog.getByRole('button', { name: 'Dashboard editor', exact: true })
    await dashboardEditor().click()
    const rootOutput = palette.getByRole('button', {
      name: /^int · self$/i,
    })
    await rootOutput.click()
    await page.getByRole('button', { name: 'Add item', exact: true }).click()
    await expect(
      dialog.getByRole('button', { name: /^Delete int · self$/i })
    ).toBeVisible()

    await dialog
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    const rootNode = page.getByRole('group', { name: /^int$/i })
    await rootNode.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(rootNode).toHaveCount(0)

    await dashboardView.click()
    await expect(dialog.getByLabel(/^int · self$/i)).toHaveCount(0)
    await expect(
      dialog.getByLabel('Nested readout · self', { exact: true })
    ).toBeVisible()
    await dashboardEditor().click()
    await expect(rootOutput).toHaveCount(0)
    await expect(
      dialog.getByRole('button', { name: /^Delete int · self$/i })
    ).toHaveCount(0)

    await dialog
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await expect(dialog).toBeHidden()
    await page.getByRole('button', { name: 'Layout', exact: true }).click()
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(rootNode).toBeVisible()
    await dashboardView.click()
    await expect(dialog.getByLabel(/^int · self$/i)).toBeVisible()
  } finally {
    await app.close()
  }
})
