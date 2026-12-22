/**
 * Protocol-level utilities for subnetwork (network node) definitions.
 * Converts a canvas subgraph into a SubGraphNodeDefinition for the registry,
 * and computes the boundary handle maps used when collapsing or expanding subgraphs.
 *
 * Canvas-level operations (explode, collapse, flatten) live in networkNodeCanvas.ts.
 */

import type { Node, Edge } from '@xyflow/svelte'
import {
  ConnectionType,
  getBaseTypes,
  NodeType,
  type Type,
  type NodeDefinitions,
  type StandardNodeDefinition,
  TypeField,
  type SubGraphNodeDefinition,
  type GroupPortDirection,
} from '../types/nodeTypes'
import { parseGraphToProtocol } from './graphParser'
import { getRegistryBackend } from '../stores/registryStore.svelte'
import { edgeHandle, handleIdToIndex, parameterHandle } from './handleIds'
import {
  parameterExposureArgument,
  parameterInputExposures,
  parameterOutputExposures,
} from '../parameters/parameterPorts'
import { lowerOverloadFamilies } from '../registry/overloadResolution'

/**
 * Bidirectional handle maps for routing edges between an internal subgraph and
 * the network node that wraps it.
 *
 * - `internalHandleToNetworkInput`: `"nodeId::handleId"` → network input handle index
 * - `internalHandleToNetworkOutput`: `"nodeId::handleId"` → network output handle index
 * - `networkInputToInternalHandle`: network input handle index → internal node's target handle
 * - `networkOutputToInternalHandle`: network output handle index → internal node's source handle
 */
export type HandleMaps = {
  internalHandleToNetworkInput: Record<string, number>
  internalHandleToNetworkOutput: Record<string, number>
  networkInputToInternalHandle: Record<
    number,
    { nodeId: string; handleId: string }
  >
  networkOutputToInternalHandle: Record<
    number,
    { nodeId: string; handleId: string }
  >
}

/**
 * Full result of {@link analyzeNetworkBoundary}: the `arguments`, `inputs`, and `outputs`
 * arrays for the network node definition, plus the bidirectional {@link HandleMaps} needed
 * to rewire edges when collapsing or expanding subgraphs.
 */
export type BoundaryAnalysis = HandleMaps & {
  argumentsArray: StandardNodeDefinition['arguments']
  inputsArray: number[]
  outputsArray: number[]
}

export type GroupExposure = Map<string, string>

export function isShareableGroupOutput(
  data: NodeDefinitions,
  handle: string,
  used: number
): boolean {
  if (handle.startsWith('parameter-output-')) return true
  if (!handle.startsWith('output-')) return false
  const argument = data.outputs[handleIdToIndex(handle)]
  const limit = data.arguments[argument]?.max_connections
  return argument !== undefined && (limit == null || used < limit)
}

export function portId(
  data: NodeDefinitions,
  direction: GroupPortDirection,
  handle: string
): string | undefined {
  if (handle.startsWith(`parameter-${direction.slice(0, -1)}-`)) return handle
  const index = handleIdToIndex(handle)
  const argument = data[direction][index]
  if (argument === -1) return 'self'
  if (argument === undefined) return undefined
  const definition = data.arguments[argument]
  return (
    ('group_ports' in data
      ? data.group_ports?.[direction][index]
      : undefined) ??
    definition?.port_id ??
    definition?.name ??
    `arg-${argument}`
  )
}

