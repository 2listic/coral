import { instanceFileName } from '../../../protocol/dynamicPorts.mjs'
import {
  PRIMITIVE_NODE_TYPES,
  PRIMITIVE_VALUE_PATH,
} from '../../../protocol/registry.mjs'
/**
 * Canvas edits for a node's configuration values and parameter ports.
 *
 * Handle ids, port types and exposure lookups live in parameterPorts.ts.
 */

import type { ParameterTree } from '../types/parameterTypes'
import type { Edge, Node } from '@xyflow/svelte'
import type {
  GroupPortDirection,
  InstanceFilePort,
  NodeDefinitions,
  ParameterExposure,
  RunCondition,
  StandardNodeDefinition,
  SubGraphNodeDefinition,
} from '../types/nodeTypes'
import { getEdges, getNodes, setEdges, setNodes } from '../stores/nodes.svelte'
import {
  graphHistoryState,
  graphStackState,
  type GraphContext,
} from '../stores/graphStack.svelte'
import type { SelectionValue } from './selectionValue'
import {
  acceptsSelection,
  createCustomEdge,
  returnNodeName,
  selectionDomain,
} from '../graph/canvasNodeUtils'
import { clearConnectionCache } from '../graph/connectionsValidation'
import {
  getGroupExposure,
  groupPortLock,
  instanceFilePort,
  instanceFilePortKey,
  setGroupExposure,
} from '../graph/groupExposure'
import { edgeHandle, portName } from '../graph/handleIds'
import { elementaryValueConfiguration } from './primitiveConfiguration'
import {
  configurationInputPath,
  findParameterExposure,
  nodeParameterExposures,
  parameterPortId,
} from './parameterPorts'

/**
 * Returns the handle of a primitive's `value` input.
 * @param data - Node definition.
 * @returns The named input whose argument is bound to the `value` leaf, or undefined when the node is not a primitive or has no such input.
 */
export function primitiveValueHandle(
  data: NodeDefinitions
): string | undefined {
  if (!PRIMITIVE_NODE_TYPES.includes(data.node_type)) return undefined
  const index = data.inputs.findIndex((_, i) => {
    const path = configurationInputPath(data, portName(data, 'inputs', i))
    return (
      path?.length === PRIMITIVE_VALUE_PATH.length &&
      path.every((key, k) => key === PRIMITIVE_VALUE_PATH[k])
    )
  })
  return index === -1 ? undefined : portName(data, 'inputs', index)
}

/**
 * Returns what feeds a primitive's `value` input on the current graph level.
 * @param id - Id of the primitive or group node.
 * @param exposedHandle - Group input forwarding the primitive's value.
 * @returns The input handle and its source label, or undefined when the literal is free.
 */
export function primitiveValueSource(
  id: string,
  exposedHandle?: string
): { handle: string; source: string } | undefined {
  const node = getNodes().find((item) => item.id === id)
  const handle =
    exposedHandle ??
    (node && primitiveValueHandle(node.data as NodeDefinitions))
  if (!node || !handle) return undefined
  const source = valueSource(
    node,
    handle,
    getNodes(),
    getEdges(),
    graphStackState.getTopContext(),
    0
  )
  return source === undefined ? undefined : { handle, source }
}

// An exposure reserves a port, but only a wire overrides its stored value.
function valueSource(
  node: Node,
  handle: string,
  nodes: Node[],
  edges: Edge[],
  context: GraphContext | undefined,
  depth: number
): string | undefined {
  const edge = edges.find(
    (item) => item.target === node.id && edgeHandle(item, 'target') === handle
  )
  if (edge) {
    const source = nodes.find((item) => item.id === edge.source)
    return source ? returnNodeName(source.data as NodeDefinitions) : edge.source
  }
  if (!context?.explicitGroup && !context?.forwardsConfigurationInputs) return
  const port = getGroupExposure(node, handle, 'inputs')
  if (
    port === undefined &&
    !groupPortLock(context.lockedGroupPorts, node, handle, 'inputs')
  )
    return
  if (!context.explicitGroup || !context.parentNodeId)
    return 'the parent canvas'
  const parent = graphStackState.getParentContext(depth + 1)
  const owner = parent?.current.nodes.find(
    (item) => item.id === context.parentNodeId
  )
  if (!parent || !owner || port === undefined) return
  const index = (
    owner.data as SubGraphNodeDefinition
  ).group_ports?.inputs.indexOf(port)
  if (index === undefined || index < 0) return
  return valueSource(
    owner,
    port,
    parent.current.nodes,
    parent.current.edges,
    parent,
    depth + 1
  )
}

