import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { base } from '../site/scripts/site-base.mjs'
import { startPythonBridge } from '../e2e/pythonBridge'

test('Pages runs on loopback and recovers from a lost status response', async ({
  page,
  context,
}, info) => {
  test.setTimeout(90000)
  const origin = 'https://2listic.github.io'
  const demo = origin + base + '/demo/'
  const bridge = await startPythonBridge(info, origin)
  try {
    const token = await bridge.ready
    await context.grantPermissions(['local-network-access'], { origin })
    const unexpected: string[] = []
    let dropped = false
    let completed = false
    let submissions = 0
    // Exercise the real HTTPS origin policy with the current build. Never
    // load hosted code or send application data to Pages during CI.
    await page.route('**/*', async (route) => {
      const req = route.request()
      const url = req.url()
      if (url === bridge.endpoint && req.method() === 'POST') {
        const { operation } = req.postDataJSON()
        if (operation === 'submit') submissions++
        if (operation === 'status' && !dropped) {
          dropped = true
          return route.abort('failed')
        }
        return route.continue()
      }
      const file = url.slice(demo.length) || 'index.html'
      if (
        url.startsWith(demo) &&
        req.method() === 'GET' &&
        !url.includes(token) &&
        /^[\w./-]+$/.test(file) &&
        !file.includes('..')
      ) {
        return route.fulfill({ path: 'site/dist/demo/' + file })
      }
      unexpected.push(req.method() + ' ' + new URL(url).origin)
      return route.abort()
    })
    page.on('response', async (response) => {
      if (
        response.url() !== bridge.endpoint ||
        response.request().method() !== 'POST'
      )
        return
      const reply = await response.json().catch(() => undefined)
      if (reply?.operation === 'status' && reply.result?.state === 'succeeded')
        completed = true
    })
    await page.goto(
      demo + '#coral-demo-token=' + token + '&coral-demo-port=' + bridge.port
    )
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true })
    await expect(
      page.getByText(`Connect to http://127.0.0.1:${bridge.port}/exchange`)
    ).toBeVisible()
    await page.evaluate(() => {
      location.hash = 'coral-demo-token=ignored&coral-demo-port=9999'
    })
    await expect(page).toHaveURL(demo)
    await expect(page.getByLabel('Port on 127.0.0.1')).toHaveValue(
      String(bridge.port)
    )
    await button('Connect').click()
    await button('Switch backend').click()
    await expect(page.locator('.svelte-flow__node')).toHaveCount(3, {
      timeout: 20000,
    })
    expect(page.url()).toBe(demo)
    await page.getByTitle('Run', { exact: true }).click()
    await button('Run new job').click()
    await expect.poll(() => completed, { timeout: 45000 }).toBe(true)
    expect(dropped).toBe(true)
    expect(submissions).toBe(1)
    expect(unexpected).toEqual([])
    expect(
      await page.evaluate(() => JSON.stringify(localStorage))
    ).not.toContain(token)
  } finally {
    await bridge.close()
  }
})

test('authors workflow programs on an empty backend and inspects imports before discovery', async ({
  page,
  context,
}, info) => {
  const origin = 'https://2listic.github.io'
  const demo = origin + base + '/demo/'
  const bridge = await startPythonBridge(info, origin, 'workflow')
  try {
    const token = await bridge.ready
    await context.grantPermissions(['local-network-access'], { origin })
    const operations: string[] = []
    const unexpected: string[] = []
    await page.route('**/*', async (route) => {
      const req = route.request()
      const url = req.url()
      if (url === bridge.endpoint && req.method() === 'POST') {
        const body = req.postDataJSON()
        operations.push((body.request ?? body).operation)
        return route.continue()
      }
      const file = url.slice(demo.length) || 'index.html'
      if (
        url.startsWith(demo) &&
        req.method() === 'GET' &&
        !url.includes(token) &&
        /^[\w./-]+$/.test(file) &&
        !file.includes('..')
      )
        return route.fulfill({ path: 'site/dist/demo/' + file })
      unexpected.push(req.method() + ' ' + new URL(url).origin)
      return route.abort()
    })
    page.setDefaultTimeout(7500)
    await page.goto(
      demo + '#coral-demo-token=' + token + '&coral-demo-port=' + bridge.port
    )
    const button = (name: string) =>
      page.getByRole('button', { name, exact: true })
    const menu = async (group: string, item: string) => {
      await page.getByTitle(group, { exact: true }).click()
      await button(item).click()
    }
    await button('Connect').click()
    await button('Switch backend').click()
    await expect(page.locator('#frontend-settings-modal')).toBeHidden()
    await menu('Settings', 'Workflow programs')
    const form = page.locator('#settings-modal')
    await form
      .getByRole('combobox', {
        name: 'Add setting to Executables',
        exact: true,
      })
      .selectOption({ label: 'Executable' })
    await form
      .getByRole('textbox', { name: 'Section name', exact: true })
      .fill('Echo')
    await button('Add').click()
    await form
      .locator('summary')
      .filter({ hasText: 'Echo' })
      .locator('span')
      .first()
      .click()
    for (const [name, value] of Object.entries({
      target: 'local',
      binary: '/bin/echo',
      node_id: 'Echo',
    }))
      await form.getByRole('textbox', { name, exact: true }).fill(value)
    await button('Apply to workflow').click()
    await expect(form).toBeHidden()
    const download = page.waitForEvent('download')
    await menu('Import / Export', 'Download Graph')
    const path = await (await download).path()
    const saved = JSON.parse(await readFile(path, 'utf8'))
    expect(
      saved.backend_configuration.configuration.Executables.Echo.binary.value
    ).toBe('/bin/echo')
    expect(saved.backend_configuration.configuration.Hosts).toBeUndefined()
    const before = operations.slice()
    await page.getByTestId('import-graph-input').setInputFiles(path)
    await page.getByTitle('Run', { exact: true }).click()
    await expect(button('Activate workflow')).toBeVisible()
    await expect(button('Run new job')).toBeDisabled()
    expect(operations).toEqual(before)
    await button('Activate workflow').click()
    await page.getByText('Review backend profile').press('Enter')
    await expect(page.locator('#confirm-action pre')).toContainText('/bin/echo')
    expect(operations).toEqual(before)
    await button('Activate').click()
    await expect.poll(() => operations).toEqual([...before, 'describe'])
    expect(operations).not.toContain('configure')
    expect(unexpected).toEqual([])
  } finally {
    await bridge.close()
  }
})
