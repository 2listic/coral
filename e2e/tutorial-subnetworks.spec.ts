import { groupScene } from './fixtures/group-scene'
import { test, expect } from './fixtures'
import { tutorial } from './tutorials/capture'

test('exposes only declared group ports and preserves the parent edge while editing', async ({
  page,
}) => {
  test.skip(!process.env.CORAL_TUTORIAL_DIR, 'Video tutorial recording only')
  const clip = tutorial('expose-port')
  await clip.pinNodesPanel(page)
  const group = await groupScene(page, { x: 0, y: 245 })
  const open = group.getByTitle('Open subnetwork')
  await clip.step(page, 'Open the group.', { target: open })
  await open.click()
  const first = page.getByRole('group', { name: 'First stage', exact: true })
  const wired = first.getByRole('button', { name: 'Exposed port a, int' })
  await expect(wired).toHaveAttribute('title', /parent canvas/)
  await wired.dblclick()
  await expect(wired).toBeVisible()

  const free = first.locator('[data-handleid="b"]')
  await expect(free).toHaveClass(/group-port-internal/)
  await clip.step(page, 'Double-click an unconnected port to expose it.', {
    target: free,
  })
  await free.dblclick()
  await expect(free).toHaveClass(/group-port-exposed/)
  const back = page.getByRole('button', { name: 'Back', exact: true })
  await clip.step(page, 'The port turns green. Click Back.', { target: back })
  await back.click()
  await expect(group.locator('.svelte-flow__handle.target')).toHaveCount(2)
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
  await clip.step(page, 'The port is available on the group node.', {
    target: group,
  })
  await open.click()
  await expect(free).toHaveClass(/group-port-exposed/)
  await clip.step(page, 'Double-click again to remove the exposure.', {
    target: free,
  })
  await free.dblclick()
  await expect(free).toHaveClass(/group-port-internal/)
  await free.dblclick()
  const internalSource = page.getByRole('group', {
    name: 'Internal source',
    exact: true,
  })
  await clip.connectPorts(
    page,
    'Drag from the internal source to connect the port inside the group.',
    internalSource.locator('.svelte-flow__handle.source'),
    free
  )
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
  await expect(free).toHaveClass(/group-port-internal/)
  await expect(free).toHaveAttribute('title', /no remaining capacity/)
  await clip.step(page, 'The connected input has no capacity left to expose.', {
    target: free,
  })
  await free.dblclick()
  await expect(free).toHaveClass(/group-port-internal/)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(group.locator('.svelte-flow__handle.target')).toHaveCount(1)
  await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
  await clip.finish()
})
