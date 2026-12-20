import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('copies the dashboard of a linked workflow into the parent', async ({}, info) => {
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
        return item && views[item.view_id]?.panels[0].items[0].text
      })
      .toBe('Child notes')
    const saved = JSON.parse(await readFile(parent, 'utf8'))
    expect(Object.values(saved.workflow.nodes)).toMatchObject([
      { kind: 'group', link: { path: 'Circulation.json' } },
    ])
    expect(await readFile(child, 'utf8')).toBe(childContents)
  } finally {
    await app.close()
  }
})
