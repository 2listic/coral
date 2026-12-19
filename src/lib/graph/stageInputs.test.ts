import { describe, expect, it, vi } from 'vitest'

// networkNode.ts loads the registry and nodes stores, which initialise electron-store.
vi.mock('../stores/registryStore.svelte', () => ({
  getRegistryBackend: () => ({ id: 'coral' }),
  getNodeData: vi.fn(),
  getNetworkNodeDefinition: vi.fn(),
  addNetworkNode: vi.fn(),
}))
vi.mock('../stores/nodes.svelte', () => ({
  setNodes: vi.fn(),
  setEdges: vi.fn(),
  updateLastNodeId: vi.fn(),
}))

import type { Edge, Node } from '@xyflow/svelte'
import {
  ConnectionType,
  NodeType,
  type StandardNodeDefinition,
  type SubGraphNodeDefinition,
} from '../types/nodeTypes'
import { getGroupExposure, setGroupExposure } from './groupExposure'
import {
  enterStageInputs,
  remapStageEdges,
  stageInterface,
} from './stageInputs'

const primitive = (id: string, name: string): Node =>
  ({
    id,
    type: NodeType.ELEMENTARY_CONSTRUCTOR,
    position: { x: 0, y: 0 },
    data: {
      type: 'double',
      node_type: NodeType.ELEMENTARY_CONSTRUCTOR,
      name,
      arguments: [
        {
          name: 'value',
          port_id: 'value',
          type: 'double',
          connection_type: ConnectionType.INPUT,
          configuration_path: ['value'],
        },
        {
          name: 'self',
          type: 'double',
          connection_type: ConnectionType.OUTPUT,
        },
      ],
      inputs: [0],
      outputs: [1],
    } as unknown as StandardNodeDefinition,
  }) as Node

const stage = (
  extra: Partial<SubGraphNodeDefinition> = {}
): SubGraphNodeDefinition =>
  ({
    type: 'coral::Stage',
    node_type: NodeType.NETWORK,
    name: 'Stage',
    arguments: [
      { name: 'mesh', type: 'std::string', connection_type: 'input' },
    ],
    inputs: [0],
    outputs: [],
    value: { workflow: { nodes: {}, edges: {} } },
    ...extra,
  }) as unknown as SubGraphNodeDefinition

const edge = (target: string, targetHandle: string): Edge =>
  ({
    id: `e-${targetHandle}`,
    source: 'src',
    sourceHandle: 'output-0',
    target,
    targetHandle,
  }) as Edge

describe('stage inputs', () => {
  it('adds one input per marked child input, named after the child node', () => {
    const nodes = [
      setGroupExposure(primitive('1', 'Time step'), 'input-0', 'mark'),
      setGroupExposure(primitive('2', 'Time step'), 'input-0', 'mark'),
      primitive('3', 'Unmarked'),
    ]

    const result = stageInterface(stage(), nodes, [])

    expect(result.stage_inputs).toEqual({
      'Time step': { node: '1', port: 'value' },
      'Time step_2': { node: '2', port: 'value' },
    })
    expect(result.inputs).toEqual([0, 1, 2])
    expect(
      result.arguments.map(({ name, port_id, type, connection_type }) => ({
        name,
        port_id,
        type,
        connection_type,
      }))
    ).toEqual([
      {
        name: 'mesh',
        port_id: undefined,
        type: 'std::string',
        connection_type: 'input',
      },
      {
        name: 'Time step',
        port_id: 'Time step',
        type: 'double',
        connection_type: 'input',
      },
      {
        name: 'Time step_2',
        port_id: 'Time step_2',
        type: 'double',
        connection_type: 'input',
      },
    ])
  })

  it('keeps the label of an endpoint and drops inputs no longer marked or connected inside', () => {
    const before = stage({
      arguments: [
        { name: 'mesh', type: 'std::string', connection_type: 'input' },
        { name: 'dt', port_id: 'dt', type: 'double', connection_type: 'input' },
        {
          name: 'old',
          port_id: 'old',
          type: 'double',
          connection_type: 'input',
        },
      ] as SubGraphNodeDefinition['arguments'],
      inputs: [0, 1, 2],
      stage_inputs: {
        dt: { node: '2', port: 'value' },
        old: { node: '1', port: 'value' },
      },
    })
    const nodes = [
      setGroupExposure(primitive('1', 'First'), 'input-0', 'mark'),
      setGroupExposure(primitive('2', 'Second'), 'input-0', 'mark'),
    ]
    // Connected inside the stage, node 1's value can no longer be a stage input.
    const inside = [
      {
        id: 'inside',
        source: '2',
        sourceHandle: 'output-0',
        target: '1',
        targetHandle: 'input-0',
      } as Edge,
    ]

    const result = stageInterface(before, nodes, inside)

    expect(result.stage_inputs).toEqual({ dt: { node: '2', port: 'value' } })
    expect(result.arguments.map(({ name }) => name)).toEqual(['mesh', 'dt'])
    expect(result.inputs).toEqual([0, 1])
  })

  it('moves parent edges to the renumbered inputs and refuses to drop a connected one', () => {
    const before = stage({
      arguments: [
        { name: 'mesh', type: 'std::string', connection_type: 'input' },
        { name: 'a', port_id: 'a', type: 'double', connection_type: 'input' },
        { name: 'b', port_id: 'b', type: 'double', connection_type: 'input' },
      ] as SubGraphNodeDefinition['arguments'],
      inputs: [0, 1, 2],
      stage_inputs: {
        a: { node: '1', port: 'value' },
        b: { node: '2', port: 'value' },
      },
    })
    const withoutA = {
      arguments: [before.arguments[0], before.arguments[2]],
      inputs: [0, 1],
      stage_inputs: { b: { node: '2', port: 'value' } },
    }

    const edges = remapStageEdges(
      [edge('S', 'input-0'), edge('S', 'input-2'), edge('other', 'input-2')],
      'S',
      before,
      withoutA
    )
    expect(edges.map((item) => item.targetHandle)).toEqual([
      'input-0',
      'input-1',
      'input-2',
    ])

    expect(() =>
      remapStageEdges([edge('S', 'input-1')], 'S', before, withoutA)
    ).toThrow('Restore the stage input a')
  })

  it('marks the saved inputs on entry and locks those connected on the parent', () => {
    const owner = {
      id: 'S',
      position: { x: 0, y: 0 },
      data: stage({
        arguments: [
          { name: 'mesh', type: 'std::string', connection_type: 'input' },
          { name: 'a', port_id: 'a', type: 'double', connection_type: 'input' },
          { name: 'b', port_id: 'b', type: 'double', connection_type: 'input' },
        ] as SubGraphNodeDefinition['arguments'],
        inputs: [0, 1, 2],
        stage_inputs: {
          a: { node: '1', port: 'value' },
          b: { node: '2', port: 'value' },
        },
      }),
    } as unknown as Node

    const { nodes, locked } = enterStageInputs(
      [primitive('1', 'First'), primitive('2', 'Second')],
      owner,
      [edge('S', 'input-2')]
    )

    expect(nodes.map((node) => getGroupExposure(node, 'input-0'))).toEqual([
      'a',
      'b',
    ])
    expect(Object.values(locked)).toEqual([
      { direction: 'inputs', port: 'b', reserved: 1 },
    ])
  })
})
