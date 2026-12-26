import { test, expect } from '@playwright/test'
import { typedWorkflow } from './fixtures/manual-authoring'
import { tutorial } from './tutorials/capture'

test('builds a typed workflow from an empty canvas and reopens it', async ({}, info) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const {
    app,
    page,
    canvas,
    nodes,
    edges,
    tile,
    input,
    output,
    saveAndReopen,
  } = await typedWorkflow(info)
  try {
    const clip = tutorial('build-typed-workflow')
    await clip.dragNodeToCanvas(page, 'Place an integer value.', tile('int'), {
      x: 0.18,
      y: 0.24,
    })
    await clip.dragNodeToCanvas(
      page,
      'Place another integer value.',
      tile('int'),
      { x: 0.64, y: 0.42 }
    )
    await clip.dragNodeToCanvas(
      page,
      'Add a string to compare its output type.',
      tile('std::string'),
      { x: 0.18, y: 0.62 }
    )
    await expect(nodes).toHaveCount(3)
    await clip.frameNodes(canvas, nodes.nth(0), nodes.nth(1), nodes.nth(2))
    await clip.connectPorts(
      page,
      'Try connecting the string to the integer input.',
      output(2),
      input
    )
    await expect(edges).toHaveCount(0)
    await clip.connectPorts(
      page,
      'Use the compatible integer output instead.',
      output(0),
      input
    )
    await expect(edges).toHaveCount(1)
    await saveAndReopen()
    await clip.step(
      page,
      'The saved workflow reopens with its typed connection.'
    )
    await clip.finish()
  } finally {
    await app.close()
  }
})
