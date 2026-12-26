import { createServer } from 'node:http'
import { once } from 'node:events'
import { test, expect } from './fixtures'

test('keeps the editor bridge and session out of the viewer', async ({
  page,
  electronApp,
}) => {
  const policy = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content')
  expect(policy).toContain("default-src 'none'")
  expect(policy).toContain("frame-src 'none'")
  expect(
    policy?.split(';').find((rule) => rule.trim().startsWith('script-src '))
  ).not.toContain("'unsafe-inline'")
  expect(
    await page.evaluate(() =>
      ['invoke', 'send', 'on'].filter((key) => key in window.electron)
    )
  ).toEqual([])
  const server = createServer((request, response) => {
    if (request.url === '/upgrade' || request.url === '/start') {
      const location =
        request.url === '/upgrade'
          ? `https://${request.headers.host}/detail`
          : '/viewer'
      response.writeHead(302, { Location: location }).end()
      return
    }
    response.setHeader('content-type', 'text/html')
    response.end(
      '<a href="/detail">Detail</a><a href="https://example.invalid/">Outside</a>'
    )
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    if (!address || typeof address === 'string')
      throw Error('Missing local viewer address')
    const url = 'http://127.0.0.1:' + address.port
    const next = electronApp.waitForEvent('window')
    expect(
      await page.evaluate(
        (url) => window.electron.openViewer(url),
        url + '/start'
      )
    ).toEqual({ success: true })
    const view = await next
    try {
      await expect(view).toHaveURL(url + '/viewer')
      expect(await view.evaluate(() => typeof window.electron)).toBe(
        'undefined'
      )
      expect(
        await electronApp.evaluate(({ BrowserWindow, session }) => {
          const viewer = BrowserWindow.getAllWindows().find(
            (w) => w.webContents.session !== session.defaultSession
          )
          const prefs = viewer?.webContents.getLastWebPreferences()
          return [
            prefs?.sandbox,
            prefs?.contextIsolation,
            prefs?.nodeIntegration,
          ]
        })
      ).toEqual([true, true, false])
      await view.getByText('Detail').click()
      await expect(view).toHaveURL(url + '/detail')
      // A prevented navigation never commits, so observe it in main.
      const blocked = await electronApp.evaluate(
        async ({ BrowserWindow, session }) => {
          const viewer = BrowserWindow.getAllWindows().find(
            (w) => w.webContents.session !== session.defaultSession
          )!.webContents
          const attempted = new Promise<boolean>((resolve) =>
            viewer.once('will-navigate', (event) =>
              resolve(event.defaultPrevented)
            )
          )
          await viewer.executeJavaScript('document.links[1].click()')
          return { prevented: await attempted, url: viewer.getURL() }
        }
      )
      expect(blocked).toEqual({ prevented: true, url: url + '/detail' })
      await expect(page.getByTestId('flow-canvas')).toBeVisible()
    } finally {
      await view.close()
    }

    // Observe the prevention itself. A TLS error on the HTTP fixture would
    // also fail the load if the cross-origin redirect slipped through.
    const upgrade = await electronApp.evaluate(
      async ({ app, BrowserWindow }, url) => {
        const editor = BrowserWindow.getAllWindows()[0].webContents
        let redirect: Electron.Event | undefined
        app.once('browser-window-created', (_event, viewer) => {
          viewer.webContents.once('will-redirect', (event) => {
            redirect = event
          })
        })
        const result = await editor.executeJavaScript(
          `window.electron.openViewer(${JSON.stringify(url)})`
        )
        return {
          prevented: redirect?.defaultPrevented,
          success: result.success,
          windows: BrowserWindow.getAllWindows().length,
        }
      },
      url + '/upgrade'
    )
    expect(upgrade).toEqual({ prevented: true, success: false, windows: 1 })
  } finally {
    server.close()
  }
})
