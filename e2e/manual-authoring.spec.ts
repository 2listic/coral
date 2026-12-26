import { test, expect } from '@playwright/test'
import { typedWorkflow } from './fixtures/manual-authoring'
import { simulateDragToCanvas, connectHandles } from './helpers'

test('builds a typed workflow from an empty canvas and reopens it', async ({}, info) => {
  const { app, page, nodes, edges, tile, input, output, saveAndReopen } =
    await typedWorkflow(info)
  try {
    await simulateDragToCanvas(page, tile('int'), { x: 0.18, y: 0.24 })
    await simulateDragToCanvas(page, tile('int'), { x: 0.64, y: 0.42 })
    await simulateDragToCanvas(page, tile('std::string'), { x: 0.18, y: 0.62 })
    await expect(nodes).toHaveCount(3)
    await connectHandles(page, output(2), input)
    await expect(edges).toHaveCount(0)
    await connectHandles(page, output(0), input)
    await expect(edges).toHaveCount(1)
    await saveAndReopen()
  } finally {
    await app.close()
  }
})
