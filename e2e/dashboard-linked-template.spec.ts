import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('opens the linked dashboard from the parent and saves its changes to the child', async ({}, info) => {
  const child = info.outputPath('Circulation.json')
  const parent = info.outputPath('overview.json')
  const template = JSON.parse(
    await readFile(resolve('examples/workflows/dashboard-preview.json'), 'utf8')
  )
  template.extensions = {
    'dealiix.dashboard.v1': {
      version: 1,
      default_view: 'summary',
      views: {
        summary: {
          name: 'Summary',
          panels: [
            {
              id: 'notes',
              items: [{ id: 'description', kind: 'text', text: 'Child notes' }],
            },
          ],
        },
      },
    },
  }
  const childContents = JSON.stringify(template)
  await mkdir(dirname(child), { recursive: true })
  await writeFile(child, childContents)
  await writeFile(
    parent,
    JSON.stringify({
      version: 1,
      registry: template.registry,
      registries: template.registries,
      workflow: { nodes: {}, edges: {} },
      extensions: {
        'dealiix.dashboard.v1': {
          version: 1,
          default_view: 'main',
          views: { main: { name: 'Overview', panels: [] } },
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
      DEALIIX_CONFIGURATION: '',
      DEALIIX_BACKEND_COMMAND: JSON.stringify([
        process.execPath,
        resolve('test_files/dashboard-preview/backend.cjs'),
        info.outputPath('runs'),
      ]),
    },
  })
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('sidebar-node').first()).toBeVisible()
    async function importFile(file: string, label: string) {
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [filePath],
        })
      }, file)
      await page.getByTitle('Import / Export', { exact: true }).click()
      await page.getByRole('button', { name: label, exact: true }).click()
    }
    await importFile(parent, 'Import Graph')
    await expect(page.getByText('New graph was loaded').last()).toBeVisible()
    await importFile(child, 'Link from file')
    await expect(
      page.getByRole('group', { name: 'Circulation', exact: true })
    ).toHaveAttribute('title', 'Linked workflow: Circulation.json')
    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    const editor = page.getByRole('dialog', { name: 'overview.json' })
    const tile = editor
      .getByRole('complementary', { name: 'Dashboard palette' })
      .getByRole('button', { name: 'Circulation / Summary', exact: true })
    await editor
      .getByRole('button', {
        name: 'Switch between fixed and collapsible menu',
      })
      .click()
    await tile.dragTo(editor.getByRole('region', { name: 'Dashboard grid' }), {
      targetPosition: { x: 24, y: 24 },
    })
    await editor
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await expect
      .poll(async () => {
        const saved = JSON.parse(await readFile(parent, 'utf8'))
        const views = saved.extensions['dealiix.dashboard.v1'].views
        const item = views.main.panels[0]?.items[0]
        return item && views[item.view_id]?.linked_source?.view_id
      })
      .toBe('summary')
    const savedText = await readFile(parent, 'utf8')
    const saved = JSON.parse(savedText)
    expect(Object.values(saved.workflow.nodes)).toMatchObject([
      { kind: 'group', link: { path: 'Circulation.json' } },
    ])
    expect(await readFile(child, 'utf8')).toBe(childContents)
    expect(savedText).not.toContain('Child notes')

    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    await editor.getByRole('button', { name: 'Summary', exact: true }).click()
    await expect(editor.getByText('Child notes', { exact: true })).toBeVisible()
    await editor
      .getByRole('button', { name: 'Rename dashboard', exact: true })
      .click()
    await editor
      .getByRole('textbox', { name: 'Dashboard name' })
      .fill('Updated in the original')
    await editor.getByRole('button', { name: 'Save name', exact: true }).click()
    await editor.getByRole('button', { name: 'Overview', exact: true }).click()
    await expect
      .poll(async () => {
        const saved = JSON.parse(await readFile(child, 'utf8'))
        return saved.extensions['dealiix.dashboard.v1'].views.summary.name
      })
      .toBe('Updated in the original')
    const updated = JSON.parse(await readFile(child, 'utf8'))
    expect(updated.extensions['dealiix.dashboard.v1'].views.summary.name).toBe(
      'Updated in the original'
    )
    expect(updated.workflow).toEqual(template.workflow)
    expect(await readFile(parent, 'utf8')).toBe(savedText)

    await editor
      .getByRole('button', { name: 'Updated in the original', exact: true })
      .click()
    await editor
      .getByRole('button', { name: 'Rename dashboard', exact: true })
      .click()
    await editor
      .getByRole('textbox', { name: 'Dashboard name' })
      .fill('My unsaved draft')
    await editor.getByRole('button', { name: 'Save name', exact: true }).click()
    updated.extensions['dealiix.dashboard.v1'].views.summary.name =
      'Edited externally'
    await writeFile(child, JSON.stringify(updated))
    await editor
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await expect(
      editor.getByRole('button', { name: 'Reopen file', exact: true })
    ).toBeVisible()
    await expect(
      editor.getByRole('button', { name: 'Save a copy', exact: true })
    ).toBeVisible()
    await expect(
      editor.getByRole('button', { name: 'Overwrite', exact: true })
    ).toBeVisible()
    await editor
      .getByRole('button', { name: 'Keep draft', exact: true })
      .click()
    await expect(editor).toBeHidden()
    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    await expect(editor.locator('[aria-current="location"]')).toHaveText(
      'My unsaved draft'
    )
    await expect(
      editor.getByText(
        'Dashboard “Updated in the original” changed on disk. Your edits are still open.'
      )
    ).toBeVisible()
    expect(await readFile(child, 'utf8')).toBe(JSON.stringify(updated))

    const copy = info.outputPath('Circulation-copy.json')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, copy)
    await editor
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await editor
      .getByRole('button', { name: 'Save a copy', exact: true })
      .click()
    await expect(editor).toBeHidden()
    const copied = JSON.parse(await readFile(copy, 'utf8'))
    expect(copied.extensions['dealiix.dashboard.v1'].views.summary.name).toBe(
      'My unsaved draft'
    )
    expect(await readFile(child, 'utf8')).toBe(JSON.stringify(updated))

    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    await editor
      .getByRole('button', { name: 'Edited externally', exact: true })
      .click()
    await editor
      .getByRole('button', { name: 'Rename dashboard', exact: true })
      .click()
    await editor
      .getByRole('textbox', { name: 'Dashboard name' })
      .fill('Keep this edit')
    await editor.getByRole('button', { name: 'Save name', exact: true }).click()
    updated.extensions['dealiix.dashboard.v1'].views.summary.name =
      'Edited externally again'
    await writeFile(child, JSON.stringify(updated))
    await editor
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await editor.getByRole('button', { name: 'Overwrite', exact: true }).click()
    await expect(editor).toBeHidden()
    const overwritten = JSON.parse(await readFile(child, 'utf8'))
    expect(
      overwritten.extensions['dealiix.dashboard.v1'].views.summary.name
    ).toBe('Keep this edit')
    expect(overwritten.workflow).toEqual(template.workflow)

    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    await editor
      .getByRole('button', { name: 'Keep this edit', exact: true })
      .click()
    await editor
      .getByRole('button', { name: 'Rename dashboard', exact: true })
      .click()
    await editor
      .getByRole('textbox', { name: 'Dashboard name' })
      .fill('Draft to discard')
    await editor.getByRole('button', { name: 'Save name', exact: true }).click()
    overwritten.extensions['dealiix.dashboard.v1'].views.summary.name =
      'Latest version on disk'
    const latestText = JSON.stringify(overwritten)
    await writeFile(child, latestText)
    await editor
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await editor
      .getByRole('button', { name: 'Reopen file', exact: true })
      .click()
    await expect(editor).toBeHidden()
    expect(await readFile(child, 'utf8')).toBe(latestText)
    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    await editor
      .getByRole('button', {
        name: 'Latest version on disk',
        exact: true,
      })
      .click()
    await expect(editor.locator('[aria-current="location"]')).toHaveText(
      'Latest version on disk'
    )
  } finally {
    await app.close()
  }
})
