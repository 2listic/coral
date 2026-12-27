import { _electron as electron, expect, test } from '@playwright/test'

test('a fresh desktop discovers the bundled Node orchestrator', async ({}, info) => {
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('userdata'),
      XDG_CONFIG_HOME: info.outputPath('config'),
      XDG_STATE_HOME: info.outputPath('state'),
    },
  })
  try {
    const page = await app.firstWindow()
    const command = await page.evaluate(async () => {
      const { configuration } = await window.electron.frontendSettings.get()
      return configuration['Backend command'].value
    })
    expect(command).toBe('builtin:node')
    const reply = await page.evaluate(() =>
      window.electron.workflow.exchange({ version: 1, operation: 'describe' })
    )
    expect(reply).toMatchObject({
      result: { __backend: { id: 'orchestrator' } },
    })
  } finally {
    await app.close()
  }
})
