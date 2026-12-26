import { expect, type Page } from '@playwright/test'

export async function groupScene(page: Page, position = { x: -350, y: 150 }) {
  const input = {
    name: 'Value',
    type: 'int',
    max_connections: 1,
  }
  const workflow = {
    version: 1,
    registry: 'example',
    registries: {
      example: {
        'example::Source': { inputs: {}, outputs: { value: input } },
        'example::Stage': {
          inputs: { a: input, b: { ...input, name: 'Other' } },
          outputs: {},
        },
      },
    },
    workflow: {
      nodes: {
        0: {
          kind: 'registered',
          type: 'example::Source',
          position: { x: 0, y: 0 },
        },
        1: {
          kind: 'group',
          name: 'Lungs',
          position: { x: 450, y: 0 },
          inputs: { supplied: { node: 'first', port: 'a' } },
          outputs: {},
          workflow: {
            nodes: {
              0: {
                kind: 'registered',
                type: 'example::Stage',
                id: 'first',
                name: 'First stage',
                position: { x: 0, y: 0 },
              },
              1: {
                kind: 'registered',
                type: 'example::Stage',
                id: 'second',
                name: 'Second stage',
                position: { x: 450, y: 0 },
              },
              2: {
                kind: 'registered',
                type: 'example::Source',
                name: 'Internal source',
                position,
              },
            },
            edges: {},
          },
        },
      },
      edges: {
        0: {
          source: { node: '0', port: 'value' },
          target: { node: '1', port: 'supplied' },
        },
      },
    },
  }
  await page.getByTestId('import-graph-input').setInputFiles({
    name: 'groups.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(workflow)),
  })

  const group = page.getByRole('group', { name: 'Lungs', exact: true })
  await expect(group.locator('.svelte-flow__handle.target')).toHaveCount(1)
  return group
}
