import { test, expect } from './fixtures'
import { connectScene } from './fixtures/canvas-scenes'
import { connectHandles } from './helpers'

test('connecting an output handle to a compatible input handle creates an edge', async ({
  page,
}) => {
  const { source, target } = await connectScene(page)
  await connectHandles(page, source, target)
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
})
