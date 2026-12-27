import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { preview, type PreviewServer } from 'vite'
import { base } from '../site/scripts/site-base.mjs'
import { startPythonBridge } from '../e2e/pythonBridge'

let server: PreviewServer
let origin: string
let demo: string
test.beforeAll(async () => {
  server = await preview({
    configFile: false,
    base: base + '/',
    appType: 'mpa',
    build: { outDir: 'site/dist' },
    preview: { host: '127.0.0.1', port: 0 },
  })
  const address = server.httpServer.address()
  if (!address || typeof address === 'string')
    throw new Error('Missing local preview')
  origin = 'http://127.0.0.1:' + address.port
  demo = origin + base + '/demo/'
})
test.afterAll(async () => {
  await server?.close()
})

test('the published demo runs without storage and renders the prepared map', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined })
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage disabled', 'SecurityError')
      },
    })
  })
  // A standalone Vite build has no Astro home page.
  if (existsSync('site/dist/index.html')) {
    await page.goto(origin + base + '/')
    await page.getByRole('link', { name: 'Live demo' }).click()
    await expect(page).toHaveURL(demo)
  } else {
    await page.goto(demo)
  }
  await expect(page.locator('.svelte-flow__node')).toHaveCount(6)
  await page
    .getByRole('navigation', { name: 'Editor views' })
    .getByRole('button', { name: 'Dashboard', exact: true })
    .last()
    .click()
  await page.getByRole('button', { name: 'Start run', exact: true }).click()
  const grid = page.getByRole('region', { name: 'Dashboard grid' })
  await expect(grid.getByLabel('Sample count', { exact: true })).toHaveText(
    '3',
    { timeout: 12000 }
  )
  await expect(grid.getByRole('img', { name: 'map.png' })).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Editor views' })
    .last()
    .getByRole('button', { name: 'Graph editor', exact: true })
    .click()
  await page.getByTitle('File', { exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Import Graph', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('button', {
      name: /Link from file|Embed a copy|New linked workflow/,
    })
  ).toHaveCount(0)
  await page.getByTitle('Latest run', { exact: true }).click()
  await page.getByRole('button', { name: 'View latest outputs' }).click()
  await page
    .locator('#run-outputs-modal li')
    .filter({ hasText: 'profile.csv' })
    .first()
    .getByRole('button', { name: 'Preview file' })
    .click()
  await expect(page.getByTestId('text-artifact-content')).toBeVisible()
  const download = page.waitForEvent('download')
  await page
    .locator('dialog[open]')
    .last()
    .getByRole('button', { name: 'Download', exact: true })
    .click()
  expect((await download).suggestedFilename()).toBe('profile.csv')
})

test('handoff waits for confirmation and a failed switch keeps the sample graph', async ({
  page,
}, info) => {
  const bridge = await startPythonBridge(info, origin, 'demo')
  try {
    const token = await bridge.ready
    const requests: string[] = []
    page.on('request', (request) => {
      if (request.url() === bridge.endpoint) requests.push(request.method())
    })
    await page.goto(
      demo + '#coral-demo-token=' + token + '&coral-demo-port=' + bridge.port
    )
    const dialog = page.locator('#frontend-settings-modal')
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true })
    await expect(dialog.getByLabel('Backend', { exact: true })).toHaveValue(
      'local'
    )
    await expect(dialog.getByText('Shortcuts', { exact: true })).toHaveCount(1)
    await expect(
      dialog.getByRole('region', { name: /Pi profile|MCP connection/ })
    ).toHaveCount(0)
    expect(page.url()).toBe(demo)
    const password = dialog.getByLabel('Session token')
    await expect(password).toHaveValue(token)
    await button('Connect').click()
    await button('Keep editing').click()
    expect(requests).toEqual([])
    await password.fill('expired')
    await button('Connect').click()
    await button('Switch backend').click()
    await expect(dialog.getByRole('alert')).toContainText('401')
    await expect(page.locator('.svelte-flow__node')).toHaveCount(6)
    await password.fill(token)
    await button('Connect').click()
    await button('Switch backend').click()
    await expect(dialog).toBeHidden({ timeout: 15000 })
    await expect(page.locator('.svelte-flow__node')).toHaveCount(3)
    expect(
      await page.evaluate(() => JSON.stringify(localStorage))
    ).not.toContain(token)
    await page.getByTitle('Settings', { exact: true }).click()
    await button('Frontend Settings').click()
    await expect(password).toHaveValue('')
    await expect(dialog.getByLabel('Backend', { exact: true })).toHaveValue(
      'local'
    )
  } finally {
    await bridge.close()
  }
})

