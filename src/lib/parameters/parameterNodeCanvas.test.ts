import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Edge, Node } from '@xyflow/svelte'
import type { Argument, ParameterExposure } from '../types/nodeTypes'
import { groupPortKey, setGroupExposure } from '../graph/groupExposure'

let nodes: Node[] = []
let edges: Edge[] = []
let topContext: object | undefined
const checkpoint = vi.fn()
const clearConnectionCache = vi.fn()

vi.mock('../stores/nodes.svelte', () => ({
  getNodes: () => nodes,
  setNodes: (next: Node[]) => {
    nodes = next
  },
  getEdges: () => edges,
  setEdges: (next: Edge[]) => {
    edges = next
  },
}))
vi.mock('../stores/graphStack.svelte', () => ({
  graphHistoryState: { checkpoint: () => checkpoint() },
  graphStackState: {
    getTopContext: () => topContext,
    forwardsConfigurationInputs: () => false,
  },
}))
vi.mock('../graph/connectionsValidation', () => ({
  clearConnectionCache: () => clearConnectionCache(),
}))

const {
  checkParameterExposureChange,
  primitiveValueHandle,
  primitiveValueSource,
  saveSelectionValue,
  saveNodeConfiguration,
  setNodeParameterExposures,
  staleParameterEdges,
} = await import('./parameterNodeCanvas')

const refinements = ['Mesh', 'Refinements']
const exposure: ParameterExposure = {
  path: refinements,
  input_port_id: 'refinements',
  output_port_id: 'refinements_readback',
  type: 'unsigned int',
  input: true,
  output: true,
}

// Literal 2 -> parameter input of 1; parameter output of 1 -> node 3; 2 -> 3.
const inputEdge: Edge = {
  id: 'in',
  source: '2',
  sourceHandle: 'self',
  target: '1',
  targetHandle: 'refinements',
}
const outputEdge: Edge = {
  id: 'out',
  source: '1',
  sourceHandle: 'refinements_readback',
  target: '3',
  targetHandle: 'value',
}
const ordinaryEdge: Edge = {
  id: 'plain',
  source: '2',
  sourceHandle: 'self',
  target: '3',
  targetHandle: 'other',
}

describe('setNodeParameterExposures', () => {
  beforeEach(() => {
    nodes = [
      {
        id: '1',
        position: { x: 0, y: 0 },
        data: {
          value: 'poisson.prm',
          parameter_bindings: { exposures: [exposure] },
        },
      },
      { id: '2', position: { x: 0, y: 0 }, data: { value: 3 } },
    ]
    edges = [inputEdge, outputEdge, ordinaryEdge]
    checkpoint.mockReset()
    clearConnectionCache.mockReset()
  })

  it('writes the exposures to the node as one undoable edit', () => {
    setNodeParameterExposures('1', [exposure])

    expect(checkpoint).toHaveBeenCalledTimes(1)
    expect(clearConnectionCache).toHaveBeenCalledTimes(1)
    expect(nodes[0].data).toEqual({
      value: 'poisson.prm',
      parameter_bindings: { exposures: [exposure] },
    })
    expect(nodes[1].data).toEqual({ value: 3 })
    expect(edges).toEqual([inputEdge, outputEdge, ordinaryEdge])
  })

  it('removes the edges of a direction that is no longer exposed', () => {
    const inputOnly = { ...exposure, output: false }

    expect(staleParameterEdges('1', [inputOnly])).toEqual([outputEdge])

    setNodeParameterExposures('1', [inputOnly])

    expect(edges).toEqual([inputEdge, ordinaryEdge])
  })

  it('removes every edge of a parameter that is no longer exposed', () => {
    expect(staleParameterEdges('1', [])).toEqual([inputEdge, outputEdge])

    setNodeParameterExposures('1', [])

    expect(edges).toEqual([ordinaryEdge])
  })

  it('does nothing when the node is not in the current graph level', () => {
    const before = nodes

    setNodeParameterExposures('42', [])

    expect(nodes).toBe(before)
    expect(edges).toEqual([inputEdge, outputEdge, ordinaryEdge])
    expect(checkpoint).not.toHaveBeenCalled()
    expect(clearConnectionCache).not.toHaveBeenCalled()
  })

  it('requires removing a forwarded port from the parent interface first', () => {
    const node = setGroupExposure(
      {
        ...nodes[0],
        data: {
          ...nodes[0].data,
          parameter_bindings: { exposures: [exposure] },
        },
      },
      'refinements',
      'refinements',
      'inputs'
    )
    const moved = { ...exposure, path: ['Grid', 'Level'] }
    checkParameterExposureChange(node, [exposure], [moved])
    setNodeParameterExposures('1', [moved])
    expect(edges).toEqual([inputEdge, outputEdge, ordinaryEdge])
    expect(() => checkParameterExposureChange(node, [exposure], [])).toThrow(
      'Unexpose this port on the parent canvas first.'
    )
    expect(edges).toEqual([inputEdge, outputEdge, ordinaryEdge])
  })
})

