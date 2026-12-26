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
  const bridge = await startPythonBridge(info, origin, true)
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