test('the player restores saved spans after a narrow open, resize and maximization', async ({
  page,
}) => {
  const small = { width: 560, height: 620 },
    laptop = { width: 1366, height: 768 }
  await page.setViewportSize(small)
  await page.goto(demo)
  await expect(page.locator('.svelte-flow__node')).toHaveCount(6)
  const views = page.getByRole('navigation', { name: 'Editor views' }).last()
  const open = (name: string) =>
    views.getByRole('button', { name, exact: true }).click()
  await open('Dashboard')
  const grid = page.getByLabel('Dashboard grid')
  const geometry = () =>
    grid.locator('[data-panel]').evaluateAll((panels) =>
      panels.map((panel) => {
        const { x, y, width, height } = panel.getBoundingClientRect()
        return { x, y, width, height }
      })
    )
  await expect(grid).toHaveClass(/stacked/)
  const narrow = await geometry()
  expect(narrow).toHaveLength(4)
  for (const [i, panel] of narrow.entries()) {
    expect(panel.x).toBe(narrow[0].x)
    if (i) expect(panel.y).toBeGreaterThan(narrow[i - 1].y)
  }
  await page.setViewportSize(laptop)
  await expect(grid).not.toHaveClass(/stacked/)
  const wide = await geometry()
  expect(wide[2].x).toBeLessThan(wide[3].x)
  expect(wide[2].height).toBeCloseTo(wide[0].height * 2, 0)
  await open('Graph editor')
  await open('Dashboard')
  await expect.poll(geometry).toEqual(wide)
  await grid.getByRole('button', { name: 'Start run' }).click()
  await expect(grid.getByText('succeeded', { exact: true })).toBeVisible({
    timeout: 15000,
  })
  await expect(grid.getByRole('img', { name: 'map.png' })).toBeVisible()
  await page.setViewportSize(small)
  await expect(grid).toHaveClass(/stacked/)
  await page.setViewportSize(laptop)
  await expect.poll(geometry).toEqual(wide)
  await expect
    .poll(() =>
      grid
        .locator('.grid-stack-item-content')
        .evaluateAll((panels) =>
          panels.map((el) => el.scrollHeight - el.clientHeight)
        )
    )
    .toEqual([0, 0, 0, 0])
  const zoom = grid.getByRole('button', { name: /Maximize Board A.*peak/ })
  await zoom.click()
  await expect(grid.locator('section:visible')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(zoom).toBeFocused()
  await expect.poll(geometry).toEqual(wide)
})

test('dashboard preferences survive reload and older browser profiles keep their theme', async ({
  page,
}) => {
  await page.goto(demo)
  await expect(page.locator('.svelte-flow__node')).toHaveCount(6)
  const settings = page.locator('#frontend-settings-modal')
  const field = (name: string) => settings.getByLabel(name, { exact: true })
  const open = async () => {
    await page.getByTitle('Settings', { exact: true }).click()
    await page.getByRole('button', { name: 'Frontend Settings' }).click()
  }
  await open()
  await field('Theme').selectOption('dark')
  await field('Layout adaptation').selectOption('Preserve grid')
  await field('Dashboard style').selectOption('Presentation')
  await field('Font scale').fill('120')
  await settings.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(settings).toBeHidden()
  await page.reload()
  await expect(page.locator('.svelte-flow__node')).toHaveCount(6)
  await page.setViewportSize({ width: 560, height: 620 })
  await page
    .getByRole('navigation', { name: 'Editor views' })
    .last()
    .getByRole('button', { name: 'Dashboard', exact: true })
    .click()
  await expect(page.locator('.dashboard-view')).toHaveAttribute(
    'data-style',
    'Presentation'
  )
  await expect
    .poll(() =>
      page
        .locator('.dashboard-canvas')
        .evaluate((el) => el.scrollWidth > el.clientWidth)
    )
    .toBe(true)
  await page.evaluate(() => {
    const key = 'coral.frontend-settings'
    const profile = JSON.parse(localStorage.getItem(key)!)
    delete profile.Dashboard
    localStorage.setItem(key, JSON.stringify(profile))
  })
  await page.reload()
  await expect(page.locator('.svelte-flow__node')).toHaveCount(6)
  await open()
  await expect(field('Theme')).toHaveValue('dark')
  await expect(field('Dashboard style')).toHaveValue('Scientific')
})

test('workflow actions stay joined on a short canvas and open the correct menu', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 525 })
  await page.goto(demo)
  const actions = page.getByRole('complementary', { name: 'Workflow actions' })
  const runControls = actions.getByRole('group', { name: 'Run controls' })
  const button = (name: string) =>
    runControls.getByRole('button', { name, exact: true })
  await expect(button('Run')).toBeEnabled()
  await expect(button('Validate')).toBeEnabled()
  for (const name of ['Run', 'Validate'])
    await expect(button(name)).not.toHaveAttribute('aria-haspopup')
  await expect(button('Latest run')).toHaveAttribute('aria-haspopup', 'menu')
  for (const label of ['Run controls', 'Edit', 'Project server']) {
    const group = actions.getByRole('group', { name: label })
    const positions = await group.getByRole('button').evaluateAll((buttons) =>
      buttons.map((button) => {
        const { x, top, bottom } = button.getBoundingClientRect()
        return { x, top, bottom }
      })
    )
    expect(positions.length).toBeGreaterThan(1)
    for (let index = 1; index < positions.length; index++) {
      expect(positions[index].x).toBe(positions[0].x)
      expect(positions[index].top - positions[index - 1].bottom).toBeLessThan(2)
    }
  }
  await button('Validate').click()
  await expect(
    page.getByText('Workflow is valid', { exact: true })
  ).toBeVisible()
  await button('Latest run').click()
  let menu = actions.getByRole('menu')
  await expect(
    menu.getByRole('button', { name: 'View latest outputs' })
  ).toBeDisabled()
  await expect(menu.getByRole('button', { name: 'Validate' })).toHaveCount(0)

  await actions.getByRole('button', { name: 'File', exact: true }).click()
  menu = actions.getByRole('menu')
  await expect(menu.getByRole('button', { name: 'Import Graph' })).toBeVisible()
  await expect(
    menu.getByRole('button', { name: 'Open backend workflow' })
  ).toBeInViewport()
  await expect(
    actions.getByRole('button', { name: 'Linked workflows' })
  ).toHaveCount(0)
})

