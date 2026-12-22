/**
 * Connection validation for the flow canvas.
 * Enforces that edges only form when source output type matches target input type.
 * Results are cached per connection key to avoid redundant type lookups during
 * rapid drag events.
 */

import type { Connection, Edge, Node } from '@xyflow/svelte'
import {
  getNodes,
  getNodesSnapshot,
  getEdgesSnapshot,
} from '../stores/nodes.svelte'
import {
  acceptsConnectionSource,
  acceptsSelection,
  selectionDomain,
  getInputTypeAndName,
  getOutputTypeAndName,
  resolveInputArgument,
  resolveOutputTypeCandidates,
} from './canvasNodeUtils'
import {
  ConnectionType,
  isOverloadNodeDefinition,
  isSubGraphNodeDefinition,
  isTypeCompatible,
  NodeType,
} from '../types/nodeTypes'
import type { NodeDefinitions } from '../types/nodeTypes'
import { edgeHandle, handleIdToIndex, parameterHandlePath } from './handleIds'
import {
  getNetworkNodeDefinition,
  getNodeData,
  isNodeInNetworkNodes,
} from '../stores/registryStore.svelte'
import { isSubnetworkParameterOutput } from './subnetworkParameterPorts'
import { resolveOverloadGraph } from '../registry/overloadResolution'
import {
  configurationInputPath,
  isConfigurationInput,
} from '../parameters/parameterPorts'
import { graphStackState } from '../stores/graphStack.svelte'
import { connectionPorts, groupPortLock, groupPortUses } from './groupExposure'
import { isShareableGroupOutput } from './networkNode'
import { groupOutputTypeCandidates } from './graphParser'

let connectionCache = new Map<string, boolean>()

const isValidConnection = (connection: Connection | Edge): boolean => {
  const locked = graphStackState.getTopContext()?.lockedGroupPorts
  if (
    locked &&
    connectionPorts(connection).some(([id, handle]) => {
      const node = getNodes().find((item) => item.id === id)
      const reservation = node && groupPortLock(locked, node, handle)
      return (
        node &&
        reservation &&
        !isShareableGroupOutput(
          node.data as NodeDefinitions,
          handle,
          reservation.reserved + groupPortUses(getEdgesSnapshot(), id, handle)
        )
      )
    })
  )
    return false
  // Create a cache key from the connection
  const cacheKey = `${connection.source}-${connection.sourceHandle}-${connection.target}-${connection.targetHandle}`
  // Return cached result if available
  if (connectionCache.has(cacheKey)) {
    console.log('cache hit')
    return connectionCache.get(cacheKey) as boolean
  }
  console.log('connection', connection)

  // Get the current nodes and edges
  const nodes = getNodesSnapshot() as Node<NodeDefinitions>[]
  const edges = getEdgesSnapshot() as Edge[]
  console.log('nodes', nodes)
  console.log('edges', edges)

  const targetNode = nodes.find((node) => node.id === connection.target)
  if (!targetNode) {
    connectionCache.set(cacheKey, false)
    return false
  }

  // Check if the source node value is valid
  const sourceNode = nodes.find((node) => node.id === connection.source)
  if (!sourceNode?.data.is_valid) {
    console.warn(`Source node ${connection.source} is not valid`)
    connectionCache.set(cacheKey, false)
    return false
  }

  // Resolve the expected input type and the source's output type
  const targetHandle = connection.targetHandle as string
  const sourceHandle = connection.sourceHandle as string
  if (
    edges.some(
      (edge) =>
        edge.source === connection.source &&
        edgeHandle(edge, 'source') === sourceHandle &&
        edge.target === connection.target &&
        edgeHandle(edge, 'target') === targetHandle
    ) ||
    exceedsPortLimit(edges, sourceNode, sourceHandle, 'source') ||
    exceedsPortLimit(edges, targetNode, targetHandle, 'target')
  ) {
    connectionCache.set(cacheKey, false)
    return false
  }
  const accepted = selectionDomain(targetNode.data, targetHandle)
  const offered = selectionDomain(sourceNode.data, sourceHandle)
  if (accepted && !acceptsSelection(offered, accepted)) return false
  const outputArgument =
    sourceNode.data.arguments?.[
      sourceNode.data.outputs?.[handleIdToIndex(sourceHandle)] ?? -1
    ]
  if (
    (outputArgument?.configuration_path &&
      configurationInputPath(targetNode.data, targetHandle) === undefined) ||
    !acceptsConnectionSource(
      { data: sourceNode.data, handle: sourceHandle },
      { data: targetNode.data, handle: targetHandle },
      () => isCanvasSubnetworkParameterOutput(sourceNode, sourceHandle)
    )
  ) {
    connectionCache.set(cacheKey, false)
    return false
  }

  if (
    isOverloadNodeDefinition(sourceNode.data) ||
    isOverloadNodeDefinition(targetNode.data)
  ) {
    const proposedEdge: Edge = {
      id: cacheKey,
      source: connection.source,
      sourceHandle: connection.sourceHandle as string,
      target: connection.target,
      targetHandle: connection.targetHandle as string,
    }
    const resolution = resolveOverloadGraph(nodes, [...edges, proposedEdge])
    const hasEmptyCandidates = Object.values(
      resolution.candidatesByNodeId
    ).some((candidates) => candidates.length === 0)
    const hasInvalidProposedEdge = resolution.edgeIssues.some(
      (issue) => issue.edge.id === cacheKey
    )
    const isValid = !hasEmptyCandidates && !hasInvalidProposedEdge
    connectionCache.set(cacheKey, isValid)
    return isValid
  }

  const expectedInputType = getInputTypeAndName(
    targetNode,
    targetHandle
  )?.connectionType
  const sourceTypes = canvasOutputTypeCandidates(
    sourceNode.id,
    sourceHandle,
    nodes,
    edges
  )
  const sourceType = sourceTypes[0]

  console.log(
    `Handle ${
      connection.targetHandle
    } expects ${expectedInputType?.toString()}, source provides ${sourceType?.toString()}`
  )
  const exact = isConfigurationInput(targetNode.data, targetHandle)
  const isValid =
    Boolean(accepted && offered) ||
    (offered && ['std::string', 'str'].includes(expectedInputType ?? '')) ||
    sourceTypes.some((type) =>
      exact
        ? type === expectedInputType
        : isTypeCompatible(
            type,
            expectedInputType,
            targetNode.data.type_matching
          )
    )
  console.log('connection is valid?', isValid)
  connectionCache.set(cacheKey, isValid) // Cache the result
  return isValid
}

