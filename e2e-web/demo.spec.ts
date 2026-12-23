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
  await page.getByTitle('Import / Export', { exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Import Graph', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('button', {
      name: /Link from file|Embed a copy|New linked workflow/,
    })
  ).toHaveCount(0)
  await page.getByTitle('Run', { exact: true }).click()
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
