import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('fits the run buttons in a narrow dashboard panel', async ({}, info) => {
  const file = info.outputPath('dashboard-run-controls.json')
  await mkdir(dirname(file), { recursive: true })
  const workflow = JSON.parse(
    await readFile(resolve('examples/workflows/dashboard-preview.json'), 'utf8')
  )
  workflow.extensions = {
    'dealiix.dashboard.v1': {
      version: 1,
      default_view: 'main',
      views: {
        main: {
          name: 'Dashboard',
          panels: [
            {
              id: 'run',
              label: 'Run',
              grid: { x: 0, y: 0, w: 2, h: 6 },
              items: [{ id: 'controls', kind: 'run_controls' }],
            },
          ],
        },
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
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    const dashboard = page.getByRole('dialog', {
      name: 'dashboard-run-controls.json',
    })
    const content = dashboard.locator(
      '[data-panel="run"] .grid-stack-item-content'
    )
    const button = content.locator('.run-controls button')
    await expect(button).toHaveText('Start run')

    for (const [gridWidth, label] of [
      [744, 'Resume'],
      [960, 'Submitting…'],
    ] as const) {
      // The widest labels only show in passing, so they are written on the button.
      await button.evaluate((element, text) => {
        element.textContent = text
      }, label)
      await dashboard.locator('.grid-stack').evaluate((element, width) => {
        ;(element as HTMLElement).style.width = `${width}px`
      }, gridWidth)
      const widths = () =>
        content.evaluate((element) => ({
          panel: Math.round(element.getBoundingClientRect().width),
          overflow: element.scrollWidth - element.clientWidth,
        }))
      await expect
        .poll(async () => (await widths()).panel)
        .toBeLessThanOrEqual(gridWidth / 6)
      await expect.poll(async () => (await widths()).overflow).toBe(0)
    }
  } finally {
    await app.close()
  }
})