/**
 * Returns the edges attached to parameter handles of a node that the given
 * exposures would no longer provide.
 *
 * @param nodeId    - Id of the node.
 * @param exposures - The exposures the node would have.
 * @returns The edges that would be left without a handle.
 */
export const staleParameterEdges = (
  nodeId: string,
  exposures: ParameterExposure[],
  edges = getEdges()
): Edge[] => {
  const node = getNodes().find((item) => item.id === nodeId)
  if (!node) return []
  const previous = nodeParameterExposures(node.data as NodeDefinitions)
  const removed = (direction: 'input' | 'output') => {
    const ids = new Set(
      previous
        .filter((entry) => entry[direction])
        .map((entry) => parameterPortId(entry, direction))
    )
    for (const entry of exposures)
      if (entry[direction]) ids.delete(parameterPortId(entry, direction))
    return ids
  }
  const inputs = removed('input')
  const outputs = removed('output')
  return edges.filter(
    (edge) =>
      (edge.target === nodeId && inputs.has(edgeHandle(edge, 'target'))) ||
      (edge.source === nodeId && outputs.has(edgeHandle(edge, 'source')))
  )
}

type ParameterScope = GraphContext['current'] &
  Pick<GraphContext, 'lockedGroupPorts'>

function currentParameterScope() {
  return {
    nodes: getNodes(),
    edges: getEdges(),
    lockedGroupPorts: graphStackState.getTopContext()?.lockedGroupPorts,
  }
}

/** Check mutations that would change the meaning of an existing handle. */
export function checkParameterExposureChange(
  node: Node,
  previous: ParameterExposure[],
  next: ParameterExposure[],
  scope = currentParameterScope()
) {
  for (const before of previous) {
    for (const direction of ['input', 'output'] as const) {
      if (!before[direction]) continue
      const handle = parameterPortId(before, direction)
      const after = next.find(
        (item) => item[direction] && item[`${direction}_port_id`] === handle
      )
      const forwarded =
        getGroupExposure(
          node,
          handle,
          direction === 'input' ? 'inputs' : 'outputs'
        ) !== undefined
      if (!after?.[direction]) {
        if (forwarded)
          throw new Error('Unexpose this port on the parent canvas first.')
        continue
      }

      const side = direction === 'input' ? 'target' : 'source'
      const connected = scope.edges.some(
        (edge) => edge[side] === node.id && edgeHandle(edge, side) === handle
      )
      if (before.type !== after.type && (forwarded || connected))
        throw new Error(
          'Disconnect or unexpose the port before changing its type.'
        )
    }
  }
  for (const after of next) {
    if (after.type !== 'selection' || !after.choices) continue
    const before = findParameterExposure(previous, after.path)
    const sameDomain =
      before?.type === 'selection' &&
      before.choices?.length === after.choices.length &&
      before.choices.every((choice) => after.choices?.includes(choice))
    for (const direction of ['input', 'output'] as const) {
      if (after[direction] && (!sameDomain || !before?.[direction]))
        checkSelectionConnections(
          node,
          parameterPortId(after, direction),
          after.choices,
          scope,
          direction === 'output'
        )
    }
  }
}

/**
 * Replaces a node's parameter exposures in the nodes store and removes the
 * edges whose parameter handle disappears, as one undoable graph edit. Does
 * nothing when the node is not in the current graph level.
 *
 * @param nodeId    - Id of the node.
 * @param exposures - New exposures; pass a plain snapshot, not a reactive proxy.
 * @returns {void}
 */
