import { expect, it } from 'vitest'
import type { Node } from '@xyflow/svelte'
import { graphStackState } from '../stores/graphStack.svelte'
import { setEdges, setNodes } from '../stores/nodes.svelte'
import { fileConnections } from '../graph/fileConnections'
import type { NodeDefinitions } from '../types/nodeTypes'

it('resolves a parameter destination across the boundaries of two sibling groups', () => {
  const box = (id: string, data: Node['data']): Node => ({
    id,
    data,
    position: { x: 0, y: 0 },
  })
  const field = (value: string) => ({
    value,
    default_value: value,
    pattern_description: '[Anything]',
  })
  const generator = box('1', {
    stable_id: 'generator',

    inputs: {},
    outputs: { out: { name: 'Parameter file' } },
  })
  const file = {
    type: 'File',
    stable_id: 'file',
    configuration: { path: field('case.prm'), location: field('workdir') },
  }
  const producer = box('2', {
    outputs: { settings: { name: 'settings' } },
    inputs: {},
    group_bindings: {
      inputs: {},
      outputs: { settings: { node: 'generator', port: 'out' } },
    },
  })
  const destination = box('3', {
    group_bindings: {
      inputs: { receive: { node: 'file', port: 'Produced by' } },
      outputs: {},
    },
    value: { workflow: { nodes: { 0: file } } },
  })
  graphStackState.reset()
  try {
    setNodes([producer, destination])
    setEdges([
      {
        id: 'edge',
        source: '2',
        sourceHandle: 'settings',
        target: '3',
        targetHandle: 'receive',
      },
    ])
    graphStackState.syncCurrent()
    graphStackState.pushContext({
      label: 'Producer',
      originalName: null,
      parentNodeId: '2',
      current: { nodes: [], edges: [] },
      past: [],
      future: [],
    })
    setNodes([generator])
    setEdges([])
    expect(
      fileConnections('1', generator.data as NodeDefinitions, {
        inputs: ['template'],
        outputs: ['out'],
      })
    ).toEqual({
      inputs: { template: [] },
      outputs: { out: [{ type: 'File', configuration: file.configuration }] },
    })
  } finally {
    graphStackState.reset()
    setNodes([])
    setEdges([])
  }
})