it('checks all choices against each connected input before saving a selector', () => {
  const position = { x: 0, y: 0 }
  const offered = ['4', '5']
  const selector = {
    id: 'source',
    position,
    data: {
      selection_source: true,
      choices: offered,
      value: '5',
      arguments: [
        { name: 'method', type: 'selection', choices: ['first', 'second'] },
      ],
      outputs: [0],
    },
  }
  nodes = [
    selector,
    ...[['4', '5', '6'], offered].map((choices, i) => ({
      id: String(i),
      position,
      data: {
        inputs: [0],
        arguments: [{ name: 'method', type: 'selection', choices }],
      },
    })),
  ]
  edges = nodes.slice(1).map((target) => ({
    id: target.id,
    source: selector.id,
    sourceHandle: 'method',
    targetHandle: 'method',
    target: target.id,
  }))
  expect(() =>
    saveSelectionValue(selector, { choices: ['4', '6'], value: '4' })
  ).toThrow('incompatible')
  expect(nodes[0]).toBe(selector)
  saveSelectionValue(selector, { choices: ['5', '4'], value: '4' })
  expect(nodes[0].data).toEqual({
    ...selector.data,
    choices: ['5', '4'],
    value: '4',
  })
  expect(edges).toHaveLength(2)
})

it('removes only the selected file ports and keeps later wires connected to the same files', () => {
  const definition = {
    file_inputs: [{ id: 'first_input' }, { id: 'keep_input' }],
    file_outputs: [{ id: 'first_output' }, { id: 'keep_output' }],
    arguments: [
      {
        port_id: 'input-file-1',
        name: 'first input',
        type: 'orchestrator::file',
        connection_type: 'input',
      },
      {
        port_id: 'input-file-2',
        name: 'second input',
        type: 'orchestrator::file',
        connection_type: 'input',
      },
      {
        port_id: 'output-file-1',
        name: 'first output',
        type: 'orchestrator::file',
        connection_type: 'output',
      },
      {
        port_id: 'output-file-2',
        name: 'second output',
        type: 'orchestrator::file',
        connection_type: 'output',
      },
    ],
    inputs: [0, 1],
    outputs: [2, 3],
  }
  const position = { x: 0, y: 0 }
  nodes = [{ id: 'stage', position, data: definition }]
  edges = [
    {
      id: 'remove input',
      source: 'a',
      sourceHandle: 'self',
      target: 'stage',
      targetHandle: 'input-file-1',
    },
    {
      id: 'keep input',
      source: 'b',
      sourceHandle: 'self',
      target: 'stage',
      targetHandle: 'input-file-2',
    },
    {
      id: 'remove output',
      source: 'stage',
      sourceHandle: 'output-file-1',
      target: 'c',
      targetHandle: 'in',
    },
    {
      id: 'keep output',
      source: 'stage',
      sourceHandle: 'output-file-2',
      target: 'd',
      targetHandle: 'in',
    },
  ]
  saveNodeConfiguration(
    'stage',
    {},
    {
      file_inputs: [definition.file_inputs[1]],
      file_outputs: [definition.file_outputs[1]],
      arguments: [
        definition.arguments[0],
        definition.arguments[2],
      ] as Argument[],
      inputs: [0],
      outputs: [1],
    }
  )

  expect(edges).toHaveLength(2)
  expect(edges[0]).toMatchObject({ source: 'b', targetHandle: 'input-file-1' })
  expect(edges[1]).toMatchObject({ sourceHandle: 'output-file-1', target: 'd' })
})