export const setNodeParameterExposures = (
  nodeId: string,
  exposures: ParameterExposure[],
  storage:
    | 'parameter_bindings'
    | 'configuration_exposures' = 'parameter_bindings'
): void => {
  if (!getNodes().some((node) => node.id === nodeId)) return
  const stale = new Set(staleParameterEdges(nodeId, exposures))
  graphHistoryState.checkpoint()
  setNodes(
    getNodes().map((node) =>
      node.id === nodeId
        ? {
            ...node,
            data: {
              ...node.data,
              ...(storage === 'configuration_exposures' &&
                !node.data.configuration && {
                  configuration: elementaryValueConfiguration(
                    node.data as Parameters<
                      typeof elementaryValueConfiguration
                    >[0]
                  )?.configuration,
                }),
              [storage]: { exposures },
            },
          }
        : node
    )
  )
  setEdges(getEdges().filter((edge) => !stale.has(edge)))
  clearConnectionCache()
}

/** Check an edited domain against each existing consumer or producer. */
export function checkSelectionConnections(
  node: Node,
  handle: string,
  choices: string[],
  scope: ParameterScope = currentParameterScope(),
  output = true
): void {
  const previous = selectionDomain(
    node.data as NodeDefinitions,
    handle,
    output ? 'outputs' : 'inputs'
  )
  const compatible = (other: string[] | undefined) =>
    other &&
    (output
      ? acceptsSelection(choices, other)
      : acceptsSelection(other, choices))
  const side = output ? 'source' : 'target'
  const peer = output ? 'target' : 'source'
  for (const edge of scope.edges) {
    if (edge[side] !== node.id || edgeHandle(edge, side) !== handle) continue
    const other = scope.nodes.find((item) => item.id === edge[peer])
    if (
      !other ||
      !compatible(
        selectionDomain(
          other.data as NodeDefinitions,
          edgeHandle(edge, peer),
          output ? 'inputs' : 'outputs'
        )
      )
    )
      throw new Error(
        `These choices are incompatible with the connected "${other ? nodeName(other) : edge[peer]}". Disconnect it first.`
      )
  }
  if (
    (groupPortLock(
      scope.lockedGroupPorts,
      node,
      handle,
      output ? 'outputs' : 'inputs'
    ) ||
      getGroupExposure(node, handle, output ? 'outputs' : 'inputs') !==
        undefined) &&
    !compatible(previous)
  )
    throw new Error(
      'Disconnect the port on the parent canvas before changing its domain.'
    )
}

export function saveSelectionValue(
  node: Node,
  selection: SelectionValue
): void {
  checkSelectionConnections(
    node,
    portName(node.data as NodeDefinitions, 'outputs', 0),
    selection.choices
  )
  graphHistoryState.checkpoint()
  setNodes(
    getNodes().map((item) =>
      item.id === node.id
        ? { ...item, data: { ...item.data, ...selection } }
        : item
    )
  )
  clearConnectionCache()
}

type FilePortUpdate = Pick<
  StandardNodeDefinition,
  'file_inputs' | 'file_outputs' | 'arguments' | 'inputs' | 'outputs'
>

const fileHandles = (data: NodeDefinitions, direction: GroupPortDirection) =>
  new Map(
    data[direction].map((_, index) => {
      const handle = portName(data, direction, index)
      return [handle, handle] as const
    })
  )

export function filePortRemovalImpact(
  nodeId: string,
  direction: GroupPortDirection,
  file: InstanceFilePort
) {
  const node = getNodes().find((item) => item.id === nodeId)
  const data = node?.data as NodeDefinitions | undefined
  const handle =
    data &&
    [...fileHandles(data, direction)].find(([id]) => {
      const entry = instanceFilePort(data, direction, id)
      return (
        entry !== undefined &&
        (typeof entry !== 'string' &&
        entry.port_id &&
        typeof file !== 'string' &&
        file.port_id
          ? entry.port_id === file.port_id
          : instanceFileName(entry) === instanceFileName(file))
      )
    })?.[1]
  if (!node || !handle) return { locked: false, connections: 0 }
  const side = direction === 'inputs' ? 'target' : 'source'
  return {
    locked: Boolean(
      groupPortLock(
        graphStackState.getTopContext()?.lockedGroupPorts,
        node,
        handle,
        direction
      )
    ),
    connections: getEdges().filter(
      (edge) => edge[side] === nodeId && edgeHandle(edge, side) === handle
    ).length,
  }
}

