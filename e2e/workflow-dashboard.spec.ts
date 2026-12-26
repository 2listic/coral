import { manualSnapshot } from './tutorials/manual-snapshot'
import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

test('runs a draft from exposed inputs and keeps the prepared workflow defaults', async ({}, info) => {
  const profile = info.outputPath('profile.json')
  const file = info.outputPath('dashboard-mock.json')
  await mkdir(dirname(profile), { recursive: true })
  const fixture = JSON.parse(
    await readFile(resolve('examples/workflows/dashboard-mock.json'), 'utf8')
  )
  fixture.workflow.nodes['0'].configuration.wait_ms = '6500'
  const original = JSON.stringify(fixture)
  await writeFile(file, original)
  await writeFile(
    profile,
    JSON.stringify({
      backend: { id: 'mock' },
      configuration: {
        Greeting: {
          value: 'hello',
          default_value: 'hello',
          documentation: '',
          pattern: '[Anything]',
          pattern_description: '[Anything]',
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
      CORAL_CONFIGURATION: profile,
      CORAL_BACKEND_COMMAND: JSON.stringify([
        process.execPath,
        resolve('test_files/protocol-mock/backend.cjs'),
      ]),
    },
  })
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('sidebar-node').first()).toBeVisible()
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [file],
      })
    }, file)
    await page
      .getByRole('complementary', { name: 'Workflow actions' })
      .getByRole('button', { name: 'Import / Export', exact: true })
      .click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    await expect(
      page.getByRole('button', { name: 'Configure Prepared stage' })
    ).toBeVisible()
    const open = (action: 'Open' | 'Configure' = 'Open') =>
      page
        .getByRole('navigation', { name: 'Editor views' })
        .getByRole('button', {
          name: action === 'Open' ? 'Dashboard' : 'Dashboard editor',
          exact: true,
        })
        .click()
    await open()
    const panel = page.getByRole('dialog', { name: 'dashboard-mock.json' })
    await expect(panel.getByRole('textbox', { name: 'message' })).toHaveValue(
      'Baseline'
    )
    await panel
      .getByRole('textbox', { name: 'message' })
      .fill('Changed for this run')
    await panel.getByRole('spinbutton', { name: 'iterations' }).fill('5')
    await panel.getByRole('checkbox', { name: 'enabled' }).uncheck()
    await expect(panel.getByRole('combobox', { name: 'outcome' })).toHaveValue(
      'success'
    )
    await expect(panel.getByLabel('run_policy')).toHaveCount(0)
    await panel.getByRole('button', { name: 'Start run' }).click()
    await expect(panel.getByRole('status')).toContainText('running')
    const activeRunId = (await panel.locator('code').textContent())!
    await panel
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await expect(panel).toBeHidden()
    const stage = page.getByRole('group', {
      name: 'Prepared stage',
      exact: true,
    })
    await expect(stage).toHaveAttribute('data-run-state', 'running')
    await open()
    await expect(panel.getByRole('status')).toContainText(activeRunId)
    await expect(panel.getByRole('status')).toContainText('succeeded', {
      timeout: 30000,
    })
    await manualSnapshot(page, 'dashboard-run-succeeded', panel)
    const runId = (await panel.locator('code').textContent())!
    const record = JSON.parse(
      await readFile(profile + '.runs/' + runId + '.json', 'utf8')
    )
    expect(record.document.workflow.nodes['0'].configuration).toMatchObject({
      message: 'Changed for this run',
      iterations: '5',
      enabled: 'false',
      outcome: 'success',
    })
    const backToDashboardEditor = () =>
      panel
        .getByRole('navigation', { name: 'Editor views' })
        .getByRole('button', { name: 'Dashboard editor', exact: true })
        .click()
    await backToDashboardEditor()
    await panel
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await open()
    await expect(panel.getByRole('textbox', { name: 'message' })).toHaveValue(
      'Baseline'
    )
    await expect(panel.getByRole('status')).toContainText(runId)
    expect(await readFile(file, 'utf8')).toBe(original)
    await backToDashboardEditor()
    await panel
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await open('Configure')
    const inputs = panel.locator('[data-panel="inputs"]')
    const stages = panel.locator('[data-panel="stages"]')
    const grid = panel.getByRole('region', { name: 'Dashboard grid' })
    const geometry = () =>
      grid.evaluate((element) => {
        const viewport = element.closest('.dashboard-canvas')!
        return {
          // The bottom padding is the strip kept free for the editor views bar.
          canvasHeight:
            viewport.clientHeight -
            Number.parseFloat(getComputedStyle(viewport).paddingBottom),
          gridHeight: element.clientHeight,
          bottomInset: Number.parseFloat(
            getComputedStyle(element).paddingBottom
          ),
          scrollHeight: viewport.scrollHeight,
          panelExtent:
            Math.max(
              ...Array.from(
                element.querySelectorAll('[data-panel]'),
                (panel) => panel.getBoundingClientRect().bottom
              )
            ) - element.getBoundingClientRect().top,
          rowHeight: Number.parseFloat(
            getComputedStyle(element).getPropertyValue('--gs-cell-height')
          ),
        }
      })
    const expectFilledCanvas = async () => {
      await expect
        .poll(async () => {
          const { gridHeight, canvasHeight, panelExtent, rowHeight } =
            await geometry()
          return (
            rowHeight > 52 &&
            Math.abs(gridHeight - canvasHeight) <= 1 &&
            Math.abs(panelExtent - canvasHeight) <= 1
          )
        })
        .toBe(true)
    }
    await expectFilledCanvas()
    const originalWindow = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].getSize()
    )
    const sizeWindow = (height: number) =>
      app.evaluate(
        ({ BrowserWindow }, [width, height]) =>
          BrowserWindow.getAllWindows()[0].setSize(width, height),
        [originalWindow[0], height] as const
      )
    await sizeWindow(400)
    await expect
      .poll(async () => {
        const { canvasHeight, scrollHeight, rowHeight } = await geometry()
        return rowHeight === 52 && scrollHeight > canvasHeight
      })
      .toBe(true)
    await sizeWindow(originalWindow[1])
    await expectFilledCanvas()
    await expect(inputs).toHaveAttribute('gs-h', '8')
    const corner = await inputs.locator('.ui-resizable-se').boundingBox()
    expect(corner).not.toBeNull()
    await page.mouse.move(
      corner!.x + corner!.width / 2,
      corner!.y + corner!.height / 2
    )
    await page.mouse.down()
    await page.mouse.move(
      corner!.x + corner!.width / 2,
      corner!.y + corner!.height / 2 + 55,
      { steps: 10 }
    )
    await page.mouse.up()
    await expect(inputs).toHaveAttribute('gs-h', '9')
    await expectFilledCanvas()
    const { rowHeight } = await geometry()
    const stageHeading = await stages
      .getByRole('heading', { name: 'Run stages' })
      .boundingBox()
    expect(stageHeading).not.toBeNull()
    await page.mouse.move(stageHeading!.x + 25, stageHeading!.y + 10)
    await page.mouse.down()
    await page.mouse.move(
      stageHeading!.x + 25,
      stageHeading!.y + 10 + rowHeight,
      { steps: 10 }
    )
    await page.mouse.up()
    await expect(stages).toHaveAttribute('gs-y', '5')
    await panel
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click()
    // The player reads the editor's draft positions without mutating them.
    await expect(inputs).toHaveCSS('grid-row-end', 'span 9')
    await expect(stages).toHaveCSS('grid-row-start', '6')
    await expect
      .poll(async () => {
        const { gridHeight, panelExtent, bottomInset } = await geometry()
        return Math.abs(panelExtent + bottomInset - gridHeight)
      })
      .toBeLessThanOrEqual(1)
    await backToDashboardEditor()
    await expect(inputs).toHaveAttribute('gs-h', '9')
    await expect(stages).toHaveAttribute('gs-y', '5')
    await panel.screenshot({
      path: info.outputPath('gridstack-dashboard.png'),
      scale: 'css',
    })
    await panel.getByRole('region', { name: 'Dashboard grid' }).hover()
    await panel
      .getByRole('navigation', { name: 'Editor views' })
      .getByRole('button', { name: 'Graph editor', exact: true })
      .click()
    await expect(panel).toBeHidden()
    const saved = JSON.parse(await readFile(file, 'utf8')).extensions[
      'dealiix.dashboard.v1'
    ]
    expect(
      saved.views[saved.default_view].panels.map(
        ({ id, grid }: { id: string; grid: object }) => ({ id, ...grid })
      )
    ).toEqual([
      { id: 'inputs', x: 0, y: 0, w: 7, h: 9 },
      { id: 'status', x: 7, y: 0, w: 5, h: 4 },
      { id: 'stages', x: 7, y: 5, w: 5, h: 4 },
    ])
    await page
      .getByRole('complementary', { name: 'Workflow actions' })
      .getByRole('button', { name: 'Import / Export', exact: true })
      .click()
    await page
      .getByRole('button', { name: 'Import Graph', exact: true })
      .click()
    await open()
    await expect(inputs).toHaveCSS('grid-row-end', 'span 9')
    await expect(stages).toHaveCSS('grid-row-start', '6')
  } finally {
    await app.close()
  }
})
