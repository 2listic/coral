import {
  _electron as electron,
  expect,
  test,
  type Locator,
} from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

async function expectFullWidthPanelAction(button: Locator) {
  await expect(button).toBeVisible()
  await expect(button).toHaveCSS('text-align', 'center')
  await expect
    .poll(() =>
      button.evaluate((element) =>
        Math.abs(
          element.getBoundingClientRect().width -
            element.closest('.dashboard-item')!.getBoundingClientRect().width
        )
      )
    )
    .toBeLessThan(1)
}

test('returns from a dashboard and saves edits when navigating back', async ({}, info) => {
  const file = info.outputPath('dashboard-preview.json')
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
          name: 'Summary',
          panels: [
            {
              id: 'links',
              items: [
                { id: 'details', kind: 'dashboard_link', view_id: 'details' },
              ],
            },
          ],
        },
        details: { name: 'Details', panels: [] },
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
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path],
      })
    }, file)
    await expect(page.locator('[data-class-name="Demo"]')).toBeAttached()
    await page
      .getByRole('complementary', { name: 'Workflow actions' })
      .getByRole('button', { name: 'File', exact: true })
      .click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    const group = page.getByText('Circulation', { exact: true })
    await expect(group).toBeVisible()

    const actions = page.getByRole('navigation', { name: 'Editor views' })
    const dashboard = page.getByRole('dialog', {
      name: 'dashboard-preview.json',
      exact: true,
    })
    for (const action of ['Dashboard', 'Dashboard editor']) {
      await actions.getByRole('button', { name: action, exact: true }).click()
      if (action === 'Dashboard editor') {
        await dashboard
          .getByRole('navigation', { name: 'Editor views' })
          .getByRole('button', { name: 'Dashboard', exact: true })
          .click()
      }
      const views = dashboard.getByRole('navigation', {
        name: 'Editor views',
      })
      await expect(views.locator('[aria-current="page"]')).toHaveAccessibleName(
        'Dashboard'
      )
      await views
        .getByRole('button', { name: 'Graph editor', exact: true })
        .click()
      await expect(dashboard).toBeHidden()
      await expect(group).toBeVisible()
    }

    await actions
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    const back = dashboard
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
    const tools = dashboard.getByRole('complementary', {
      name: 'Dashboard actions',
    })
    for (const name of ['Run', 'Undo', 'Redo', 'Layout', 'File', 'Settings'])
      await expect(
        tools.getByRole('button', { name, exact: true })
      ).toBeDisabled()
    await expect(
      tools.getByRole('navigation', { name: 'Editor views' })
    ).toBeVisible()
    const undo = () => page.keyboard.press('ControlOrMeta+z')
    const redo = () => page.keyboard.press('ControlOrMeta+Shift+z')
    const currentView = dashboard.locator('[aria-current="location"]')
    const savedViews = async () =>
      JSON.parse(await readFile(file, 'utf8')).extensions[
        'dealiix.dashboard.v1'
      ].views
    const rename = async (name: string) => {
      await dashboard.getByRole('button', { name: 'Rename dashboard' }).click()
      await dashboard
        .getByRole('textbox', { name: 'Dashboard name' })
        .fill(name)
      await dashboard.getByRole('button', { name: 'Save name' }).click()
    }

    await dashboard
      .getByRole('button', { name: 'Details', exact: true })
      .click()
    await rename('Saved details')
    await page.keyboard.press('ControlOrMeta+z')
    await expect(currentView).toHaveText('Details')
    await redo()
    await expect(currentView).toHaveText('Saved details')
    await expect(
      dashboard.getByRole('button', { name: 'Save dashboard' })
    ).toHaveCount(0)
    expect((await savedViews()).details.name).toBe('Details')
    await dashboard
      .getByRole('button', { name: 'Summary', exact: true })
      .click()
    await expect
      .poll(async () => (await savedViews()).details.name)
      .toBe('Saved details')

    await dashboard
      .getByRole('complementary', { name: 'Dashboard palette' })
      .getByRole('button', { name: 'Panel', exact: true })
      .click()
    await back.click()
    await expect(dashboard).toBeHidden()
    await actions
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    await expect(dashboard.getByRole('alert')).toContainText(
      'add an item to every panel'
    )
    expect((await savedViews()).main.panels).toHaveLength(1)
    const panels = dashboard.locator('[data-panel]')
    await undo()
    await expect(panels).toHaveCount(1)
    await page.keyboard.press('ControlOrMeta+Shift+z')
    await expect(panels).toHaveCount(2)
    await undo()

    await dashboard
      .getByRole('complementary', { name: 'Dashboard palette' })
      .getByRole('button', { name: 'Empty dashboard', exact: true })
      .click()
    await dashboard
      .getByRole('button', { name: 'Add item', exact: true })
      .click()
    const emptyLink = panels.getByRole('button', {
      name: 'Empty dashboard',
      exact: true,
    })
    await expect(emptyLink).toBeVisible()
    await undo()
    await expect(emptyLink).toHaveCount(0)
    await expect(dashboard.getByText('Unlinked dashboards')).toHaveCount(0)
    await redo()
    await expect(emptyLink).toBeVisible()
    await undo()

    await rename('Saved summary')
    await redo()
    await expect(currentView).toHaveText('Saved summary')
    await dashboard
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    expect((await savedViews()).main.name).toBe('Summary')
    await dashboard
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await expect(dashboard).toBeHidden()
    expect((await savedViews()).main.name).toBe('Saved summary')

    await page
      .getByRole('complementary', { name: 'Workflow actions' })
      .getByRole('button', { name: 'Settings', exact: true })
      .click()
    await page
      .getByRole('button', { name: 'Frontend Settings', exact: true })
      .click()
    const settings = page.locator('#frontend-settings-modal')
    await settings.locator('summary').filter({ hasText: 'Shortcuts' }).click()
    await settings
      .getByRole('combobox', { name: 'Undo shortcut' })
      .selectOption('Mod+J')
    await settings
      .getByRole('combobox', { name: 'Redo shortcut' })
      .selectOption('Mod+K')
    await settings.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(settings).toBeHidden()

    await actions
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    await undo()
    await expect(currentView).toHaveText('Saved summary')
    await page.keyboard.press('ControlOrMeta+j')
    await expect(currentView).toHaveText('Summary')
    await page.keyboard.press('ControlOrMeta+k')
    await expect(currentView).toHaveText('Saved summary')
    await page.keyboard.press('ControlOrMeta+j')
    await expect(currentView).toHaveText('Summary')
    await page.keyboard.press('Escape')
    await expect(dashboard).toBeHidden()
    expect((await savedViews()).main.name).toBe('Summary')
  } finally {
    await app.close()
  }
})