export const saveNodeConfiguration = (
  nodeId: string,
  configuration: ParameterTree,
  filePorts?: FilePortUpdate,
  exposures?: ParameterExposure[],
  runWhen?: RunCondition | null
): void => {
  const previous = getNodes().find((node) => node.id === nodeId)
  if (!previous) return
  let next: Node = { ...previous, data: { ...previous.data, configuration } }
  if (runWhen === null) delete next.data.run_when
  else if (runWhen) next.data.run_when = runWhen
  if (exposures) next.data.configuration_exposures = { exposures }
  const changes = new Map<string, string | undefined>()
  if (filePorts) {
    const updated = { ...next.data, ...filePorts } as NodeDefinitions
    for (const direction of ['inputs', 'outputs'] as const) {
      const remaining = fileHandles(updated, direction)
      for (const [id, handle] of fileHandles(
        previous.data as NodeDefinitions,
        direction
      )) {
        let replacement = remaining.get(id)
        // Older documents assigned ordinal IDs. When such entries are edited
        // without explicit IDs, use their roles to retain the original wires.
        const old = instanceFilePort(
          previous.data as NodeDefinitions,
          direction,
          id
        )
        if (old !== undefined && (typeof old === 'string' || !old.port_id)) {
          replacement = [...remaining].find(([newId]) => {
            const entry = instanceFilePort(updated, direction, newId)
            return (
              entry !== undefined &&
              instanceFileName(entry) === instanceFileName(old)
            )
          })?.[1]
        }
        if (
          !replacement &&
          !instanceFilePortKey(
            previous.data as NodeDefinitions,
            direction,
            handle
          )
        ) {
          const side = direction === 'inputs' ? 'target' : 'source'
          if (
            getGroupExposure(next, handle, direction) !== undefined ||
            getEdges().some(
              (edge) =>
                edge[side] === nodeId && edgeHandle(edge, side) === handle
            )
          )
            throw new Error(
              'Disconnect or unexpose the aggregate file port before replacing it with individual files.'
            )
        }
        if (
          !replacement &&
          getGroupExposure(next, handle, direction) !== undefined
        )
          next = setGroupExposure(next, handle, undefined, direction)
        if (replacement !== handle) changes.set(direction + handle, replacement)
      }
    }
    next = { ...next, data: { ...next.data, ...filePorts } }
  }

  const stale = new Set(exposures ? staleParameterEdges(nodeId, exposures) : [])
  graphHistoryState.checkpoint()
  setNodes(getNodes().map((node) => (node.id === nodeId ? next : node)))
  if (changes.size || exposures) {
    setEdges(
      getEdges().flatMap((edge) => {
        if (stale.has(edge)) return []
        const source = edgeHandle(edge, 'source')
        const target = edgeHandle(edge, 'target')
        const sourceHandle =
          edge.source === nodeId && changes.has('outputs' + source)
            ? changes.get('outputs' + source)
            : source
        const targetHandle =
          edge.target === nodeId && changes.has('inputs' + target)
            ? changes.get('inputs' + target)
            : target
        if (sourceHandle === undefined || targetHandle === undefined) return []
        if (sourceHandle === source && targetHandle === target) return [edge]
        return [
          {
            ...edge,
            ...createCustomEdge({
              source: edge.source,
              target: edge.target,
              sourceHandle,
              targetHandle,
            }),
          },
        ]
      })
    )
  }
  if (filePorts || exposures) clearConnectionCache()
}

const nodeName = (node: Node): string =>
  String((node.data as { name?: string }).name ?? node.data.type)
