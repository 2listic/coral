import { beforeEach, expect, it } from 'vitest'
import { openWorkflow, saveWorkflow } from '../../../protocol/workflow.mjs'
import { createCanvasNode, createCustomEdge } from '../graph/canvasNodeUtils'
import { importGraphFromProtocol } from '../graph/graphParser'
import {
  getGroupExposure,
  groupPortLock,
  setGroupExposure,
} from '../graph/groupExposure'
import { createNetworkNodeDefinition } from '../graph/networkNode'
import { createOverloadNodeDefinition } from '../registry/overloadResolution'
import {
  ConnectionType,
  NodeType,
  Type,
  TypeField,
  type Network,
  type SubGraphNodeDefinition,
} from '../types/nodeTypes'
import {
  enterSubnetwork,
  loadParentGraph,
  renameCurrentSubnetwork,
  snapshotRootWorkflow,
} from './graphNavigation.svelte'
import { graphStackState } from './graphStack.svelte'
import {
  getEdgesSnapshot,
  getNodesSnapshot,
  setEdges,
  setNodes,
} from './nodes.svelte'
import {
  getStoredNetworkNodes,
  setNetworkNodes,
  setServiceRegistry,
} from './registryStore.svelte'

const input = {
  connection_type: ConnectionType.INPUT,
  name: 'levels',
  type: Type.INT,
  port_id: 'n',
}
const registry = {
  __backend: { id: 'coral' },
  int: {
    type: 'int',
    node_type: NodeType.ELEMENTARY_CONSTRUCTOR,
    arguments: [
      {
        ...input,
        name: 'value',
        port_id: 'value',
        configuration_path: ['value'],
      },
    ],
    inputs: [0],
    outputs: [-1],
    value: '0',
  },
  sink: {
    type: 'sink',
    node_type: NodeType.VOID_FUNCTION,
    arguments: [input],
    inputs: [0],
    outputs: [],
  },
}
const header = {
  backend: { id: 'coral' },
  version: 1,
  author: '',
  date_time_utc: '',
}
function nativeGroup(): SubGraphNodeDefinition {
  return {
    type: TypeField.CORAL_NETWORK,
    node_type: NodeType.NETWORK,
    name: 'Sub',
    arguments: [],
    inputs: [],
    outputs: [],
    value: {
      ...header,
      workflow: {
        nodes: {
          0: { type: 'int', value: '3' },
          7: { type: 'sink', stable_id: 'setting' },
        },
        edges: {},
      },
    },
  }
}
function importNative(group = nativeGroup(), target_input = 1) {
  return importGraphFromProtocol({
    ...header,
    workflow: {
      nodes: { 0: { type: 'int', value: '5' }, 1: group, 2: { type: 'sink' } },
      edges: {
        0: { source: 0, source_output: 0, target: 1, target_input },
        1: { source: 1, source_output: 0, target: 2, target_input: 0 },
      },
    },
  })
}
const position = { x: 0, y: 0 }
beforeEach(() => {
  graphStackState.reset()
  setNodes([])
  setEdges([])
  setServiceRegistry(registry)
})

it('locks native bindings and remaps surviving edges identically on save and Back', async () => {
  expect((await importNative()).invalidEdges).toEqual([])
  await enterSubnetwork('1')
  const [literal, sink] = getNodesSnapshot()
  const locks = graphStackState.getTopContext()?.lockedGroupPorts
  expect(groupPortLock(locks, sink, 'n', 'inputs')?.port).toBe(
    '["setting","n"]'
  )
  expect(groupPortLock(locks, literal, 'self', 'outputs')?.port).toBe(
    '["0","self"]'
  )
  expect(groupPortLock(locks, literal, 'value', 'inputs')).toBeUndefined()
  expect(getGroupExposure(literal, 'value', 'inputs')).toBe('["0","value"]')
  setNodes([setGroupExposure(literal, 'value', undefined, 'inputs'), sink])
  const saved = saveWorkflow(snapshotRootWorkflow(), registry)
  await loadParentGraph()
  expect(graphStackState.canGoBack).toBe(false)
  expect(getEdgesSnapshot()).toHaveLength(2)
  expect(
    getEdgesSnapshot().find((edge) => edge.target === '1')?.targetHandle
  ).toBe('["setting","n"]')
  expect(saveWorkflow(snapshotRootWorkflow(), registry).workflow).toEqual(
    saved.workflow
  )
  const { network } = openWorkflow(saved, registry, true)
  expect(
    (await importGraphFromProtocol(network as Network)).invalidEdges
  ).toEqual([])
  expect(saveWorkflow(snapshotRootWorkflow(), registry).workflow).toEqual(
    saved.workflow
  )
  await enterSubnetwork('1')
  expect(
    getGroupExposure(getNodesSnapshot()[0], 'value', 'inputs')
  ).toBeUndefined()
})