test('opens artifact previews and controls inline MP4 playback', async ({}, info) => {
  const file = info.outputPath('artifact-previews.network.json')
  const workflow = JSON.parse(
    await readFile(resolve('examples/workflows/dashboard-preview.json'), 'utf8')
  )
  const circulation = workflow.workflow.nodes['0']
  for (const [port, path] of [
    ['report', 'report.txt'],
    ['movie', 'playback.mp4'],
  ]) {
    circulation.outputs[port] = { node: 'solver', port }
    circulation.workflow.nodes['0'].file_outputs.push({ port_id: port, path })
  }
  const artifact = (
    id: string,
    kind: string,
    name: string,
    label?: string
  ) => ({
    id,
    kind,
    label,
    source: { node_path: ['circulation', 'solver'], name },
  })
  workflow.extensions = {
    'dealiix.dashboard.v1': {
      version: 1,
      default_view: 'main',
      views: {
        main: {
          name: 'Artifact previews',
          panels: [
            {
              id: 'media',
              label: 'Media',
              grid: { x: 0, y: 0, w: 6, h: 12 },
              items: [
                { id: 'run', kind: 'run_controls' },
                artifact('video', 'video', 'playback.mp4'),
                artifact('image', 'image', 'preview.png'),
              ],
            },
            {
              id: 'results',
              label: 'Results',
              grid: { x: 6, y: 0, w: 6, h: 12 },
              items: [
                {
                  ...artifact('csv', 'csv_plot', 'pressure.csv'),
                  x_column: 'time',
                  y_columns: ['inlet_pressure'],
                },
                artifact('text', 'open_artifact', 'report.txt', 'Report'),
                artifact(
                  'open-video',
                  'open_artifact',
                  'playback.mp4',
                  'Open playback'
                ),
              ],
            },
          ],
        },
      },
    },
  }
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify(workflow))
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
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path],
      })
    }, file)
    await expect(page.locator('[data-class-name="Demo"]')).toBeAttached()
    await page.getByTitle('File', { exact: true }).click()
    await page
      .getByRole('menu')
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    await expect(page.getByText('Circulation', { exact: true })).toBeVisible()
    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    const dashboard = page.getByRole('dialog', {
      name: 'artifact-previews.network.json',
    })
    await dashboard
      .getByRole('button', { name: 'Start run', exact: true })
      .click()

    const video = dashboard.locator('video')
    await expect(video).toBeVisible()
    const playback = dashboard.getByRole('group', { name: 'Video playback' })
    await page.mouse.move(0, 0)
    await expect(playback).toHaveCSS('opacity', '0')
    await video.hover()
    await expect(playback).toHaveCSS('opacity', '1')
    const play = playback.getByRole('button', { name: 'Play', exact: true })
    const pause = playback.getByRole('button', { name: 'Pause', exact: true })
    const loop = playback.getByRole('button', {
      name: 'Loop play',
      exact: true,
    })
    await expect(loop).toHaveAttribute('aria-pressed', 'true')
    await expect(video).toHaveJSProperty('loop', true)
    await expect(video).toHaveJSProperty('muted', true)
    await expect
      .poll(() => video.evaluate((element) => element.currentTime))
      .toBeGreaterThan(0)
    await pause.click()
    await expect(video).toHaveJSProperty('paused', true)
    await loop.dblclick()
    await expect(video).toHaveJSProperty('loop', false)
    await play.dblclick()
    await expect(video).toHaveJSProperty('loop', true)

    const previewFor = (content: Locator) =>
      dashboard
        .locator('.dashboard-item')
        .filter({ has: content })
        .getByRole('button', { name: 'Preview file', exact: true })
    const closePreview = async (dialog: Locator) => {
      await dialog.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(dialog).toBeHidden()
    }

    await previewFor(page.locator('video')).click()
    const videoDialog = page.getByRole('dialog', {
      name: 'Video result preview',
    })
    await expect(videoDialog.locator('video')).toHaveJSProperty(
      'videoWidth',
      96
    )
    await expect(video).toHaveJSProperty('paused', true)
    await closePreview(videoDialog)
    await dashboard
      .getByRole('button', { name: 'Open playback', exact: true })
      .click()
    await expect(videoDialog.locator('video')).toHaveJSProperty(
      'videoWidth',
      96
    )
    await closePreview(videoDialog)

    await previewFor(page.getByRole('img', { name: 'preview.png' })).click()
    const imageDialog = page.getByRole('dialog', {
      name: 'Image result preview',
    })
    await expect(
      imageDialog.getByRole('img', { name: 'preview.png' })
    ).toHaveJSProperty('naturalWidth', 576)
    await closePreview(imageDialog)

    const textDialog = page.getByRole('dialog', { name: 'Text result preview' })
    await previewFor(page.getByRole('img', { name: 'pressure.csv' })).click()
    await expect(textDialog.getByTestId('text-artifact-content')).toContainText(
      'time,inlet_pressure,outlet_pressure'
    )
    await closePreview(textDialog)
    await dashboard.getByRole('button', { name: 'Report', exact: true }).click()
    await expect(textDialog.getByTestId('text-artifact-content')).toContainText(
      'Output <literal>'
    )
    await closePreview(textDialog)
  } finally {
    await app.close()
  }
})

