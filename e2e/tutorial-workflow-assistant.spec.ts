import { expect, test } from '@playwright/test'
import { assistantScene } from './fixtures/workflow-assistant'
import { tutorial } from './tutorials/capture'

test('Pi proposes a canvas edit and the dashboard only shows an explicitly placed assistant', async ({}, info) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const { assistant, settings, page, draft, propose, apply, close } =
    await assistantScene(info)
  try {
    const clip = tutorial('configure-pi-and-review')
    const profile = settings.getByRole('region', { name: 'Pi profile' })
    await profile.scrollIntoViewIfNeeded()
    await expect(profile).toBeInViewport({ ratio: 0.95 })
    await clip.step(
      page,
      'Verify the Pi profile and model. This example uses a test provider.',
      { target: profile }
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
    await page.getByTitle('Layout', { exact: true }).click()
    await page.getByRole('button', { name: 'Horizontal', exact: true }).click()
    await expect(
      page.getByText('Horizontal graph layout updated')
    ).toBeVisible()
    const canvas = page.getByTestId('flow-canvas')
    const nodes = canvas.locator('.svelte-flow__node')
    await clip.frameNodes(canvas, nodes.first(), nodes.last())
    await clip.step(page, 'The approved stage appears in the graph.', {
      target: node,
    })
    await clip.finish()
  } finally {
    await close()
  }
})
