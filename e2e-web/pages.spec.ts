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
