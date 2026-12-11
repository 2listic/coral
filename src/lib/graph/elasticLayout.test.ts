import { Position, type Edge, type Node } from '@xyflow/svelte'
import { describe, expect, it } from 'vitest'
import { applyElasticLayout } from './elasticLayout'

const node = (id: string, width: number, height: number): Node => ({
  id,
  data: {},
  position: { x: 0, y: 0 },
  measured: { width, height },
})

describe('elastic layout', () => {
  it('places measured rectangles deterministically without intersections', async () => {
    const nodes = [
      node('in', 350, 230),
      node('upper', 180, 95),
      node('lower', 320, 260),
      node('out', 210, 150),
    ]
    const edges: Edge[] = [
      { id: 'a', source: 'in', sourceHandle: 'high', target: 'upper' },
      { id: 'b', source: 'in', sourceHandle: 'low', target: 'lower' },
      { id: 'c', source: 'upper', target: 'out' },
      { id: 'd', source: 'lower', target: 'out' },
      { id: 'missing', source: 'in', target: 'missing' },
    ]
    const bounds = new Map([
      [
        'in',
        {
          source: [
            {
              id: 'high',
              nodeId: 'in',
              type: 'source' as const,
              position: Position.Right,
              x: 346,
              y: 45,
              width: 8,
              height: 8,
            },
            {
              id: 'low',
              nodeId: 'in',
              type: 'source' as const,
              position: Position.Right,
              x: 346,
              y: 165,
              width: 8,
              height: 8,
            },
          ],
          target: null,
        },
      ],
    ])
    const originalEdges = structuredClone(edges)
    const layout = await applyElasticLayout(nodes, edges, bounds)
    expect(await applyElasticLayout(nodes, edges, bounds)).toEqual(layout)
    expect(edges).toEqual(originalEdges)
    for (const [index, a] of layout.entries()) {
      const { x, y } = a.position
      for (const b of layout.slice(0, index)) {
        expect(
          x >= b.position.x + b.measured!.width! ||
            y >= b.position.y + b.measured!.height! ||
            b.position.x >= x + a.measured!.width! ||
            b.position.y >= y + a.measured!.height!
        ).toBe(true)
      }
    }
  })
})