export function internalGroupHandles(
  nodes: Node[],
  definition: SubGraphNodeDefinition
): HandleMaps['networkInputToInternalHandle'][] {
  return (['inputs', 'outputs'] as const).map((direction) => {
    const endpoints: HandleMaps['networkInputToInternalHandle'] = {}
    definition.group_bindings?.[direction].forEach((endpoint, index) => {
      const node = nodes.find(
        ({ id, data }) => (data.stable_id ?? id) === endpoint.node
      )
      if (!node) return
      const data = node.data as NodeDefinitions
      const handles = data[direction].map(
        (_, i) => `${direction.slice(0, -1)}-${i}`
      )
      const handle = endpoint.port.startsWith('parameter-')
        ? endpoint.port
        : handles.find(
            (candidate) => portId(data, direction, candidate) === endpoint.port
          )
      if (handle) endpoints[index] = { nodeId: node.id, handleId: handle }
    })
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
  const boundary = analyzeNetworkBoundary(currentNodes, currentEdges, exposed)
  const nodes = new Map(
    lowerOverloadFamilies(currentNodes, currentEdges).map((node) => [
      node.id,
      node,
    ])
  )
  const bindings = (
    direction: GroupPortDirection,
    handles: HandleMaps['networkInputToInternalHandle']
  ) =>
    Object.values(handles).map(({ nodeId, handleId }) => {
      const node = nodes.get(nodeId)!
      const data = node.data as NodeDefinitions
      const endpoint = {
        node: data.stable_id ?? nodeId,
        port: portId(data, direction, handleId)!,
      }
      return {
        id:
          exposed?.get(`${nodeId}::${handleId}`) ||
          JSON.stringify([endpoint.node, endpoint.port]),
        endpoint,
      }
    })
  const inputs = bindings('inputs', boundary.networkInputToInternalHandle)
  const outputs = bindings('outputs', boundary.networkOutputToInternalHandle)
  return {
    arguments: boundary.argumentsArray,
    inputs: boundary.inputsArray,
    outputs: boundary.outputsArray,
    group_bindings: {
      inputs: inputs.map(({ endpoint }) => endpoint),
      outputs: outputs.map(({ endpoint }) => endpoint),
    },
    group_ports: {
      inputs: inputs.map(({ id }) => id),
      outputs: outputs.map(({ id }) => id),
    },
  }
}

/**
 * Analyzes the boundary of a subgraph by identifying free (unconnected) inputs and outputs,
 * then builds the arguments, inputs, outputs arrays and handle-to-index maps needed to
 * represent the subgraph as a network node.
 *
 * @param {Node[]} currentNodes - Array of nodes in the subgraph (must be snapshots, not reactive)
 * @param {Edge[]} currentEdges - Array of edges in the subgraph (must be snapshots, not reactive)
 * @returns {BoundaryAnalysis} The arguments/inputs/outputs arrays and bidirectional handle maps
 * @throws {UnresolvedOverloadError} If an overload family has more or fewer than one variant left
 */
export const analyzeNetworkBoundary = (
  currentNodes: Node[],
  currentEdges: Edge[],
  exposed?: GroupExposure
): BoundaryAnalysis => {
  // Identify free inputs and outputs.
  // We'll collect them with their node ID for sorting
  interface FreeConnection {
    nodeId: string
    argument: StandardNodeDefinition['arguments'][number]
    isFreeInput: boolean
    isFreeOutput: boolean
    inputHandles: string[]
    outputHandles: string[]
  }

  const freeConnectionsMap: Record<string, FreeConnection> = {}

  const copyBoundaryArgument = (
    argument: StandardNodeDefinition['arguments'][number],
    connectionType: ConnectionType = argument.connection_type
  ): StandardNodeDefinition['arguments'][number] => {
    const bases = getBaseTypes(argument)
    return {
      connection_type: connectionType,
      ...(argument.choices && { choices: [...argument.choices] }),
      ...(argument.configuration_path && {
        configuration_path: [...argument.configuration_path],
      }),
      ...(argument.runtime_value && { runtime_value: true }),
      ...(argument.runtime_input && { runtime_input: true }),
      ...(argument.file_path !== undefined && {
        file_path: argument.file_path,
      }),
      name: argument.name,
      type: argument.type,
      ...(argument.min_connections !== undefined && {
        min_connections: argument.min_connections,
      }),
      ...(argument.max_connections !== undefined && {
        max_connections: argument.max_connections,
      }),
      ...(bases.length && { bases }),
    }
  }

  const registerFreeParameterPort = (
    nodeId: string,
    argument: StandardNodeDefinition['arguments'][number],
    handle: string,
    direction: 'input' | 'output'
  ) => {
    const key = `${nodeId}:parameter:${handle.slice(('parameter-' + direction + '-').length)}`
    const existing = freeConnectionsMap[key]
    if (existing) {
      if (direction === 'input') existing.isFreeInput = true
      else existing.isFreeOutput = true
      if (direction === 'input') existing.inputHandles.push(handle)
      else existing.outputHandles.push(handle)
      return
    }
    freeConnectionsMap[key] = {
      nodeId,
      argument: copyBoundaryArgument(argument),
      isFreeInput: direction === 'input',
      isFreeOutput: direction === 'output',
      inputHandles: direction === 'input' ? [handle] : [],
      outputHandles: direction === 'output' ? [handle] : [],
    }
  }

  // Sort nodes by numeric ID for deterministic ordering. Families are lowered
  // to their resolved variants, as in the subnetwork's value.
  const sortedNodes = [
    ...lowerOverloadFamilies(currentNodes, currentEdges),
  ].sort((a, b) => parseInt(a.id) - parseInt(b.id))

  for (const node of sortedNodes) {
    const nodeData = node.data as NodeDefinitions
    const visible = (handle: string) =>
      !exposed || exposed.has(`${node.id}::${handle}`)

    // Check for free inputs
    if (nodeData.inputs && Array.isArray(nodeData.inputs)) {
      nodeData.inputs.forEach((argIndex, inputIndex) => {
        const targetHandle = `input-${inputIndex}`
        const isConnected = currentEdges.some(
          (edge) =>
            edge.target === node.id && edge.targetHandle === targetHandle
        )

        if (
          !isConnected &&
          visible(targetHandle) &&
          nodeData.arguments &&
          nodeData.arguments[argIndex]
        ) {
          const arg = nodeData.arguments[argIndex]
          const key = `${node.id}:argument:${argIndex}`

          const existing = freeConnectionsMap[key]
          if (existing) {
            existing.isFreeInput = true
          } else {
            freeConnectionsMap[key] = {
              nodeId: node.id,
              argument: copyBoundaryArgument(arg),
              isFreeInput: true,
              isFreeOutput: false,
              inputHandles: [targetHandle],
              outputHandles: [],
            }
          }
          existing?.inputHandles.push(targetHandle)
        }
      })
    }

    // Check for free outputs
    if (nodeData.outputs && Array.isArray(nodeData.outputs)) {
      nodeData.outputs.forEach((argIndex, outputIndex) => {
        const sourceHandle = `output-${outputIndex}`
        const used = currentEdges.filter(
          (edge) =>
            edge.source === node.id &&
            edgeHandle(edge, 'source') === sourceHandle
        ).length
        if (
          visible(sourceHandle) &&
          (!used || exposed) &&
          isShareableGroupOutput(nodeData, sourceHandle, used)
        ) {
          // Handle SELF outputs (argIndex === -1)
          if (argIndex === -1) {
            const data = nodeData as StandardNodeDefinition
            const outputType = data.output_type ?? data.type
            const bases = getBaseTypes(data)
            const key = `${node.id}-self-${outputType}-${bases.join('|')}`
            freeConnectionsMap[key] = {
              nodeId: node.id,
              argument: {
                connection_type: ConnectionType.OUTPUT,
                name: 'self',
                type: outputType as Type,
                ...(bases.length && { bases }),
              },
              isFreeInput: false,
              isFreeOutput: true,
              inputHandles: [],
              outputHandles: [sourceHandle],
            }
          } else if (nodeData.arguments && nodeData.arguments[argIndex]) {
            // Handle regular outputs with arguments
            const declared = nodeData.arguments[argIndex]
            const arg =
              'selection_source' in nodeData &&
              nodeData.selection_source &&
              nodeData.choices
                ? { ...declared, choices: nodeData.choices }
                : declared
            const reduced = used > 0 && declared.max_connections != null
            const key = `${node.id}:argument:${argIndex}${reduced ? ':output' : ''}`

            const existing = freeConnectionsMap[key]
            if (existing) {
              existing.isFreeOutput = true
            } else {
              freeConnectionsMap[key] = {
                nodeId: node.id,
                argument: copyBoundaryArgument(
                  reduced
                    ? {
                        ...arg,
                        max_connections: declared.max_connections! - used,
                      }
                    : arg
                ),
                isFreeInput: false,
                isFreeOutput: true,
                inputHandles: [],
                outputHandles: [sourceHandle],
              }
            }
            existing?.outputHandles.push(sourceHandle)
          }
        }
      })
    }

    // Parameter ports are frontend-only, but a free one must still become a
    // normal subgraph boundary port. The stable path handle is retained in
    // the internal mapping so entering/exiting a subgraph preserves edges.
    const standardData = nodeData as StandardNodeDefinition
    for (const exposure of parameterInputExposures(standardData)) {
      const handle = parameterHandle('input', exposure.path)
      const isConnected = currentEdges.some(
        (edge) => edge.target === node.id && edge.targetHandle === handle
      )
      if (!isConnected && visible(handle)) {
        registerFreeParameterPort(
          node.id,
          parameterExposureArgument(exposure),
          handle,
          'input'
        )
      }
    }
    for (const exposure of parameterOutputExposures(standardData)) {
      const handle = parameterHandle('output', exposure.path)
      const isConnected = currentEdges.some(
        (edge) => edge.source === node.id && edge.sourceHandle === handle
      )
      if (visible(handle) && (!isConnected || exposed)) {
        registerFreeParameterPort(
          node.id,
          parameterExposureArgument(exposure),
          handle,
          'output'
        )
      }
    }
  }

  // Build the arguments array.
  // Sort by node ID, then process to determine final connection_type
  const sortedFreeConnections = Object.values(freeConnectionsMap).sort(
    (a, b) => parseInt(a.nodeId) - parseInt(b.nodeId)
  )

  const argumentsArray: StandardNodeDefinition['arguments'] = []
  const inputsArray: number[] = []
  const outputsArray: number[] = []
  const internalHandleToNetworkInput: Record<string, number> = {}
  const internalHandleToNetworkOutput: Record<string, number> = {}
  const networkInputToInternalHandle: Record<
    number,
    { nodeId: string; handleId: string }
  > = {}
  const networkOutputToInternalHandle: Record<
    number,
    { nodeId: string; handleId: string }
  > = {}

  sortedFreeConnections.forEach((conn) => {
    let finalConnectionType: ConnectionType

    if (conn.isFreeInput && conn.isFreeOutput) {
      // Both input and output → pass_through
      finalConnectionType = ConnectionType.PASSTHROUGH
    } else if (conn.isFreeInput) {
      finalConnectionType = ConnectionType.INPUT
    } else {
      finalConnectionType = ConnectionType.OUTPUT
    }

    const currentIndex = argumentsArray.length
    argumentsArray.push({
      ...conn.argument,
      connection_type: finalConnectionType,
      ...(conn.argument.bases && { bases: [...conn.argument.bases] }),
    })

    // Build the inputs and outputs arrays.
    if (
      finalConnectionType === ConnectionType.INPUT ||
      finalConnectionType === ConnectionType.PASSTHROUGH
    ) {
      inputsArray.push(currentIndex)
      const networkInputHandleIndex = inputsArray.length - 1
      const firstInputHandle = conn.inputHandles[0]
      if (firstInputHandle) {
        networkInputToInternalHandle[networkInputHandleIndex] = {
          nodeId: conn.nodeId,
          handleId: firstInputHandle,
        }
      }
      conn.inputHandles.forEach((handle) => {
        internalHandleToNetworkInput[`${conn.nodeId}::${handle}`] =
          networkInputHandleIndex
      })
    }

    if (
      finalConnectionType === ConnectionType.OUTPUT ||
      finalConnectionType === ConnectionType.PASSTHROUGH
    ) {
      outputsArray.push(currentIndex)
      const networkOutputHandleIndex = outputsArray.length - 1
      const firstOutputHandle = conn.outputHandles[0]
      if (firstOutputHandle) {
        networkOutputToInternalHandle[networkOutputHandleIndex] = {
          nodeId: conn.nodeId,
          handleId: firstOutputHandle,
        }
      }
      conn.outputHandles.forEach((handle) => {
        internalHandleToNetworkOutput[`${conn.nodeId}::${handle}`] =
          networkOutputHandleIndex
      })
    }
  })

  return {
    argumentsArray,
    inputsArray,
    outputsArray,
    internalHandleToNetworkInput,
    internalHandleToNetworkOutput,
    networkInputToInternalHandle,
    networkOutputToInternalHandle,
  }
}