it('requires disconnecting the aggregate input before replacing it with a named file', () => {
  const aggregate = {
    name: 'Input file',
    port_id: 'Input files',
    type: 'orchestrator::file',
    connection_type: 'input',
  }
  const firstFile = {
    ...aggregate,
    name: 'Input file 1 · mox.json',
    port_id: 'input-file-1',
  }
  const filePorts = {
    file_inputs: ['mox.json'],
    arguments: [firstFile] as Argument[],
    inputs: [0],
    outputs: [],
  }
  nodes = [
    {
      id: 'stage',
      position: { x: 0, y: 0 },
      data: { arguments: [aggregate], inputs: [0], outputs: [] },
    },
  ]
  const edge = {
    id: 'feed',
    source: 'file',
    target: 'stage',
    targetHandle: 'Input files',
  }
  edges = [edge]
  expect(() => saveNodeConfiguration('stage', {}, filePorts)).toThrow(
    'Disconnect or unexpose'
  )
  expect(edges).toEqual([edge])
  edges = []
  saveNodeConfiguration('stage', {}, filePorts)
  expect(nodes[0].data.file_inputs).toEqual(['mox.json'])
})

it('keeps connected files bound to their paths when two ordered inputs swap positions', () => {
  const paths = ['mox.json', 'large.json']
  const definition = (files: string[]) => ({
    file_inputs: files,
    arguments: files.map((name, i) => ({
      name,
      port_id: `input-file-${i + 1}`,
      type: 'orchestrator::file',
      connection_type: 'input',
    })) as Argument[],
    inputs: [0, 1],
    outputs: [],
  })
  nodes = [{ id: 'stage', position: { x: 0, y: 0 }, data: definition(paths) }]
  edges = paths.map((source, i) => ({
    id: source,
    source,
    target: 'stage',
    sourceHandle: 'self',
    targetHandle: `input-file-${i + 1}`,
  }))
  saveNodeConfiguration('stage', {}, definition([...paths].reverse()))
  expect(
    edges.map(({ source, targetHandle }) => [source, targetHandle])
  ).toEqual([
    ['mox.json', 'input-file-2'],
    ['large.json', 'input-file-1'],
  ])
})

describe('primitive value source', () => {
  // An int primitive whose `value` input is its first input; node 2 feeds it.
  const primitive: Node = {
    id: '1',
    position: { x: 0, y: 0 },
    data: {
      type: 'int',
      node_type: 'primitive',
      arguments: [
        { name: 'self', type: 'int', connection_type: 'output' },
        {
          name: 'value',
          type: 'int',
          connection_type: 'input',
          configuration_path: ['value'],
        },
      ],
      inputs: [1],
      outputs: [0],
    },
  }
  const source: Node = {
    id: '2',
    position: { x: 0, y: 0 },
    data: {
      type: 'int',
      name: 'Refinement',
      arguments: [],
      inputs: [],
      outputs: [-1],
    },
  }
  const valueEdge: Edge = {
    id: 'value',
    source: '2',
    sourceHandle: 'self',
    target: '1',
    targetHandle: 'value',
  }

  beforeEach(() => {
    nodes = [primitive, source]
    edges = []
    topContext = undefined
  })

  it('finds the input bound to the value leaf of a primitive only', () => {
    expect(primitiveValueHandle(primitive.data as never)).toBe('value')
    expect(
      primitiveValueHandle({
        ...primitive.data,
        node_type: 'function',
      } as never)
    ).toBeUndefined()
  })

  it('names the node connected to the value input', () => {
    edges = [valueEdge]
    expect(primitiveValueSource('1')).toEqual({
      handle: 'value',
      source: 'Refinement',
    })
  })

  it('reports nothing for an unconnected value input', () => {
    expect(primitiveValueSource('1')).toBeUndefined()
  })

  it('names the parent canvas for a value locked on an explicit group', () => {
    topContext = {
      explicitGroup: true,
      lockedGroupPorts: {
        [groupPortKey(primitive, 'value', 'inputs')]: 'external',
      },
    }
    expect(primitiveValueSource('1')).toEqual({
      handle: 'value',
      source: 'the parent canvas',
    })
  })
})
