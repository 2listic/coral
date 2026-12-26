/**
 * Protocol-level utilities for subnetwork (network node) definitions.
 * Converts a canvas subgraph into a SubGraphNodeDefinition for the registry,
 * and computes the boundary handle maps used when collapsing or expanding subgraphs.
 *
 * Canvas-level operations (explode, collapse, flatten) live in networkNodeCanvas.ts.
 */

import type { Node, Edge } from '@xyflow/svelte'
import {
  type Argument,
  type Ports,
  type GroupBindings,
  NodeType,
  type NodeDefinitions,
  type StandardNodeDefinition,
  TypeField,
  type SubGraphNodeDefinition,
  type GroupPortDirection,
} from '../types/nodeTypes'
import { groupPortKey } from './groupExposure'
import { parseGraphToProtocol } from './graphParser'
import { getRegistryBackend } from '../stores/registryStore.svelte'
import { edgeHandle, port } from './handleIds'
import {
  parameterExposureArgument,
  parameterPortId,
  parameterExposureForHandle,
  parameterInputExposures,
  parameterOutputExposures,
} from '../parameters/parameterPorts'
import { lowerOverloadFamilies } from '../registry/overloadResolution'

type ChildHandle = { nodeId: string; handleId: string }
export type HandleMaps = {
  internalHandleToNetworkInput: Record<string, string>
  internalHandleToNetworkOutput: Record<string, string>
  networkInputToInternalHandle: Record<string, ChildHandle>
  networkOutputToInternalHandle: Record<string, ChildHandle>
}
export type BoundaryAnalysis = HandleMaps & {
  inputs: Ports
  outputs: Ports
  group_bindings: GroupBindings
}
export type GroupExposure = Map<string, string>

export function isShareableGroupOutput(
  data: NodeDefinitions,
  handle: string,
  used: number
): boolean {
  if (parameterExposureForHandle(data, handle, 'output')) return true

  const argument = port(data, 'outputs', handle)
  const limit = argument?.max_connections
  return argument !== undefined && (limit == null || used < limit)
}

/** Resolve each bound child by its stable node identity. The endpoint already names its handle. */
export function internalGroupHandles(
  nodes: Node[],
  definition: SubGraphNodeDefinition
) {
  return (['inputs', 'outputs'] as const).map((direction) => {
    const endpoints: Record<string, { nodeId: string; handleId: string }> =
      Object.create(null)
    for (const [port, endpoint] of Object.entries(
      definition.group_bindings?.[direction] ?? {}
    )) {
      const node = nodes.find(
        ({ id, data }) => (data.stable_id ?? id) === endpoint.node
      )
      if (node) endpoints[port] = { nodeId: node.id, handleId: endpoint.port }
    }
    return endpoints
  })
}

/**
 * Creates a new network node definition from the provided graph by identifying free (unconnected)
 * inputs and outputs and encapsulating the entire graph structure.
 *
 * @param {string} name - The custom name for the network node
 * @param {Node[]} currentNodes - Array of nodes (must be snapshots, not reactive)
 * @param {Edge[]} currentEdges - Array of edges (must be snapshots, not reactive)
 * @returns {SubGraphNodeDefinition} A complete network node definition ready to be added to the networkNodes store
 */
export const createNetworkNodeDefinition = (
  name: string,
  currentNodes: Node[],
  currentEdges: Edge[],
  exposed?: GroupExposure
): SubGraphNodeDefinition => {
  const value = parseGraphToProtocol(currentNodes, currentEdges)
  const backendId = getRegistryBackend()?.id
  if (backendId) value.backend = { id: backendId }
  const definition: SubGraphNodeDefinition = {
    type: TypeField.CORAL_NETWORK,
    type_matching: currentNodes.find((node) => node.data.type_matching)?.data
      .type_matching as StandardNodeDefinition['type_matching'],
    node_type: NodeType.NETWORK,
    name,
    ...groupInterface(currentNodes, currentEdges, exposed),
    value,
    is_valid: true,
  }
  return definition
}