const clearConnectionCache = () => connectionCache.clear()

/**
 * Resolves the concrete types available at a canvas output, following an
 * already-connected upstream edge for pass-through arguments.
 *
 * @param nodeId - ID of the node owning the output.
 * @param handleId - Output handle ID.
 * @param nodes - Current canvas nodes.
 * @param edges - Current canvas edges.
 * @param resolving - Outputs currently being resolved, used to stop cycles.
 * @returns Unique output types available at the handle.
 */
export const canvasOutputTypeCandidates = (
  nodeId: string,
  handleId: string,
  nodes: Node<NodeDefinitions>[],
  edges: Edge[],
  resolving = new Set<string>()
): string[] => {
  const node = nodes.find((candidate) => candidate.id === nodeId)
  if (!node) return []

  const parameter = parameterHandlePath(handleId)
  if (parameter?.direction === 'output') {
    const outputType = getOutputTypeAndName(node, handleId)?.connectionType
    return outputType ? [outputType] : []
  }

  const handleIndex = handleIdToIndex(handleId)
  if (Number.isNaN(handleIndex)) return []

  const outputIndex = node.data.outputs?.[handleIndex]
  if (outputIndex == null) return []

  const key = `${nodeId}:${handleIndex}`
  if (resolving.has(key)) {
    return resolveOutputTypeCandidates(node.data, handleIndex)
  }

  let upstreamTypes: string[] = []
  const argument =
    outputIndex === -1 ? null : node.data.arguments?.[outputIndex]
  if (argument?.connection_type === ConnectionType.PASSTHROUGH) {
    const inputIndex = node.data.inputs?.indexOf(outputIndex) ?? -1
    const upstream = edges.find(
      (edge) =>
        edge.target === nodeId &&
        edgeHandle(edge, 'target') === `input-${inputIndex}`
    )
    if (upstream) {
      upstreamTypes = canvasOutputTypeCandidates(
        upstream.source,
        edgeHandle(upstream, 'source'),
        nodes,
        edges,
        new Set(resolving).add(key)
      )
    }
  }

  return [
    ...new Set([
      ...resolveOutputTypeCandidates(node.data, handleIndex, upstreamTypes),
      ...groupOutputTypeCandidates(node.data, handleIndex),
    ]),
  ]
}

/** Whether a subnetwork's output on the canvas stands for a parameter output inside it. */
const isCanvasSubnetworkParameterOutput = (
  node: Node<NodeDefinitions>,
  handle: string
): boolean => {
  if (isSubGraphNodeDefinition(node.data) && node.data.group_bindings)
    return isSubnetworkParameterOutput(node.data, handle, getNodeData)
  // Reusable subnetwork content lives in the registry.
  const name = node.data.node_type === NodeType.NETWORK ? node.data.name : null
  if (!name || !isNodeInNetworkNodes(name)) return false
  return isSubnetworkParameterOutput(
    getNetworkNodeDefinition(name),
    handle,
    getNodeData
  )
}

const isTargetHandleConnected = (
  edges: Edge[],
  nodeId: string,
  handleId: string
): boolean =>
  edges.some((e) => e.target === nodeId && e.targetHandle === handleId)

/** Whether adding another edge would exceed a port's declared limit. */
const exceedsPortLimit = (
  edges: Edge[],
  node: Node<NodeDefinitions>,
  handle: string,
  direction: 'source' | 'target'
): boolean => {
  const index = handleIdToIndex(handle)
  const argument =
    direction === 'target'
      ? resolveInputArgument(node.data, index)
      : node.data.arguments?.[node.data.outputs?.[index] ?? -1]
  const limit =
    argument?.max_connections !== undefined
      ? argument.max_connections
      : direction === 'target'
        ? 1
        : null
  return (
    limit !== null &&
    edges.filter(
      (edge) =>
        edge[direction] === node.id && edgeHandle(edge, direction) === handle
    ).length >= limit
  )
}

export { isValidConnection, clearConnectionCache, isTargetHandleConnected }
