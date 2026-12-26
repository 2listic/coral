import {
  _electron as electron,
  expect,
  test,
  type TestInfo,
} from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

async function openTemplate(info: TestInfo, embed = false) {
  const file = embed ? 'organs/Circulation.json' : 'Circulation.json'
  const child = info.outputPath(file)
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
              grid: { x: 0, y: 0, w: 6, h: 12 },
              items: [
                { id: 'description', kind: 'text', text: 'Child notes' },
                {
                  id: 'curve',
                  kind: 'local_csv_plot',
                  label: 'Prepared curve',
                  path: 'curve.csv',
                  x_column: 'time',
                  y_columns: ['pressure'],
                },
              ],
            },
          ],
        },
      },
    },
  }
  if (embed) {
    const views = template.extensions['dealiix.dashboard.v1'].views
    views.summary.panels[0].items.push({
      id: 'results',
      kind: 'dashboard_link',
      view_id: 'results',
    })
    views.results = {
      name: 'Results',
      panels: [
        {
          id: 'artifacts',
          items: [
            {
              id: 'pressure',
              kind: 'open_artifact',
              source: {
                node_path: ['circulation', 'solver'],
                name: 'pressure.csv',
              },
            },
          ],
        },
      ],
    }
  }
  const childContents = JSON.stringify(template)
  await mkdir(dirname(child), { recursive: true })
  await writeFile(child, childContents)
  await writeFile(
    resolve(dirname(child), 'curve.csv'),
    'time,pressure\n0,12\n1,26\n'
  )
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
      CORAL_CONFIGURATION: '',
      CORAL_BACKEND_COMMAND: JSON.stringify([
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
      await page
        .getByTitle(
          ['Link from file', 'Embed a copy'].includes(label)
            ? 'Linked workflows'
            : 'File',
          { exact: true }
        )
        .click()
      await page.getByRole('button', { name: label, exact: true }).click()
    }
    await importFile(parent, 'Import Graph')
    await expect(page.getByText('New graph was loaded').last()).toBeVisible()
    await importFile(child, 'Link from file')
    await expect(
      page.getByRole('group', { name: 'Circulation', exact: true })
    ).toHaveAttribute('title', `Linked workflow: ${file}`)
    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    const editor = page.getByRole('dialog', { name: 'overview.json' })
    const tile = editor
      .getByRole('complementary', { name: 'Dashboard palette' })
      .getByRole('button', {
        name: embed
          ? 'Embed a copy of Circulation / Summary'
          : 'Circulation / Summary',
        exact: true,
      })
    await editor
      .getByRole('button', {
        name: 'Switch between fixed and collapsible menu',
      })
      .click()
    await tile.dragTo(editor.getByRole('region', { name: 'Dashboard grid' }), {
      targetPosition: { x: 24, y: 24 },
    })
    return { app, page, editor, parent, child, childContents, template }
  } catch (error) {
    await app.close()
    throw error
  }
}

test('embeds a linked template and edits its pages only in the parent', async ({}, info) => {
  const { app, page, editor, parent, child, childContents } =
    await openTemplate(info, true)
  try {
    const graph = editor.getByRole('button', {
      name: 'Graph editor',
      exact: true,
    })
    const openEditor = page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
    await graph.click()
    await expect(editor).toBeHidden()
    const saved = JSON.parse(await readFile(parent, 'utf8'))
    expect(Object.values(saved.workflow.nodes)).toMatchObject([
      { kind: 'group', link: { path: 'organs/Circulation.json' } },
    ])
    const views = saved.extensions['dealiix.dashboard.v1'].views
    const copy = views[views.main.panels[0].items[0].view_id]
    expect(copy).not.toHaveProperty('linked_source')
    const [notes, curve, link] = copy.panels[0].items
    expect(notes.text).toBe('Child notes')
    expect(curve.path).toBe('organs/curve.csv')
    expect(views[link.view_id].panels[0].items[0].source).toEqual({
      node_path: ['0', 'solver'],
      name: 'pressure.csv',
    })
    expect(await readFile(child, 'utf8')).toBe(childContents)
    await openEditor.click()
    await editor.getByTitle('Open dashboard').first().click()
    await expect(editor.getByText('Child notes', { exact: true })).toBeVisible()
    await editor.getByRole('button', { name: 'Results', exact: true }).click()
    await editor
      .getByRole('button', { name: 'Rename dashboard', exact: true })
      .click()
    await editor
      .getByRole('textbox', { name: 'Dashboard name' })
      .fill('Parent results')
    await editor.getByRole('button', { name: 'Save name', exact: true }).click()
    await graph.click()
    await expect(editor).toBeHidden()
    const updated = JSON.parse(await readFile(parent, 'utf8'))
    expect(
      updated.extensions['dealiix.dashboard.v1'].views[link.view_id].name
    ).toBe('Parent results')
    expect(await readFile(child, 'utf8')).toBe(childContents)
  } finally {
    await app.close()
  }
})

test('opens the linked dashboard from the parent and saves its changes to the child', async ({}, info) => {
  const { app, page, editor, parent, child, childContents, template } =
    await openTemplate(info)
  try {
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
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()

    await expect(
      editor.getByRole('img', { name: 'Prepared curve' })
    ).toBeVisible()
    await editor
      .getByRole('button', { name: 'Preview file', exact: true })
      .click()
    const preview = page.getByRole('dialog', { name: 'Text result preview' })
    await expect(preview.getByTestId('text-artifact-content')).toContainText(
      '1,26'
    )
    await preview.getByRole('button', { name: 'Close', exact: true }).click()
    await editor
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()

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