it('keeps declared positions when the active registry adds a free value input', async () => {
  const group = nativeGroup()
  group.arguments = [input]
  group.inputs = [0]
  expect((await importNative(group, 0)).invalidEdges).toEqual([])
  expect(getNodesSnapshot()[1].data.group_bindings).toMatchObject({
    inputs: [
      { node: 'setting', port: 'n' },
      { node: '0', port: 'value' },
    ],
  })
  await enterSubnetwork('1')
  await loadParentGraph()
  expect(
    getEdgesSnapshot().find((edge) => edge.target === '1')?.targetHandle
  ).toBe('["setting","n"]')
})

it('refuses to drop an externally connected mark during a snapshot or Back', async () => {
  await importNative()
  await enterSubnetwork('1')
  setNodes([])
  expect(() => snapshotRootWorkflow()).toThrow(/Restore the exposed port/)
  await loadParentGraph()
  expect(graphStackState.canGoBack).toBe(true)
  expect(graphStackState.getParentContext()?.current.edges).toHaveLength(2)
})

it('normalizes palette networks and keeps edits local to each instance', async () => {
  await setNetworkNodes({
    Sub: { ...nativeGroup(), stable_id: 'prior-instance' },
  })
  const [template] = getStoredNetworkNodes()
  expect(template.group_bindings?.inputs).toHaveLength(2)
  const a = createCanvasNode(template, position)
  const b = createCanvasNode(template, position)
  expect(a.data.stable_id).toBeUndefined()
  expect(a.data.value).not.toBe(b.data.value)
  setNodes([a, b])
  await enterSubnetwork(a.id)
  await renameCurrentSubnetwork('Edited')
  setNodes([])
  await loadParentGraph()
  expect(getNodesSnapshot().map((node) => node.data)).toMatchObject([
    {
      name: 'Edited',
      group_bindings: { inputs: [], outputs: [] },
      value: { workflow: { nodes: {} } },
    },
    { name: 'Sub', group_bindings: template.group_bindings },
  ])
  expect(getStoredNetworkNodes()[0]).toEqual(template)
  await enterSubnetwork(b.id)
  expect(getNodesSnapshot()).toHaveLength(2)
})

it('keeps a group edge to a family with a matching variant', async () => {
  const space = {
    type: 'Space',
    node_type: NodeType.EMPTY_CONSTRUCTOR,
    arguments: [],
    inputs: [],
    outputs: [-1],
    output_type: 'SpaceView<2>',
  }
  setServiceRegistry({ ...registry, Space: space })
  const fieldCandidate = (dim: number) => ({
    type: `field<${dim}>`,
    output_type: `Field<${dim}>`,
    arguments: [
      {
        connection_type: ConnectionType.INPUT,
        name: 'space',
        type: `SpaceView<${dim}>` as Type,
      },
    ],
    inputs: [0],
    outputs: [-1],
    node_type: NodeType.FUNCTION,
    operation: 'field',
  })
  const sub = createCanvasNode(
    createNetworkNodeDefinition('Sub', [createCanvasNode(space, position)], []),
    position
  )
  const family = createCanvasNode(
    createOverloadNodeDefinition([fieldCandidate(1), fieldCandidate(2)]),
    position
  )
  const edge = createCustomEdge({
    source: sub.id,
    sourceHandle: (sub.data as SubGraphNodeDefinition).group_ports!.outputs[0],
    target: family.id,
    targetHandle: 'space',
  })
  setNodes([sub, family])
  setEdges([edge])
  await enterSubnetwork(sub.id)
  expect(graphStackState.canGoBack).toBe(true)
  await loadParentGraph()
  expect(graphStackState.canGoBack).toBe(false)
  expect(getEdgesSnapshot()).toEqual([edge])
})

it('resolves a nested native group against its delegated registry', async () => {
  const stage = {
    ...nativeGroup(),
    type: 'network::coral',
    value: { ...header, workflow: { nodes: { 0: nativeGroup() }, edges: {} } },
  }
  setServiceRegistry({
    __backend: { id: 'parent' },
    [stage.type]: { ...stage, value: { registry } },
  })
  const { invalidEdges } = await importGraphFromProtocol({
    ...header,
    backend: { id: 'parent' },
    workflow: { nodes: { 0: stage }, edges: {} },
  })
  expect(invalidEdges).toEqual([])
  await enterSubnetwork('0')
  expect(getNodesSnapshot()[0].data.group_bindings).toEqual({
    inputs: [
      { node: '0', port: 'value' },
      { node: 'setting', port: 'n' },
    ],
    outputs: [{ node: '0', port: 'self' }],
  })
  await enterSubnetwork('0')
  expect(getGroupExposure(getNodesSnapshot()[0], 'value', 'inputs')).toBe(
    '["0","value"]'
  )
  await loadParentGraph()
  await loadParentGraph()
  expect(graphStackState.canGoBack).toBe(false)
})
