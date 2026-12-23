import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('moves placed dashboard links and widgets and saves their new order', async ({}, info) => {
  const file = info.outputPath('dashboard-items.json')
  await mkdir(dirname(file), { recursive: true })
  const workflow = JSON.parse(
    await readFile(resolve('examples/workflows/dashboard-preview.json'), 'utf8')
  )
  const link = { id: 'details', kind: 'dashboard_link', view_id: 'detail' }
  const note = {
    id: 'note',
    kind: 'text',
    label: 'Notes',
    text: 'Keep this text',
  }
  const artifact = {
    id: 'artifact',
    kind: 'open_artifact',
    label: 'Output file',
    source: { node_path: ['circulation', 'solver'], name: 'pressure.csv' },
  }
  const action = { id: 'run', kind: 'run_controls' }
  workflow.extensions = {
    'dealiix.dashboard.v1': {
      version: 1,
      default_view: 'main',
      views: {
        main: {
          name: 'Dashboard',
          panels: [
            {
              id: 'left',
              label: 'Left panel',
              grid: { x: 0, y: 0, w: 6, h: 6 },
              items: [note, link, artifact],
            },
            {
              id: 'right',
              label: 'Right panel',
              grid: { x: 6, y: 0, w: 6, h: 6 },
              items: [action],
            },
          ],
        },
        detail: { name: 'Details', panels: [] },
      },
    },
  }
  await writeFile(file, JSON.stringify(workflow))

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
    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    const dashboard = page.getByRole('dialog', { name: 'dashboard-items.json' })
    const left = dashboard.locator('[data-panel="left"] [data-dashboard-item]')
    const right = dashboard.locator(
      '[data-panel="right"] [data-dashboard-item]'
    )
    const item = (id: string) =>
      dashboard.locator(`[data-dashboard-item="${id}"]`)
    const order = (side: typeof left) =>
      side.evaluateAll((items) =>
        items.map((item) => item.getAttribute('data-dashboard-item'))
      )

    await item('details')
      .getByRole('button', { name: 'Move Details', exact: true })
      .dragTo(item('note'), { targetPosition: { x: 8, y: 2 } })
    await expect
      .poll(() => order(left))
      .toEqual(['details', 'note', 'artifact'])

    await item('artifact')
      .getByRole('button', { name: 'Move Output file', exact: true })
      .dragTo(item('run'), { targetPosition: { x: 8, y: 2 } })
    await expect.poll(() => order(left)).toEqual(['details', 'note'])
    await expect.poll(() => order(right)).toEqual(['artifact', 'run'])

    await item('artifact')
      .getByRole('button', { name: 'Edit Output file', exact: true })
      .click()
    await page
      .getByLabel('Position', { exact: true })
      .selectOption({ label: '2' })
    await page
      .getByRole('button', { name: 'Save changes', exact: true })
      .click()
    await expect.poll(() => order(right)).toEqual(['run', 'artifact'])

    await dashboard
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await expect(dashboard).toBeHidden()
    await expect
      .poll(async () => {
        const result = JSON.parse(await readFile(file, 'utf8'))
        return result.extensions['dealiix.dashboard.v1'].views.main.panels.map(
          ({ items }: { items: unknown[] }) => items
        )
      })
      .toEqual([
        [link, note],
        [action, artifact],
      ])

    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    await expect.poll(() => order(left)).toEqual(['details', 'note'])
    await expect.poll(() => order(right)).toEqual(['run', 'artifact'])
    await expect(
      item('details').getByRole('button', { name: 'Move Details', exact: true })
    ).toHaveCount(0)
  } finally {
    await app.close()
  }
})