/** Native imports expose the free boundary once. Canvas edits pass explicit marks. */
export function groupInterface(
  currentNodes: Node[],
  currentEdges: Edge[],
  exposed?: GroupExposure
) {
  const { inputs, outputs, group_bindings } = analyzeNetworkBoundary(
    currentNodes,
    currentEdges,
    exposed
  )
  return { inputs, outputs, group_bindings }
}

/** Build the exposed maps by stable child ID and port, independently per side. */
export const analyzeNetworkBoundary = (
  currentNodes: Node[],
  currentEdges: Edge[],
  exposed?: GroupExposure
): BoundaryAnalysis => {
  const inputs: Ports = Object.create(null)
  const outputs: Ports = Object.create(null)
  const group_bindings: GroupBindings = {
    inputs: Object.create(null),
    outputs: Object.create(null),
  }
  const internalHandleToNetworkInput: Record<string, string> =
    Object.create(null)
  const internalHandleToNetworkOutput: Record<string, string> =
    Object.create(null)
  const networkInputToInternalHandle: Record<string, ChildHandle> =
    Object.create(null)
  const networkOutputToInternalHandle: Record<string, ChildHandle> =
    Object.create(null)
  const sorted = [...lowerOverloadFamilies(currentNodes, currentEdges)].sort(
    (a, b) => parseInt(a.id) - parseInt(b.id)
  )
  for (const node of sorted) {
    const data = node.data as NodeDefinitions
    const standard = data as StandardNodeDefinition
    const parameters = new Map<string, string>()
    function expose(
      direction: GroupPortDirection,
      handle: string,
      argument: Argument,
      parameterPath?: string[]
    ) {
      const key = groupPortKey(node, handle, direction)
      if (exposed && !exposed.has(key)) return
      const input = direction === 'inputs'
      const used = currentEdges.filter((e) =>
        input
          ? e.target === node.id && e.targetHandle === handle
          : e.source === node.id && edgeHandle(e, 'source') === handle
      ).length
      if (used && (input || !exposed)) return
      if (!input && !isShareableGroupOutput(data, handle, used)) return
      const endpoint = { node: data.stable_id ?? node.id, port: handle }
      const id = exposed?.get(key) || JSON.stringify([endpoint.node, handle])
      const ports = input ? inputs : outputs
      if (Object.hasOwn(ports, id))
        throw new Error('Duplicate group port: ' + id)
      const copy = { ...argument }
      delete copy.passthrough_input
      if (copy.bases) copy.bases = [...copy.bases]
      if (copy.configuration_path)
        copy.configuration_path = [...copy.configuration_path]
      if (copy.choices) copy.choices = [...copy.choices]
      if (!input) {
        if (standard.selection_source && standard.choices)
          copy.choices = [...standard.choices]
        if (used && copy.max_connections != null) copy.max_connections -= used
        const source = parameterPath
          ? parameters.get(JSON.stringify(parameterPath))
          : argument.passthrough_input !== undefined
            ? internalHandleToNetworkInput[
                groupPortKey(node, argument.passthrough_input, 'inputs')
              ]
            : undefined
        if (source !== undefined) copy.passthrough_input = source
      } else if (parameterPath)
        parameters.set(JSON.stringify(parameterPath), id)
      ports[id] = copy
      group_bindings[direction][id] = endpoint
      const outward = input
        ? internalHandleToNetworkInput
        : internalHandleToNetworkOutput
      const inward = input
        ? networkInputToInternalHandle
        : networkOutputToInternalHandle
      outward[key] = id
      inward[id] = { nodeId: node.id, handleId: handle }
    }
    for (const [id, p] of Object.entries(data.inputs)) expose('inputs', id, p)
    for (const exposure of parameterInputExposures(standard))
      expose(
        'inputs',
        parameterPortId(exposure, 'input'),
        parameterExposureArgument(exposure),
        exposure.path
      )
    for (const [id, p] of Object.entries(data.outputs)) expose('outputs', id, p)
    for (const exposure of parameterOutputExposures(standard))
      expose(
        'outputs',
        parameterPortId(exposure, 'output'),
        parameterExposureArgument(exposure),
        exposure.path
      )
  }
  return {
    inputs,
    outputs,
    group_bindings,
    internalHandleToNetworkInput,
    internalHandleToNetworkOutput,
    networkInputToInternalHandle,
    networkOutputToInternalHandle,
  }
}
