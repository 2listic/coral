import { test } from '@playwright/test'
import { mcpSetup } from './fixtures/mcp-settings'
import { tutorial } from './tutorials/capture'

test('one MCP endpoint starts by default, serves graph and backend tools and remembers opt-out', async ({}, info) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const { launch, initialSettings } = await mcpSetup(info)
  const app = await launch()
  try {
    const { settings, copyConfiguration } = await initialSettings(app)
    const clip = tutorial('connect-desktop-mcp')
    await clip.step(
      await app.firstWindow(),
      'Check that Enable MCP is selected in Frontend Settings.',
      {
        target: settings.getByRole('checkbox', { name: 'Enable MCP' }),
      }
    )
    await copyConfiguration()
    await clip.step(
      await app.firstWindow(),
      'Copy the configuration to your local client. Keep its credentials private.',
      {
        target: settings.getByRole('button', {
          name: 'Copy Codex configuration',
        }),
      }
    )
    await clip.finish()
  } finally {
    await app.close()
  }
})
