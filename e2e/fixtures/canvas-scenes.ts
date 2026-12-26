import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect } from '../fixtures'

const emptyGraph = resolve('e2e/fixtures/empty-graph.json')
const twoNodes = resolve('e2e/fixtures/two-nodes-no-edges.json')

export async function addNodeScene(page: Page) {
  await page.getByTestId('import-graph-input').setInputFiles(emptyGraph)
  const nodes = page.locator('.svelte-flow__node')
  const tile = page.getByTestId('sidebar-node').first()
  await expect(nodes).toHaveCount(0)
  await expect(tile).toBeVisible()
  return { nodes, tile }
}

export async function connectScene(
  page: Page,
  targetPosition?: { x: number; y: number }
) {
  const input = page.getByTestId('import-graph-input')
  if (targetPosition) {
    const graph = JSON.parse(readFileSync(twoNodes, 'utf8'))
    graph.workflow.nodes['3'].position = targetPosition
    await input.setInputFiles({
      name: 'two-nodes-no-edges.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(graph)),
    })
  } else {
    await input.setInputFiles(twoNodes)
  }
  const nodes = page.locator('.svelte-flow__node')
  await expect(nodes).toHaveCount(2)
  return {
    nodes,
    source: nodes.first().locator('.svelte-flow__handle-right'),
    target: nodes.last().locator('.svelte-flow__handle-left').first(),
  }
}
