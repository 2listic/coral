import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('opens VTK datasets from configured File nodes and string literals', async ({}, info) => {
  const graph = info.outputPath('graph.json')
  const profile = info.outputPath('backend.json')
  const preset = info.outputPath('preset.json')
  const visualizer = 'http://127.0.0.1:8008'
  const casePath = 'inputs/ADAN 56.VTK'
  const leaf = (value: string) => ({
    value,
    default_value: value,
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
  })
  await mkdir(dirname(graph), { recursive: true })
  await Promise.all([
    writeFile(
      preset,
      JSON.stringify({ settings: { urlVisualizer: visualizer } })
    ),
    writeFile(
      profile,
      JSON.stringify({
        backend: { id: 'mock' },
        configuration: { Greeting: leaf('hello') },
      })
    ),
    writeFile(
      graph,
      JSON.stringify({
        backend: { id: 'mock' },
        workflow: {
          nodes: {
            0: {
              type: 'mock::LocalFile',
              name: 'Mesh file',
              configuration: { path: leaf(casePath) },
              position: { x: 100, y: 100 },
            },
            1: {
              type: 'std::string',
              name: 'Mesh literal',
              value: casePath,
              position: { x: 100, y: 420 },
            },
            2: {
              type: 'mock::LocalFile',
              name: 'Table file',
              configuration: { path: leaf('out.csv') },
              position: { x: 500, y: 100 },
            },
          },
          edges: {},
        },
      })
    ),
  ])
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      DEALIIX_CONFIGURATION: profile,
      DEALIIX_SETTINGS_PRESET: preset,
      DEALIIX_BACKEND_COMMAND: JSON.stringify([
        process.execPath,
        resolve('test_files/protocol-mock/backend.cjs'),
      ]),
    },
  })
  try {
    const page = await app.firstWindow()
    await app.evaluate(
      ({ dialog, ipcMain }, { graph, visualizer, casePath }) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [graph],
        })
        ipcMain.removeHandler('open-external-url')
        ipcMain.handle('open-external-url', (_event, link: string) => {
          const url = new URL(link)
          const success =
            url.origin === visualizer &&
            url.pathname === '/api/open' &&
            url.searchParams.get('file') === casePath
          return { success, error: success ? undefined : link }
        })
      },
      { graph, visualizer, casePath }
    )
    const sidebar = page.getByTestId('sidebar')
    await sidebar.hover()
    await expect(
      sidebar.getByText('Model controls', { exact: true })
    ).toBeVisible()
    await page.getByTestId('flow-canvas').hover()
    await page.getByTitle('Import / Export', { exact: true }).click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    const action = (name: string) =>
      page
        .getByRole('group', { name, exact: true })
        .getByRole('button', { name: 'Open VTK file in visualizer' })
    const opened = page.getByText('New window opened', { exact: true })
    await action('Mesh file').click()
    await expect(opened).toHaveCount(1)
    await action('Mesh literal').click()
    await expect(opened).toHaveCount(2)
    await expect(action('Table file')).toHaveCount(0)
  } finally {
    await app.close()
  }
})