test('builds dashboards from exposed nodes, navigates subdashboards and follows live results', async ({}, info) => {
  const file = info.outputPath('dashboard-preview.json')
  const runs = info.outputPath('runs')
  await mkdir(dirname(file), { recursive: true })
  const workflow = JSON.parse(
    await readFile(resolve('examples/workflows/dashboard-preview.json'), 'utf8')
  )
  workflow.extensions = {
    'dealiix.dashboard.v1': {
      version: 1,
      default_view: 'main',
      views: {
        main: { name: 'Dashboard', panels: [] },
        legacy: { name: 'Existing dashboard', panels: [] },
      },
    },
  }
  const original = JSON.stringify(workflow)
  await writeFile(file, original)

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
        runs,
      ]),
    },
  })
  try {
    const page = await app.firstWindow()
    await expect(page.locator('[data-class-name="Demo"]')).toBeAttached()
    const importWorkflow = async (path = file) => {
      await app.evaluate(({ dialog }, file) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [file],
        })
      }, path)
      await page
        .getByRole('complementary', { name: 'Workflow actions' })
        .getByRole('button', { name: 'File', exact: true })
        .click()
      await page
        .getByRole('button', { name: 'Import Graph', exact: true })
        .click()
      await expect(page.getByText('Circulation', { exact: true })).toBeVisible()
    }
    const open = (action: 'Open' | 'Configure') =>
      page
        .getByRole('navigation', { name: 'Editor views' })
        .getByRole('button', {
          name: action === 'Open' ? 'Dashboard' : 'Dashboard editor',
          exact: true,
        })
        .click()

    // Pinning changes aria-pressed before the width transition moves the grid.
    // Wait for the final drop coordinates before starting a native drag.
    const expandedWidth = await page.evaluate(() => window.innerWidth / 4)
    const expectExpandedPalette = (palette: Locator) =>
      expect
        .poll(async () => (await palette.boundingBox())?.width ?? 0)
        .toBeCloseTo(expandedWidth, 0)

    for (const ports of [[], ['preview'], ['pressure'], ['mesh']]) {
      const fixture = JSON.parse(original)
      const group = fixture.workflow.nodes['0']
      group.outputs.mesh = { node: 'solver', port: 'mesh' }
      group.workflow.nodes['0'].file_outputs.push({
        path: 'mesh.pvd',
        port_id: 'mesh',
      })
      group.outputs = Object.fromEntries(
        ports.map((port) => [port, group.outputs[port]])
      )
      const name = `exposure-${ports[0] ?? 'none'}.json`
      const path = info.outputPath(name)
      await writeFile(path, JSON.stringify(fixture))
      await importWorkflow(path)
      await open('Configure')
      const editor = page.getByRole('dialog', { name, exact: true })
      const tiles = editor.getByRole('complementary', {
        name: 'Dashboard palette',
      })
      await expect(
        tiles.getByRole('button', { name: 'Panel', exact: true })
      ).toBeVisible()
      await expect(
        tiles.getByRole('button', {
          name: 'Local preview writer · preview.png',
          exact: true,
        })
      ).toHaveCount(ports.includes('preview') ? 1 : 0)
      await expect(
        tiles.getByRole('button', {
          name: 'Local preview writer · pressure.csv',
          exact: true,
        })
      ).toHaveCount(ports.includes('pressure') ? 1 : 0)
      const mesh = tiles.getByRole('button', {
        name: 'Local preview writer · mesh.pvd',
        exact: true,
      })
      await expect(mesh).toHaveCount(ports.includes('mesh') ? 1 : 0)
      if (ports.includes('mesh')) {
        const pin = editor.getByRole('button', {
          name: 'Switch between fixed and collapsible menu',
        })
        await pin.click()
        await expect(pin).toHaveAttribute('aria-pressed', 'true')
        await expectExpandedPalette(tiles)
        await mesh.dragTo(
          editor.getByRole('region', { name: 'Dashboard grid' }),
          {
            steps: 10,
            targetPosition: { x: 24, y: 24 },
          }
        )
        await expect(
          editor.getByRole('button', {
            name: 'Configure Local preview writer',
            exact: true,
          })
        ).toBeVisible()
        await editor
          .getByRole('navigation', { name: 'Editor views' })
          .getByRole('button', { name: 'Dashboard', exact: true })
          .click()
        await expectFullWidthPanelAction(
          editor.getByRole('button', {
            name: 'Local preview writer',
            exact: true,
          })
        )
        await editor
          .getByRole('navigation', { name: 'Editor views' })
          .getByRole('button', { name: 'Dashboard editor', exact: true })
          .click()
        await pin.click()
        await expect(pin).toHaveAttribute('aria-pressed', 'false')
      }
      await editor
        .getByRole('navigation', { name: 'Editor views' })
        .getByRole('button', { name: 'Graph editor', exact: true })
        .click()
      await expect(editor).toBeHidden()
    }

    await importWorkflow()
    await open('Configure')
    const dashboard = page.getByRole('dialog', {
      name: 'dashboard-preview.json',
    })
    const breadcrumbs = dashboard.getByRole('navigation', {
      name: 'Dashboard path',
    })
    const views = dashboard.getByRole('navigation', { name: 'Editor views' })
    const currentView = breadcrumbs.locator('[aria-current="location"]')
    await expect(currentView).toHaveText('Dashboard')
    await expect(
      dashboard.getByRole('combobox', { name: 'Dashboard', exact: true })
    ).toHaveCount(0)
    await dashboard
      .getByRole('button', { name: 'Rename dashboard', exact: true })
      .click()
    await dashboard
      .getByRole('textbox', { name: 'Dashboard name', exact: true })
      .fill('Live preview')
    await dashboard
      .getByRole('button', { name: 'Save name', exact: true })
      .click()
    const palette = dashboard.getByRole('complementary', {
      name: 'Dashboard palette',
    })
    const grid = dashboard.getByRole('region', { name: 'Dashboard grid' })
    const panels = grid.locator('[data-panel]')
    const panelNamed = (name: string) =>
      panels.filter({
        has: page.getByRole('heading', { name, exact: true }),
      })
    const rail = dashboard.getByRole('complementary', {
      name: 'Dashboard actions',
    })
    const panelTile = palette.getByRole('button', {
      name: 'Panel',
      exact: true,
    })
    const pinPalette = dashboard.getByRole('button', {
      name: 'Switch between fixed and collapsible menu',
    })
    await expect(
      dashboard.getByRole('heading', {
        name: 'dashboard-preview.json',
        exact: true,
      })
    ).toHaveCount(0)
    await expect(panelTile).toHaveText('')
    await panelTile.hover()
    await expect(panelTile).toHaveText('Panel')
    await grid.hover({ position: { x: 320, y: 120 } })
    await expect(panelTile).toHaveText('')
    await pinPalette.click()
    await expect(pinPalette).toHaveAttribute('aria-pressed', 'true')
    await expect(panelTile).toHaveText('Panel')
    await expectExpandedPalette(palette)
    for (const name of ['Project', 'Run', 'Layout', 'File', 'Settings'])
      await expect(
        rail.getByRole('button', { name, exact: true })
      ).toBeDisabled()
    await expect
      .poll(() =>
        rail.getByRole('button').evaluateAll((buttons) => {
          const boxes = buttons.map((button) => button.getBoundingClientRect())
          return (
            boxes.length >= 5 &&
            boxes.every(
              ({ x, width, height, top }, index) =>
                width === height &&
                boxes
                  .slice(0, index)
                  .every(
                    (previous) =>
                      Math.abs(x - previous.x) >= 1 || top >= previous.bottom
                  )
            )
          )
        })
      )
      .toBe(true)
    await expect
      .poll(async () => {
        const railBox = await rail.boundingBox()
        const paletteBox = await palette.boundingBox()
        const gridBox = await grid.boundingBox()
        return Boolean(
          railBox &&
            paletteBox &&
            gridBox &&
            railBox.x >= paletteBox.x + paletteBox.width &&
            gridBox.x >= railBox.x + railBox.width
        )
      })
      .toBe(true)
    await expect(panels).toHaveCount(0)
    const template = palette.getByRole('button', {
      name: 'Execution on top',
      exact: true,
    })
    await template.scrollIntoViewIfNeeded()
    await template.dragTo(grid, { targetPosition: { x: 24, y: 24 } })
    await expect(panels).toHaveCount(3)
    await expect(panelNamed('Execution')).toHaveAttribute('gs-w', '12')
    await expect(panelNamed('Run inputs')).toBeVisible()
    await expect(panelNamed('Run stages')).toBeVisible()
    await expect(
      grid.getByRole('button', { name: 'Execution on top', exact: true })
    ).toHaveCount(0)
    await expect(currentView).toHaveText('Live preview')
    await expect(
      breadcrumbs.getByRole('button', { name: 'Live preview', exact: true })
    ).toHaveCount(0)
    for (const name of ['Execution', 'Run inputs', 'Run stages'])
      await panelNamed(name)
        .getByRole('button', { name: 'Delete panel', exact: true })
        .click()
    await expect(panels).toHaveCount(0)

    await panelTile.dragTo(grid, { targetPosition: { x: 24, y: 24 } })
    await expect(panels).toHaveCount(1)
    const target = await grid.boundingBox()
    expect(target).not.toBeNull()
    await panelTile.dragTo(grid, {
      targetPosition: { x: target!.width * 0.6, y: 24 },
    })
    await expect(panels).toHaveCount(2)
    const editPanel = async (index: number, name: string, order: string) => {
      const panel = panels.nth(index)
      await panel
        .getByRole('button', { name: 'Edit panel', exact: true })
        .click()
      await dashboard.getByRole('textbox', { name: 'Panel title' }).fill(name)
      await dashboard
        .getByRole('combobox', { name: 'Reading position' })
        .selectOption({ label: order })
      await dashboard
        .getByRole('button', { name: 'Save changes', exact: true })
        .click()
    }
    await editPanel(0, 'Run', '2')
    await expect(
      panels.last().getByRole('heading', { name: 'Run', exact: true })
    ).toBeVisible()
    await editPanel(1, 'Run', '1')
    await editPanel(1, 'Simulation preview', '2')

    await panelTile.dragTo(grid, { targetPosition: { x: 24, y: 24 } })
    await expect(panels).toHaveCount(3)

    const runPanel = panelNamed('Run')
    const previewPanel = panelNamed('Simulation preview')
    const textPanel = panelNamed('Panel 3')
    const panelActions = runPanel.getByRole('group', { name: 'Panel actions' })
    const handleBox = await runPanel
      .getByRole('heading', { name: 'Run', exact: true })
      .boundingBox()
    const actionsBox = await panelActions.boundingBox()
    expect(handleBox).not.toBeNull()
    expect(actionsBox).not.toBeNull()
    expect(actionsBox!.x).toBeGreaterThan(handleBox!.x)
    const drop = async (name: string, panel: ReturnType<typeof panelNamed>) => {
      const tile = palette.getByRole('button', { name, exact: true })
      await tile.scrollIntoViewIfNeeded()
      await tile.dragTo(panel.locator('.grid-stack-item-content'), {
        targetPosition: { x: 50, y: 45 },
      })
    }
    await drop('Run controls', runPanel)
    await palette
      .getByRole('button', { name: 'Run status', exact: true })
      .press('Enter')
    const add = dashboard.getByRole('button', { name: 'Add item', exact: true })
    await add.click()
    await drop('Run stages', runPanel)
    await runPanel
      .getByRole('button', { name: 'Edit Run stages', exact: true })
      .click()
    await dashboard
      .getByRole('textbox', { name: 'Item label' })
      .fill('Temporary stages')
    await dashboard
      .getByRole('combobox', { name: 'Move item to' })
      .selectOption({ label: 'Simulation preview' })
    await dashboard
      .getByRole('button', { name: 'Save changes', exact: true })
      .click()
    await expect(
      runPanel.getByRole('button', {
        name: 'Delete Temporary stages',
        exact: true,
      })
    ).toHaveCount(0)
    const removeMovedItem = previewPanel.getByRole('button', {
      name: 'Delete Temporary stages',
      exact: true,
    })
    await removeMovedItem.click()
    await expect(removeMovedItem).toHaveCount(0)

    await drop('Run stages', runPanel)
    const display = dashboard.getByRole('combobox', {
      name: 'Display',
      exact: true,
    })
    const saveConfiguration = dashboard.getByRole('button', {
      name: 'Save configuration',
      exact: true,
    })
    const configureFile = previewPanel.getByRole('button', {
      name: 'Configure Local preview writer',
      exact: true,
    })
    await drop('Local preview writer · preview.png', previewPanel)
    await configureFile.click()
    await display.selectOption({ label: 'Image preview' })
    await saveConfiguration.click()
    await expect(
      previewPanel.getByText('preview.png', { exact: true })
    ).toBeVisible()

    await drop('Local preview writer · pressure.csv', previewPanel)
    await configureFile.click()
    await display.selectOption({ label: 'CSV plot' })
    await dashboard.getByRole('textbox', { name: 'X column' }).fill('time')
    await dashboard
      .getByRole('textbox', { name: 'Y columns' })
      .fill('inlet_pressure, outlet_pressure')
    await saveConfiguration.click()
    await expect(
      previewPanel.getByText('pressure.csv', { exact: true })
    ).toBeVisible()
    await drop('Local preview writer · pressure.csv', previewPanel)

    await drop('Text', textPanel)
    await dashboard
      .getByRole('textbox', { name: 'Text', exact: true })
      .fill('Local mock')
    await dashboard
      .getByRole('spinbutton', { name: 'Font size (px)' })
      .fill('30')
    await dashboard.getByRole('checkbox', { name: 'Custom color' }).check()
    await dashboard.getByLabel('Text color', { exact: true }).fill('#124970')
    await dashboard
      .getByRole('combobox', { name: 'Alignment', exact: true })
      .selectOption('center')
    await dashboard.getByRole('checkbox', { name: 'Bold', exact: true }).check()
    await add.click()
    await expect(panels).toHaveCount(3)
    await expect(
      textPanel.getByText('Local mock', { exact: true })
    ).toBeVisible()
    await drop('Execution on the left', runPanel)
    await runPanel
      .getByRole('button', { name: 'Execution on the left', exact: true })
      .click()
    await expect(breadcrumbs.locator('[aria-current="location"]')).toHaveText(
      'Execution on the left'
    )
    await expect(panels).toHaveCount(3)
    await expect(panels.nth(0)).toHaveAttribute('gs-x', '0')
    await expect(panels.nth(1)).toHaveAttribute('gs-y', '0')
    await expect(panels.nth(2)).toHaveAttribute('gs-x', '8')
    await drop('Execution on top', panelNamed('Run stages'))
    await panelNamed('Run stages')
      .getByRole('button', { name: 'Edit Execution on top', exact: true })
      .click()
    await dashboard
      .getByRole('textbox', { name: 'Item label' })
      .fill('Temporary dashboard link')
    await dashboard
      .getByRole('button', { name: 'Save changes', exact: true })
      .click()
    await expect(
      panelNamed('Run stages').getByRole('button', {
        name: 'Temporary dashboard link',
        exact: true,
      })
    ).toBeVisible()
    await panelNamed('Run stages')
      .getByRole('button', {
        name: 'Delete Temporary dashboard link',
        exact: true,
      })
      .click()
    await expect(
      panelNamed('Run stages').getByRole('button', {
        name: 'Temporary dashboard link',
        exact: true,
      })
    ).toHaveCount(0)
    await expect(
      palette.getByRole('button', { name: 'Execution on top', exact: true })
    ).toHaveCount(2)

    await drop('Empty dashboard', panelNamed('Run stages'))
    await panelNamed('Run stages')
      .getByRole('button', { name: 'Empty dashboard', exact: true })
      .click()
    await expect(breadcrumbs.locator('[aria-current="location"]')).toHaveText(
      'Empty dashboard'
    )
    await expect(panels).toHaveCount(0)
    expect(await readFile(file, 'utf8')).toBe(original)
    await breadcrumbs
      .getByRole('button', { name: 'Live preview', exact: true })
      .click()
    await expect(panels).toHaveCount(3)
    await expect
      .poll(() => dashboard.evaluate((element) => element.scrollTop))
      .toBe(0)
    await dashboard.screenshot({
      path: info.outputPath('dashboard-palette.png'),
      scale: 'css',
    })
    await dashboard
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    await expect(currentView).toHaveText('Live preview')
    const styledText = dashboard.getByText('Local mock', { exact: true })
    await expect(styledText).toBeVisible()
    await expect(styledText).toHaveCSS('font-size', '30px')
    await expect(styledText).toHaveCSS('color', 'rgb(18, 73, 112)')
    await expect(styledText).toHaveCSS('text-align', 'center')
    await expect(styledText).toHaveCSS('font-weight', '700')
    await expect(
      rail.getByRole('button', { name: 'Run', exact: true })
    ).toHaveCount(0)
    await expect(
      dashboard.getByRole('heading', { name: 'Simulation preview' })
    ).toBeVisible()
    await expectFullWidthPanelAction(
      dashboard.getByRole('button', { name: 'Start run' })
    )
    await expectFullWidthPanelAction(
      dashboard.getByRole('button', {
        name: 'Execution on the left',
        exact: true,
      })
    )
    await expect(
      dashboard.getByRole('button', { name: 'Save dashboard' })
    ).toHaveCount(0)

    await views
      .getByRole('button', { name: 'Dashboard editor', exact: true })
      .click()
    await expect(currentView).toHaveText('Live preview')
    await expect(
      dashboard.getByRole('button', { name: 'Rename dashboard', exact: true })
    ).toBeVisible()
    await runPanel
      .getByRole('button', { name: 'Execution on the left', exact: true })
      .click()
    await expect(currentView).toHaveText('Execution on the left')
    await expect(rail).toBeVisible()
    await dashboard
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await expect(dashboard).toBeHidden()

    const saved = JSON.parse(await readFile(file, 'utf8')).extensions[
      'dealiix.dashboard.v1'
    ]
    expect(Object.keys(saved.views)).toHaveLength(5)
    expect(Object.values(saved.views)).toContainEqual(
      expect.objectContaining({ name: 'Execution on top' })
    )
    expect(saved.default_view).toBe('main')
    expect(saved.views.legacy).toEqual({
      name: 'Existing dashboard',
      panels: [],
    })
    const child = Object.entries(
      saved.views as Record<string, { name: string }>
    ).find(([, view]) => view.name === 'Execution on the left')?.[0]
    expect(child).toBeTruthy()
    expect(saved.views[saved.default_view]).toMatchObject({
      name: 'Live preview',
      panels: [
        {
          label: 'Run',
          items: [
            { kind: 'run_controls' },
            { kind: 'run_status' },
            { kind: 'stages' },
            { kind: 'dashboard_link', view_id: child },
          ],
        },
        {
          label: 'Simulation preview',
          items: [
            {
              kind: 'image',
              source: {
                node_path: ['circulation', 'solver'],
                name: 'preview.png',
              },
            },
            {
              kind: 'csv_plot',
              source: {
                node_path: ['circulation', 'solver'],
                name: 'pressure.csv',
              },
              x_column: 'time',
              y_columns: ['inlet_pressure', 'outlet_pressure'],
            },
            {
              kind: 'open_artifact',
              source: {
                node_path: ['circulation', 'solver'],
                name: 'pressure.csv',
              },
            },
          ],
        },
        {
          items: [
            {
              kind: 'text',
              text: 'Local mock',
              style: {
                font_size: 30,
                color: '#124970',
                alignment: 'center',
                bold: true,
              },
            },
          ],
        },
      ],
    })

    await importWorkflow()
    await open('Open')
    await expect(currentView).toHaveText('Live preview')
    await expect(
      dashboard.getByRole('combobox', { name: 'Dashboard', exact: true })
    ).toHaveCount(0)
    await runPanel
      .getByRole('button', { name: 'Execution on the left', exact: true })
      .click()
    await expect(breadcrumbs.locator('[aria-current="location"]')).toHaveText(
      'Execution on the left'
    )
    await panelNamed('Run stages')
      .getByRole('button', { name: 'Empty dashboard', exact: true })
      .click()
    await expect(
      dashboard.getByText('This dashboard has no panels.')
    ).toBeVisible()
    await breadcrumbs
      .getByRole('button', { name: 'Live preview', exact: true })
      .click()
    await expect(currentView).toHaveText('Live preview')
    await dashboard.getByRole('button', { name: 'Start run' }).click()
    const status = dashboard.getByRole('status')
    await expect(status).toContainText('running')
    const stageGroup = runPanel
      .locator('details')
      .filter({ hasText: 'Circulation' })
    await stageGroup.locator('summary').click()
    await expect(
      stageGroup.getByText('Local preview writer', { exact: true })
    ).toBeVisible()
    const image = dashboard.getByRole('img', { name: 'preview.png' })
    const plot = dashboard.getByRole('img', { name: 'pressure.csv' })
    await expect(image).toBeVisible()
    await plot.scrollIntoViewIfNeeded()
    await expect(plot).toBeVisible()
    await expect(
      dashboard.getByText('inlet_pressure', { exact: true })
    ).toBeVisible()
    await expect(
      dashboard.getByText('outlet_pressure', { exact: true })
    ).toBeVisible()
    const initialImage = await image.getAttribute('data-revision')
    const initialPlot = await plot.getAttribute('data-revision')
    expect(initialImage).toBeTruthy()
    expect(initialPlot).toBeTruthy()
    await Promise.all([
      expect
        .poll(() => image.getAttribute('data-revision'))
        .not.toBe(initialImage),
      expect
        .poll(() => plot.getAttribute('data-revision'))
        .not.toBe(initialPlot),
    ])
    await expect(status).toContainText('running')
    await dashboard.screenshot({
      path: info.outputPath('live-preview.png'),
      scale: 'css',
    })
    await expect(status).toContainText('succeeded', { timeout: 15000 })
    await status.getByText('Run details', { exact: true }).click()
    await expect(status.locator('code')).toBeVisible()
    const id = await status.locator('code').innerText()
    const executorFile = await readFile(join(runs, id, 'preview.png'))
    expect(executorFile.subarray(1, 4).toString()).toBe('PNG')
    const csv = await readFile(join(runs, id, 'pressure.csv'), 'utf8')
    expect(csv).toMatch(/^time,inlet_pressure,outlet_pressure\n/)
    const download = info.outputPath('downloaded-pressure.csv')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, download)
    const result = dashboard.getByRole('button', {
      name: 'Local preview writer',
      exact: true,
    })
    await result.click()
    const preview = page.getByRole('dialog', { name: 'Text result preview' })
    await expect(preview.getByTestId('text-artifact-content')).toContainText(
      'time,inlet_pressure,outlet_pressure'
    )
    await preview.getByRole('button', { name: 'Download', exact: true }).click()
    await expect
      .poll(() => readFile(download, 'utf8').catch(() => ''))
      .toBe(csv)
  } finally {
    await app.close()
  }
})

