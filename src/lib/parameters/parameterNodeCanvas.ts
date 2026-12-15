import { instanceFileName } from '../../../protocol/dynamicPorts.mjs'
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
  ParameterFileMetadata,
  RunCondition,
  StandardNodeDefinition,
} from '../types/nodeTypes'
import { getEdges, getNodes, setEdges, setNodes } from '../stores/nodes.svelte'
import { graphHistoryState, graphStackState } from '../stores/graphStack.svelte'
import type { SelectionValue } from './selectionValue'
import {
  acceptsSelection,
  createCustomEdge,
  selectionDomain,
} from '../graph/canvasNodeUtils'
import { clearConnectionCache } from '../graph/connectionsValidation'
import {
  getGroupExposure,
  groupPortKey,
  instanceFilePort,
  instanceFilePortKey,
  setGroupExposure,
} from '../graph/groupExposure'
import {
  edgeHandle,
  parameterHandle,
  parameterHandlePath,
} from '../graph/handleIds'
import { portId } from '../graph/networkNode'
import { elementaryValueConfiguration } from './primitiveConfiguration'
import {
  findParameterExposure,
  parameterExposureForHandle,
} from './parameterPorts'

/** Whether this configuration input is visible on the delegated stage. */
export function isForwardedConfigurationInput(
  node: Node,
  handle: string
): boolean {
  return (
    graphStackState.forwardsConfigurationInputs() &&
    !!parameterExposureForHandle(
      node.data as StandardNodeDefinition,
      handle,
      'input'
    ) &&
    !getEdges().some(
      (edge) => edge.target === node.id && edge.targetHandle === handle
    )
  )
}

export function primitiveInputReadOnly(id: string): boolean {
  const handle = parameterHandle('input', ['value'])
  if (
    getEdges().some(
      (edge) => edge.target === id && edge.targetHandle === handle
    )
  )
    return true
  const node = getNodes().find((item) => item.id === id)
  if (!node) return false
  const context = graphStackState.getTopContext()
  return (
    isForwardedConfigurationInput(node, handle) ||
    Boolean(
      context?.explicitGroup &&
        (context.lockedGroupPorts?.[groupPortKey(node, handle)] ||
          getGroupExposure(node, handle) !== undefined)
    )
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
  exposures: ParameterExposure[]
): Edge[] => getEdges().filter((edge) => isStale(edge, nodeId, exposures))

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
  setEdges(getEdges().filter((edge) => !isStale(edge, nodeId, exposures)))
  clearConnectionCache()
}

/** Check an edited domain against each existing consumer or producer. */
export function checkSelectionConnections(
  node: Node,
  handle: string,
  choices: string[]
): void {
  const output =
    handle.startsWith('output-') || handle.startsWith('parameter-output-')
  const previous = selectionDomain(node.data as NodeDefinitions, handle)
  const compatible = (other: string[] | undefined) =>
    other &&
    (output
      ? acceptsSelection(choices, other)
      : acceptsSelection(other, choices))
  const side = output ? 'source' : 'target'
  const peer = output ? 'target' : 'source'
  for (const edge of getEdges()) {
    if (edge[side] !== node.id || edgeHandle(edge, side) !== handle) continue
    const target = getNodes().find((item) => item.id === edge[peer])
    if (
      !target ||
      !compatible(
        selectionDomain(target.data as NodeDefinitions, edgeHandle(edge, peer))
      )
    )
      throw new Error('These choices are incompatible with a connected port.')
  }
  if (
    graphStackState.getTopContext()?.lockedGroupPorts?.[
      groupPortKey(node, handle)
    ] &&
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
  checkSelectionConnections(node, 'output-0', selection.choices)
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
      const handle = `${direction.slice(0, -1)}-${index}`
      return [portId(data, direction, handle), handle] as const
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
      graphStackState.getTopContext()?.lockedGroupPorts?.[
        groupPortKey(node, handle)
      ]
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
            getGroupExposure(next, handle) !== undefined ||
            getEdges().some(
              (edge) =>
                edge[side] === nodeId && edgeHandle(edge, side) === handle
            )
          )
            throw new Error(
              'Disconnect or unexpose the aggregate file port before replacing it with individual files.'
            )
        }
        if (!replacement && getGroupExposure(next, handle) !== undefined)
          next = setGroupExposure(next, handle, undefined)
        if (replacement !== handle) changes.set(handle, replacement)
      }
    }
    next = { ...next, data: { ...next.data, ...filePorts } }
  }

  graphHistoryState.checkpoint()
  setNodes(getNodes().map((node) => (node.id === nodeId ? next : node)))
  if (changes.size || exposures) {
    setEdges(
      getEdges().flatMap((edge) => {
        if (exposures && isStale(edge, nodeId, exposures)) return []
        const source = edgeHandle(edge, 'source')
        const target = edgeHandle(edge, 'target')
        const sourceHandle =
          edge.source === nodeId && changes.has(source)
            ? changes.get(source)
            : source
        const targetHandle =
          edge.target === nodeId && changes.has(target)
            ? changes.get(target)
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

/**
 * Marks a node as a parameter file with no exposed parameters, as one
 * undoable graph edit. Does nothing when the node is not in the current
 * graph level.
 *
 * @param nodeId - Id of the string literal node naming the file.
 * @returns {void}
 */
export const markParameterFile = (nodeId: string): void =>
  replaceParameterFile(nodeId, { exposures: [] })

/**
 * Removes a node's parameter-file marker, and the edges attached to its
 * parameter handles, as one undoable graph edit. Does nothing when the node
 * is not in the current graph level. `staleParameterEdges(nodeId, [])` lists
 * the edges this removes.
 *
 * @param nodeId - Id of the parameter-file node.
 * @returns {void}
 */
export const unmarkParameterFile = (nodeId: string): void =>
  replaceParameterFile(nodeId, undefined)

// ── Private helpers ──

/** Writes or removes a node's `parameter_file` and drops the edges left without a handle. */
const replaceParameterFile = (
  nodeId: string,
  parameterFile: ParameterFileMetadata | undefined
): void => {
  if (!getNodes().some((node) => node.id === nodeId)) return
  graphHistoryState.checkpoint()
  setNodes(
    getNodes().map((node) => {
      if (node.id !== nodeId) return node
      const { parameter_file: _previous, ...data } = node.data
      return {
        ...node,
        data: parameterFile ? { ...data, parameter_file: parameterFile } : data,
      }
    })
  )
  const exposures = parameterFile?.exposures ?? []
  setEdges(getEdges().filter((edge) => !isStale(edge, nodeId, exposures)))
  // Cached connection checks may refer to handles that came or went.
  clearConnectionCache()
}

const isStale = (
  edge: Edge,
  nodeId: string,
  exposures: ParameterExposure[]
): boolean => {
  const target =
    edge.target === nodeId ? parameterHandlePath(edge.targetHandle) : null
  if (target?.direction === 'input') {
    return !findParameterExposure(exposures, target.path)?.input
  }
  const source =
    edge.source === nodeId ? parameterHandlePath(edge.sourceHandle) : null
  if (source?.direction === 'output') {
    return !findParameterExposure(exposures, source.path)?.output
  }
  return false
}
