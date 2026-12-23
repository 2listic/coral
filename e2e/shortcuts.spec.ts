import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './fixtures'

test('remaps shortcuts on the current subnetwork, protects native editors and resets preferences', async ({
  page,
  electronApp,
}) => {
  const settings = page.locator('#frontend-settings-modal')
  const open = async () => {
    await page.getByTitle('Settings', { exact: true }).click()
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Frontend Settings', exact: true })
      .click()
    await settings.locator('summary').filter({ hasText: 'Shortcuts' }).click()
  }
  const action = (name: string) =>
    settings.getByRole('combobox', { name: name + ' shortcut', exact: true })
  const save = settings.getByRole('button', { name: 'Save', exact: true })
  const reset = settings.getByRole('button', { name: 'Reset shortcuts' })
  const stage = (name: string, x: number) => ({
    kind: 'registered',
    type: 'example::Stage',
    name,
    position: { x, y: 0 },
  })
  const workflow = {
    version: 1,
    registry: 'example',
    registries: { example: { 'example::Stage': { inputs: {}, outputs: {} } } },
    workflow: {
      nodes: {
        0: {
          kind: 'group',
          name: 'Child',
          position: { x: 0, y: 0 },
          inputs: {},
          outputs: {},
          workflow: {
            nodes: { 0: stage('First', 0), 1: stage('Second', 400) },
            edges: {},
          },
        },
      },
      edges: {},
    },
  }
  await page.getByTestId('import-graph-input').setInputFiles({
    name: 'nested.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workflow)),
  })
  await page.getByTitle('Open subnetwork').click()
  const nodes = page.locator('.svelte-flow__node')
  await expect(nodes).toHaveCount(2)
  await open()
  await expect(settings.getByText(/Canvas .*Child/)).toBeVisible()
  await expect(action('Undo').locator('option:checked')).toHaveText(
    process.platform === 'darwin' ? 'Command+Z' : 'Ctrl+Z'
  )
  await action('Undo').selectOption('Mod+F')
  await expect(settings.getByRole('alert')).toContainText('Find canvas nodes')
  await action('Undo').selectOption('Mod+Shift+Z')
  await expect(settings.getByRole('alert')).toContainText('conflicts with Undo')
  await expect(save).toBeDisabled()
  await reset.click()
  await action('Multi-select').selectOption('Shift')
  await expect(save).toBeDisabled()
  await action('Multi-select').selectOption('Alt')
  await action('Delete').selectOption('Delete')
  await action('Undo').selectOption('Mod+J')
  await action('Redo').selectOption('Mod+K')
  await save.click()
  await expect(settings).toBeHidden()

  const directory = await electronApp.evaluate(({ app }) =>
    app.getPath('userData')
  )
  const stored = JSON.parse(
    await readFile(join(directory, 'frontend.config.json'), 'utf8')
  ).Shortcuts
  expect(stored).toMatchObject({
    Undo: { value: 'Mod+J' },
    Redo: { value: 'Mod+K' },
    Delete: { value: 'Delete' },
    'Multi-select': { value: 'Alt' },
  })
  await nodes.first().locator('.node-name').click()
  await nodes
    .last()
    .locator('.node-name')
    .click({ modifiers: ['Alt'] })
  await expect(page.locator('.svelte-flow__node.selected')).toHaveCount(2)
  await page.keyboard.press('Backspace')
  await expect(nodes).toHaveCount(2)
  await page.keyboard.press('Delete')
  await expect(nodes).toHaveCount(0)

  await page.getByTitle('Rename subnetwork').click()
  const input = page.locator('.breadcrumb-input')
  await input.press('End')
  await input.press('x')
  await expect(input).toHaveValue('Childx')
  await input.press('ControlOrMeta+z')
  await expect(input).toHaveValue('Child')
  await input.press('ControlOrMeta+j')
  await expect(nodes).toHaveCount(0)
  await input.press('Escape')

  await page.keyboard.press('ControlOrMeta+z')
  await expect(nodes).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+j')
  await expect(nodes).toHaveCount(2)
  await page.keyboard.press('ControlOrMeta+k')
  await expect(nodes).toHaveCount(0)
  await open()
  await expect(action('Undo')).toHaveValue('Mod+J')
  await reset.click()
  await save.click()
  await expect(settings).toBeHidden()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(nodes).toHaveCount(2)
  // The grouping controls occupy the navigation area while multiple nodes are selected.
  await page.locator('.svelte-flow__pane').click({ position: { x: 12, y: 12 } })
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(nodes).toHaveCount(1)
})
