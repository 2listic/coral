import { test } from '@playwright/test'
import { assistantScene } from './fixtures/workflow-assistant'
import { tutorial } from './tutorials/capture'

test('Pi proposes a canvas edit and the dashboard only shows an explicitly placed assistant', async ({}, info) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const { assistant, settings, page, draft, propose, apply, close } =
    await assistantScene(info)
  try {
    const clip = tutorial('configure-pi-and-review')
    await clip.step(
      page,
      'Verify the Pi profile and model. This example uses a test provider.',
      {
        target: settings.getByRole('region', { name: 'Pi profile' }),
      }
    )
    await draft()
    await propose()
    await clip.step(
      page,
      'Review the proposed node and connection before applying them.',
      {
        target: assistant.getByRole('button', { name: 'Apply to workflow' }),
      }
    )
    const node = await apply()
    await clip.step(page, 'The approved stage appears in the graph.', {
      target: node,
    })
    await clip.finish()
  } finally {
    await close()
  }
})