test('coral-serve pairs the standalone Node backend without a Python example', async ({
  page,
}, info) => {
  const server = spawn(
    'python3',
    [
      'tools/coral-serve/coral-serve',
      '--port',
      '0',
      '--demo-url',
      demo,
      '--backend',
      'backends/mock',
    ],
    {
      env: { ...process.env, XDG_CONFIG_HOME: info.outputPath('config') },
      stdio: ['ignore', 'pipe', 'inherit'],
    }
  )
  const output = createInterface({ input: server.stdout })
  try {
    let link = ''
    for await (const line of output) {
      if (line.startsWith('Open demo: ')) {
        link = line.slice('Open demo: '.length)
        break
      }
    }
    await page.goto(link)
    await expect(page).toHaveURL(demo)
    await page.getByRole('button', { name: 'Connect', exact: true }).click()
    await page
      .getByRole('button', { name: 'Switch backend', exact: true })
      .click()
    await expect(page.locator('#frontend-settings-modal')).toBeHidden()
    await expect(page.locator('.svelte-flow__node')).toHaveCount(0)
    await expect(
      page.getByTestId('sidebar-node').filter({ hasText: 'Model controls' })
    ).toHaveCount(1)
  } finally {
    output.close()
    if (server.exitCode === null && server.signalCode === null) {
      const closed = once(server, 'close')
      server.kill()
      await closed
    }
  }
})
