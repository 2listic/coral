import { expect, test } from './fixtures'

test('finds and centers matches on the current canvas without moving nodes', async ({
  page,
}) => {
  const definition = {
    kind: 'registered',
    type: 'example::SearchType',
  }
  const workflow = {
    version: 1,
    registry: 'example',
    registries: {
      example: { 'example::SearchType': { inputs: {}, outputs: {} } },
    },
    workflow: {
      nodes: {
        0: { ...definition, name: 'Alpha source', position: { x: 0, y: 0 } },
        1: {
          ...definition,
          name: 'Alpha target',
          position: { x: 1700, y: 450 },
        },
        2: {
          kind: 'group',
          name: 'Nested search',
          position: { x: 800, y: 650 },
          inputs: {},
          outputs: {},
          workflow: {
            nodes: {
              0: {
                ...definition,
                name: 'Alpha child',
                position: { x: 0, y: 0 },
              },
            },
            edges: {},
          },
        },
      },
      edges: {},
    },
  }
  await page.getByTestId('import-graph-input').setInputFiles({
    name: 'search-workflow.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workflow)),
  })

  const canvas = page.getByTestId('flow-canvas')
  const nodes = canvas.locator('.svelte-flow__node')
  const node = (label: string) =>
    canvas.getByRole('group', { name: label, exact: true })
  const search = page.getByRole('searchbox', { name: 'Find canvas nodes' })
  const status = page
    .getByRole('search', { name: 'Canvas search' })
    .getByRole('status')
  const positions = () =>
    nodes.evaluateAll((elements) =>
      elements.map((element) => (element as HTMLElement).style.transform)
    )
  const assertCentered = async (label: string) => {
    await expect
      .poll(async () => {
        const [viewport, match] = await Promise.all([
          canvas.boundingBox(),
          node(label).boundingBox(),
        ])
        if (!viewport || !match) return Infinity
        return Math.max(
          Math.abs(match.x + match.width / 2 - viewport.x - viewport.width / 2),
          Math.abs(
            match.y + match.height / 2 - viewport.y - viewport.height / 2
          )
        )
      })
      .toBeLessThan(4)
  }

  await expect(nodes).toHaveCount(3)
  const initialPositions = await positions()
  await page.keyboard.press('ControlOrMeta+f')
  await expect(search).toBeFocused()
  const runTable = page
    .getByRole('table')
    .filter({ hasText: 'No jobs submitted' })
  const tableBounds = (await runTable.boundingBox())!
  const searchBounds = (await search.boundingBox())!
  expect(searchBounds.y).toBeGreaterThan(tableBounds.y + tableBounds.height)
  expect(searchBounds.y - tableBounds.y - tableBounds.height).toBeLessThan(20)
  await search.fill('aLpHa')
  await expect(status).toHaveText(/1 of 2.*Alpha source/)
  await assertCentered('Alpha source')
  await search.press('Enter')
  await expect(status).toHaveText(/2 of 2.*Alpha target/)
  await assertCentered('Alpha target')
  await search.press('Shift+Enter')
  await assertCentered('Alpha source')
  await search.press('Shift+Enter')
  await assertCentered('Alpha target')
  expect(await positions()).toEqual(initialPositions)

  await search.fill('searchtype')
  await expect(status).toHaveText(/1 of 2/)
  await search.fill('absent')
  await expect(status).toHaveText('No matching nodes')
  await search.fill('nested')
  await assertCentered('Nested search')
  await search.press('Escape')
  await expect(search).toHaveCount(0)

  await node('Nested search').getByTitle('Open subnetwork').click()
  await expect(nodes).toHaveCount(1)
  await page.keyboard.press('ControlOrMeta+f')
  await search.fill('alpha')
  await expect(status).toHaveText(/1 of 1.*Alpha child/)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(search).toHaveCount(0)
})
