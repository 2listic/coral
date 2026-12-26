import { test } from './fixtures'
import { manualSnapshot } from './tutorials/manual-snapshot'
import { tutorial } from './tutorials/capture'
import { nodesPanel } from './fixtures/nodes-panel'

test('shows, pins and collapses the Nodes panel', async ({ page }) => {
  test.skip(
    !process.env.CORAL_TUTORIAL_DIR && !process.env.CORAL_MANUAL_CAPTURE,
    'Documentation capture only'
  )
  const clip = tutorial('nodes-panel')
  const { panel, pin, tile, reveal, pinOpen, collapse } = await nodesPanel(page)
  await clip.step(page, 'Move the pointer onto the left rail.', {
    target: tile,
  })
  await reveal()
  await clip.step(page, 'Click the menu icon to pin the Nodes panel.', {
    target: pin,
  })

  await pinOpen()
  await manualSnapshot(page, 'nodes-panel-pinned', panel)
  await clip.step(page, 'Click again to unpin, then move away.', {
    target: pin,
  })

  await collapse()
  await clip.step(page, 'The panel is collapsed.')
  await clip.finish()
})