test('opens a linked dashboard view with a prepared MP4 before any run', async ({}, info) => {
  const file = info.outputPath('prepared-dashboard.json')
  const media = info.outputPath('media', 'prepared.mp4')
  await mkdir(dirname(media), { recursive: true })
  await writeFile(
    media,
    await readFile(resolve('test_files/dashboard-preview/playback.mp4'))
  )
  const workflow = JSON.parse(
    await readFile(resolve('examples/workflows/dashboard-preview.json'), 'utf8')
  )
  workflow.extensions = {
    'dealiix.dashboard.v1': {
      version: 1,
      default_view: 'main',
      views: {
        main: {
          name: 'Simulation',
          panels: [
            {
              id: 'links',
              items: [
                { id: 'heart', kind: 'dashboard_link', view_id: 'heart' },
              ],
            },
          ],
        },
        heart: {
          name: 'Heart',
          panels: [
            {
              id: 'preview',
              items: [
                {
                  id: 'movie',
                  kind: 'local_video',
                  path: 'media/prepared.mp4',
                  label: 'Prepared heartbeat',
                },
              ],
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
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path],
      })
    }, file)
    await expect(page.locator('[data-class-name="Demo"]')).toBeAttached()
    await page.getByRole('button', { name: 'File', exact: true }).click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    await expect(page.getByText('Circulation', { exact: true })).toBeVisible()
    await page
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    const dashboard = page.getByRole('dialog', {
      name: 'prepared-dashboard.json',
    })
    await dashboard.getByRole('button', { name: 'Heart', exact: true }).click()
    const video = dashboard.locator('video').filter({ visible: true })
    await expect(video).toHaveAttribute('src', /^blob:/)
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.currentTime)
      )
      .toBeGreaterThan(0)
    await expect(video).toHaveJSProperty('loop', true)
    await dashboard
      .getByRole('button', { name: 'Preview file', exact: true })
      .click()
    const preview = page.getByRole('dialog', { name: 'Video result preview' })
    await expect(
      preview.getByRole('heading', { name: 'prepared.mp4' })
    ).toBeVisible()
  } finally {
    await app.close()
  }
})
