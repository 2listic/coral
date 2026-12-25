// A test-only provider and OS browser. Keep the real renderer, preload,
// link handler and BrowserWindow navigation policy in the loop.
const { app, ipcMain, shell } = require('electron')
const { appendFileSync } = require('node:fs')
shell.openExternal = async (url) => {
  appendFileSync(process.env.E2E_BROWSER_LOG, url + '\n')
}

app.once('browser-window-created', (_, window) => {
  window.webContents.once('did-finish-load', () => {
    window.webContents.on('will-navigate', (event) => {
      appendFileSync(
        process.env.E2E_BROWSER_LOG,
        event.defaultPrevented ? 'blocked' : 'allowed'
      )
    })
  })
  function handle(channel, listener) {
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, listener)
  }
  handle('workflow-assistant:status', () => ({
    profile: 'test',
    model: 'fixture',
  }))
  let stop, finish
  ipcMain.once('fixture:finish-reply', () => finish())
  handle('workflow-assistant:prompt', (event, text) => {
    if (text === 'wait')
      return new Promise((_, reject) => {
        stop = () => reject(new Error('Fixture stopped'))
      })
    event.sender.send('workflow-assistant:event', {
      kind: 'text',
      delta:
        '[https://trusted.example](https://other.example/guide?a=1&amp;lang=it)\n\n&lt;strong&gt; &amp; &#945; `&lt;`\n\n> **Details**\n\n- outer\n  - inner\n\n~~~cpp\na < b\n~~~\n\n| A | B |\n|---|---|\n| | <https://example.org> |\n| [x][ref] | |\n\n[ref]: https://example.net/page',
    })
    return new Promise((resolve) => {
      finish = () => resolve({ proposal: { changes: ['Add a node'] } })
    })
  })
  handle('workflow-assistant:abort', () => stop())
  handle('frontend-settings:mcp-status', () => {
    throw new Error('Fixture connection failed')
  })
})
