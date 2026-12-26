import { test } from './fixtures'
import { nodesPanel } from './fixtures/nodes-panel'

test('shows, pins and collapses the Nodes panel', async ({ page }) => {
  const panel = await nodesPanel(page)
  await panel.reveal()
  await panel.pinOpen()
  await panel.collapse()
})
