import {
  embeddedRegistry,
  definitionInRegistry,
  filterValidNodes,
} from '../registry/registryValidator'
import { groupInterface } from './networkNode'
/**
 * Conversion layer between the CORAL network protocol and the @xyflow canvas format.
 * All graph loading, saving, export, and validation passes through here.
 *
 * Key functions:
 *   Protocol → Flow:  nodesFromProtocolToFlow(), edgesFromProtocolToFlow(), loadGraphFromProtocol()
 *   Import pipeline:  importGraphFromProtocol() — validate + strip qualified IDs + load in one call
 *   Flow → Protocol:  parseGraphToProtocol(), parseGraphWithQualifiedIds()
 *   Qualified IDs:    addQualifiedIds(), removeQualifiedIds()
 *   Validation:       validateGraphData()
 */

import {
  getEdgesSnapshot,
  getNodesSnapshot,
  setEdges,
  setNodes,
  updateLastNodeId,
} from '../stores/nodes.svelte'
import { graphStackState } from '../stores/graphStack.svelte'
import {
  addNetworkNode,
  getNodeData,
  getRegistryBackend,
} from '../stores/registryStore.svelte'
import {
  acceptsSelection,
  acceptsConnectionSource,
  selectionDomain,
  resolveInputArgument,
  resolveOutputTypeCandidates,
} from './canvasNodeUtils'
import {
  ConnectionType,
  getBaseTypes,
  isSubGraphNodeDefinition,
  type BackendIdentity,
  type GroupPortDirection,
  isTypeCompatible,
  SELF,
  TypeField,
  type Network,
  type NetworkEdge,
  type NetworkEdges,
  type LeanStandardNode,
  type SubGraphNodeDefinition,
  type LeanNodes,
  type QualifiedLeanNodes,
  type QualifiedNetwork,
  type NodeDefinitions,
  type StandardNodeDefinition,
} from '../types/nodeTypes'
import { type Node, type Edge, Position } from '@xyflow/svelte'
import { buildExportMeta } from './exportMeta'
import { defaultNodePosition, topLeftNodePosition } from './nodePlacement'
import { portIndex, protocolEdgeHandles } from './handleIds'
import {
  isConfigurationInput,
  parameterExposureForHandle,
  parameterPortCoralType,
  normalizeParameterFile,
} from '../parameters/parameterPorts'
import { restoreSelectionParameter } from '../parameters/parameterFileFormat'
import { isSubnetworkParameterOutput } from './subnetworkParameterPorts'
import { primitiveConfiguration } from '../parameters/primitiveConfiguration'
import { lowerOverloadFamilies } from '../registry/overloadResolution'

import {
  assertCurrentPortFormat,
  configurationExposures,
  editorSource,
  withInstanceFilePorts,
} from '../../../protocol/workflow.mjs'

let importedMetadata: Pick<
  Network,
  'extensions' | 'required_features' | typeof editorSource
> = {}
let importedGeneration = -1

// ==================== From Coral protocol to Svelte xyflow =========================
/**
 * Load a graph into the flow editor. Converts protocol format to flow format
 * and updates both nodes and edges in the editor
 * @param {LeanNodes} nodes - The nodes to load
 * @param {NetworkEdges} edges - The edges to load
 * @returns {Promise<string[]>} Network node names that were registered or updated
 */
export const loadGraphFromProtocol = async (
  nodes: LeanNodes,
  edges: NetworkEdges
): Promise<string[]> => {
  return loadNormalizedGraph(normalizeGroups(nodes), edges)
}

async function loadNormalizedGraph(
  nodes: LeanNodes,
  edges: NetworkEdges
): Promise<string[]> {
  const networkNodes = await addNetworkNodesFromGraph(nodes)

  // Resolve the new canvas before replacing the current workflow.
  const xyflowNodes = nodesFromProtocolToFlow(nodes)
  const xyFlowEdges = edgesFromProtocolToFlow(edges, xyflowNodes)

  // Reset then load (ensures UI updates correctly)
  setNodes([])
  setEdges([])
  setNodes(xyflowNodes)
  setEdges(xyFlowEdges)
  updateLastNodeId()

  // Discard any subnetwork navigation state and undo history from a prior session.
  graphStackState.reset()
  graphStackState.syncCurrent()

  return networkNodes
}

/**
 * Validates, cleans, and loads a network into the flow editor in one step.
 * Combines validateGraphData, removeQualifiedIds, and loadGraphFromProtocol so callers
 * only need to handle toasting and project-state updates.
 * @param graph - The network to import (may include qualified_id fields from a saved file)
 * @returns invalidEdges found during type-compatibility validation, and registeredNetworkNodes
 * @throws {Error} If graph data is missing required fields or contains structural errors
 */
export const importGraphFromProtocol = async (
  graph: Network | QualifiedNetwork
): Promise<{
  invalidEdges: Array<{ edgeId: string; edge: NetworkEdge; error: string }>
  registeredNetworkNodes: string[]
}> => {
  if (!graph?.workflow?.nodes || !graph.workflow.edges)
    validateGraphData(graph as Network)
  // Decoded saved workflows already carry private canvas metadata.
  if (!graph[editorSource]) assertCurrentPortFormat(graph)
  const cleanedGraph = removeQualifiedIds(graph)
  cleanedGraph.workflow.nodes = normalizeGroups(cleanedGraph.workflow.nodes)
  const [validEdges, invalidEdges] = validateGraphData(cleanedGraph)
  const registeredNetworkNodes = await loadNormalizedGraph(
    cleanedGraph.workflow.nodes,
    validEdges
  )
  rememberWorkflowMetadata(graph)
  return { invalidEdges, registeredNetworkNodes }
}

export function rememberWorkflowMetadata(graph: Network | QualifiedNetwork) {
  importedMetadata = {
    ...(graph[editorSource] && { [editorSource]: graph[editorSource] }),
    ...(graph.extensions && { extensions: graph.extensions }),
    ...(graph.required_features && {
      required_features: graph.required_features,
    }),
  }
  importedGeneration = graphStackState.generation
}

export function hasWorkflowExtension(key: string) {
  return (
    importedGeneration === graphStackState.generation &&
    importedMetadata.extensions?.[key] !== undefined
  )
}

export function snapshotCanvasWorkflow() {
  return {
    ...parseGraphWithQualifiedIds(getNodesSnapshot(), getEdgesSnapshot()),
    version: 1 as const,
  }
}

/** Canonical groups can be opened from their saved signatures without a live registry. */
export function hasNativeGroup(
  node: LeanNodes[string]
): node is SubGraphNodeDefinition {
  return (
    isSubGraphNodeDefinition(node) &&
    ((node.type === TypeField.CORAL_NETWORK && !node.group_bindings) ||
      Object.values(node.value.workflow.nodes).some(hasNativeGroup))
  )
}

/** Convert native CORAL networks at the import boundary. Named v1 groups
 * already own their selected ports, including deliberately empty interfaces. */
export function normalizeGroups(
  nodes: LeanNodes,
  definitionOf = getNodeData
): LeanNodes {
  const resolved = { ...nodes }
  for (const [id, node] of Object.entries(nodes)) {
    if (!hasNativeGroup(node)) continue
    const workflow = node.value.workflow
    const group = node.type === TypeField.CORAL_NETWORK
    const childRegistry = !group && embeddedRegistry(definitionOf(node.type))
    const definitions = childRegistry && filterValidNodes(childRegistry)[0]
    const lookup = definitions
      ? (type: string) => definitionInRegistry(definitions, type)
      : definitionOf
    const children = normalizeGroups(workflow.nodes, lookup)
    const value = { ...node.value, workflow: { ...workflow, nodes: children } }
    if (!group || node.group_bindings) {
      resolved[id] = { ...node, value }
      continue
    }
    const childNodes = nodesFromProtocolToFlow(children, lookup)
    const boundary = groupInterface(
      childNodes,
      edgesFromProtocolToFlow(workflow.edges, childNodes)
    )
    // Keep positional parent handles on their original arguments if discovery
    // has since added ports, e.g. a primitive's optional value input.
    for (const direction of ['inputs', 'outputs'] as const) {
      const remaining = boundary[direction].map((_, i) => i)
      const order = (node[direction] ?? []).map((argument) => {
        const previous = node.arguments?.[argument]
        const match = remaining.findIndex((i) => {
          const candidate = boundary.arguments[boundary[direction][i]]
          return (
            candidate.name === previous?.name &&
            candidate.type === previous.type
          )
        })
        if (match < 0 && node[direction].length !== boundary[direction].length)
          throw new Error(
            `Cannot resolve ${node.name} port ${previous?.name ?? argument} in the active registry.`
          )
        return remaining.splice(Math.max(0, match), 1)[0]
      })
      order.push(...remaining)
      boundary[direction] = order.map((i) => boundary[direction][i])
      boundary.group_bindings[direction] = order.map(
        (i) => boundary.group_bindings[direction][i]
      )
      boundary.group_ports[direction] = order.map(
        (i, index) =>
          node.group_ports?.[direction][index] ??
          boundary.group_ports[direction][i]
      )
    }
    resolved[id] = { ...node, value, ...boundary }
  }
  return resolved
}

/**
 * Register or update network nodes from a graph in protocol format into the internal store.
 * Each network node is added or updated only if it has the required fields.
 * @param {LeanNodes} nodes - The nodes to check and register
 * @returns {Promise<string[]>} Network node names that were registered or updated
 */
const addNetworkNodesFromGraph = async (
  nodes: LeanNodes
): Promise<string[]> => {
  const networkNodes: string[] = []
  for (const node of Object.values(nodes)) {
    if (
      isSubGraphNodeDefinition(node) &&
      node.type === TypeField.CORAL_NETWORK
    ) {
      await addNetworkNode(node.name, node)
      networkNodes.push(node.name)
    }
  }
  return networkNodes
}

/** Returns the registry definition used to resolve graph edge types. */
const validationNodeData = (
  node: LeanNodes[string],
  definitionFor: typeof getNodeData
): StandardNodeDefinition | SubGraphNodeDefinition => {
  if (isSubGraphNodeDefinition(node)) {
    if (
      node.type === TypeField.CORAL_NETWORK ||
      node.type === TypeField.CORAL_BACKEND_NETWORK
    ) {
      return node
    }
    const definition = definitionFor(node.type)
    const instance = withInstanceFilePorts(definition, node)
    return {
      ...instance,
      ...node,
      ...withStageArguments(instance, node),
      workflow_inputs: definition.workflow_inputs,
    }
  }

  return {
    ...withInstanceFilePorts(definitionFor(node.type), node),
    ...('run_when' in node && node.run_when && { run_when: node.run_when }),
    ...(node.base !== undefined && { base: node.base }),
    ...(node.bases !== undefined && { bases: [...node.bases] }),
    ...(node.parameter_bindings && {
      parameter_bindings: node.parameter_bindings,
    }),
    ...('choices' in node && node.choices && { choices: node.choices }),
    ...('configuration' in node &&
      node.configuration && { configuration: node.configuration }),
    ...(node.configuration_exposures && {
      configuration_exposures: node.configuration_exposures,
    }),
  }
}

/**
 * Resolve ordinary editor edges by stable port ID. Native import may still
 * supply an ordinal; never let one override a name on a mixed edge.
 */
function editorEdgePortIndex(
  edge: NetworkEdge,
  data: NodeDefinitions,
  direction: GroupPortDirection
) {
  const name = direction === 'inputs' ? edge.target_handle : edge.source_handle
  const native = direction === 'inputs' ? edge.target_input : edge.source_output
  return name != null ? portIndex(data, direction, name) : (native ?? -1)
}

/** A group can expose a pass-through fed by a concrete type inside the group. */
export function groupOutputTypeCandidates(
  data: NodeDefinitions,
  outputHandle: number,
  definitionFor?: typeof getNodeData
): string[] {
  if (!isSubGraphNodeDefinition(data)) return []
  const endpoint = data.group_bindings?.outputs[outputHandle]
  if (!endpoint) return []
  const { nodes, edges } = data.value.workflow
  const entries = Object.entries(nodes)
  const binding = entries.find(
    ([id, node]) => (node.stable_id ?? id) === endpoint.node
  )
  if (!binding) return []

  const lookup = definitionFor ?? getNodeData
  const definitions = Object.fromEntries(
    entries.map(([id, node]) => [id, validationNodeData(node, lookup)])
  )
  const [id] = binding
  const child = definitions[id]
  const index = child.outputs.findIndex((argument, position) => {
    const portId = isSubGraphNodeDefinition(child)
      ? child.group_ports?.outputs[position]
      : undefined
    const port = child.arguments[argument]
    return (
      (portId ??
        (argument === SELF
          ? 'self'
          : (port?.port_id ?? port?.name ?? `arg-${argument}`))) ===
      endpoint.port
    )
  })
  return index < 0
    ? []
    : protocolOutputTypeCandidates(edges, definitions, id, index, lookup)
}

/**
 * Resolves all types that can leave a protocol output, following the concrete
 * source of a pass-through argument when that source is already connected.
 */
const protocolOutputTypeCandidates = (
  edges: NetworkEdges,
  nodeDataById: Record<string, StandardNodeDefinition | SubGraphNodeDefinition>,
  nodeId: string | number,
  outputHandle: number,
  definitionFor: typeof getNodeData,
  resolving = new Set<string>()
): string[] => {
  const data = nodeDataById[String(nodeId)]
  if (!data) return []

  const outputIndex = data.outputs?.[outputHandle]
  if (outputIndex == null) return []

  const key = `${nodeId}:${outputHandle}`
  if (resolving.has(key)) {
    return resolveOutputTypeCandidates(data, outputHandle)
  }

  let upstreamTypes: string[] = []
  if (outputIndex !== SELF) {
    const argument = data.arguments?.[outputIndex]
    if (argument?.connection_type === ConnectionType.PASSTHROUGH) {
      const inputIndex = data.inputs?.indexOf(outputIndex) ?? -1
      const upstream =
        inputIndex < 0
          ? undefined
          : Object.values(edges).find(
              (edge) =>
                String(edge.target) === String(nodeId) &&
                editorEdgePortIndex(edge, data, 'inputs') === inputIndex
            )
      const producer = upstream && nodeDataById[String(upstream.source)]
      if (upstream && producer) {
        const source = editorEdgePortIndex(upstream, producer, 'outputs')
        if (source >= 0)
          upstreamTypes = protocolOutputTypeCandidates(
            edges,
            nodeDataById,
            upstream.source,
            source,
            definitionFor,
            new Set(resolving).add(key)
          )
      }
    }
  }

  return [
    ...new Set([
      ...resolveOutputTypeCandidates(data, outputHandle, upstreamTypes),
      ...groupOutputTypeCandidates(data, outputHandle, definitionFor),
    ]),
  ]
}

/**
 * Takes nodes from the CORAL network JSON and transforms them into
 * xyflow-compatible node objects with positions and merged data.
 * @param {LeanNodes} nodes - Dictionary of nodes from network protocol
 * @param definitionOf - Child registry lookup, when opening a backend workflow.
 * @returns {Node[]} Array of nodes formatted for the flow editor
 */
export const nodesFromProtocolToFlow = (
  nodes: LeanNodes,
  definitionOf?: typeof getNodeData
): Node[] => {
  console.log('nodesFromProtocolToFlow', nodes)
  const arrNodeIds = Object.keys(nodes)
  const xyFlowNodes = arrNodeIds.map((id, index) => {
    const node = nodes[id]
    const fallback = defaultNodePosition(index)

    // Get snapshot from store and merge with instance-specific data
    const nodeData = mergeNodeData(node, definitionOf)
    if (node.stable_id) nodeData.stable_id = node.stable_id

    return {
      id: id,
      type: nodeData.node_type,
      position: {
        x: node.position?.x ?? fallback.x,
        y: node.position?.y ?? fallback.y,
      },
      data: nodeData,
    }
  })
  return xyFlowNodes
}

/**
 * Gets snapshot from store and merges it with instance-specific data.
 * @param {LeanNodes[string]} protocolNode - Node data from network protocol
 * @returns Merged node data for xyflow
 */
const mergeNodeData = (
  protocolNode: LeanNodes[string],
  definitionOf?: typeof getNodeData
) => {
  if (isSubGraphNodeDefinition(protocolNode)) {
    if (
      protocolNode.type !== TypeField.CORAL_NETWORK &&
      protocolNode.type !== TypeField.CORAL_BACKEND_NETWORK
    ) {
      const definition = withInstanceFilePorts(
        (definitionOf ?? getNodeData)(protocolNode.type),
        protocolNode
      )
      return {
        ...definition,
        ...protocolNode,
        name: protocolNode.name ?? definition.name ?? protocolNode.type,
        ...withStageArguments(definition, protocolNode),
        outputs: definition.outputs,
      }
    }
    return protocolNode
  } else {
    // Regular nodes: fetch by type, copy position/name/value (instance-specific)
    const storeNodeData = (definitionOf ?? getNodeData)(protocolNode.type)
    const regularNode = protocolNode as LeanStandardNode
    const definition = withInstanceFilePorts(storeNodeData, regularNode)
    let configuration = regularNode.configuration
    const template = storeNodeData.configuration
    const primitive = primitiveConfiguration({
      ...definition,
      ...regularNode,
      configuration: template,
    })
    if (!configuration && regularNode.value != null && primitive) {
      configuration = {
        ...primitive,
        value: { ...primitive.value, value: regularNode.value },
      }
    }
    if (configuration && template) {
      for (const index of storeNodeData.outputs) {
        const path = storeNodeData.arguments[index]?.configuration_path
        if (path)
          configuration = restoreSelectionParameter(
            template,
            configuration,
            path
          )
      }
    }
    return {
      ...definition,
      position: protocolNode.position,
      ...(regularNode.name && { name: regularNode.name }),
      ...(regularNode.base !== undefined && { base: regularNode.base }),
      ...(regularNode.bases !== undefined && {
        bases: [...regularNode.bases],
      }),
      ...(regularNode.choices && { choices: regularNode.choices }),
      ...(regularNode.run_when && { run_when: regularNode.run_when }),
      ...(regularNode.value !== undefined && { value: regularNode.value }),
      ...(regularNode.parameter_bindings && {
        parameter_bindings: normalizeParameterFile(
          regularNode.parameter_bindings
        ),
      }),
      ...(configuration && { configuration }),
      ...(regularNode.configuration_exposures && {
        configuration_exposures: normalizeParameterFile(
          regularNode.configuration_exposures
        ),
      }),
    }
  }
}

/**
 * Transforms CORAL network edges into xyflow-compatible edge objects
 * with proper source/target handles for node connection points
 * @param {Object.<string, NetworkEdge>} edges - Dictionary of edges keyed by edge ID
 * @returns {Edge[]} Array of edges formatted for the flow editor
 */
export const edgesFromProtocolToFlow = (
  edges: {
    [id: string]: NetworkEdge
  },
  nodes: Node[]
): Edge[] => {
  const definitions = Object.fromEntries(
    nodes.map(({ id, data }) => [id, data as NodeDefinitions])
  )
  return Object.values(edges).map((edge) => {
    const { sourceHandle, targetHandle } = protocolEdgeHandles(
      edge,
      definitions
    )
    return {
      id: `xy-edge__${edge.source}${sourceHandle}-${edge.target}${targetHandle}`,
      source: edge.source.toString(),
      target: edge.target.toString(),
      sourceHandle,
      targetHandle,
    }
  })
}

/**
 * Validates workflow data from a graph object and returns valid and invalid edges,
 * where invalid edges are those that connect incompatible output to input types
 * @param graphData - The graph data object to validate
 * @param definitionFor - Resolves node definitions in the graph being validated
 * @throws {Error} If graph data is invalid or missing required fields
 * @returns {Array} Tuple containing [validEdges, invalidEdges]
 */
export const validateGraphData = (
  graphData: Pick<Network, 'workflow'>,
  definitionFor = getNodeData
): [
  { [id: string]: NetworkEdge },
  Array<{ edgeId: string; edge: NetworkEdge; error: string }>,
] => {
  // Validate not defined mandatory graph data
  if (!graphData) {
    throw new Error('No graph data provided')
  }

  const nodes = graphData?.workflow?.nodes
  if (nodes == null) {
    throw new Error('No nodes found in graph')
  }

  const edges = graphData?.workflow?.edges
  if (edges == null) {
    throw new Error('No edges found in graph')
  }

  // Validate edge type compatibility
  const validEdges: { [id: string]: NetworkEdge } = {}
  const invalidEdges: Array<{
    edgeId: string
    edge: NetworkEdge
    error: string
  }> = []

  const nodeDataById: Record<
    string,
    StandardNodeDefinition | SubGraphNodeDefinition
  > = {}
  for (const [nodeId, node] of Object.entries(nodes)) {
    nodeDataById[nodeId] = validationNodeData(node, definitionFor)
  }

  Object.entries(edges).forEach(([edgeId, edge]) => {
    // Get source and target node from workflow
    const sourceNode = nodes[edge.source]
    if (!sourceNode) {
      throw new Error(`Edge ${edgeId}: Source node ${edge.source} not found`)
    }
    const targetNode = nodes[edge.target]
    if (!targetNode) {
      throw new Error(`Edge ${edgeId}: Target node ${edge.target} not found`)
    }

    // Get source and target node definition (from registry or networkNodes)
    const sourceNodeData = nodeDataById[String(edge.source)]
    const targetNodeData = nodeDataById[String(edge.target)]

    const sourceParameterExposure = parameterExposureForHandle(
      sourceNodeData as StandardNodeDefinition,
      edge.source_handle,
      'output'
    )
    const targetParameterExposure = parameterExposureForHandle(
      targetNodeData as StandardNodeDefinition,
      edge.target_handle,
      'input'
    )

    // Virtual parameter handles are validated from their persisted metadata.
    // Their numeric indices are intentionally absent from the backend protocol.
    const sourceOutputTypes = sourceParameterExposure
      ? [parameterPortCoralType(sourceParameterExposure.type)]
      : protocolOutputTypeCandidates(
          edges,
          nodeDataById,
          edge.source,
          editorEdgePortIndex(edge, sourceNodeData, 'outputs'),
          definitionFor
        )
    const sourceOutputType = sourceOutputTypes[0] ?? null
    if (sourceOutputType == null) {
      throw new Error(
        `Edge ${edgeId}: Source node ${edge.source} has no output at ${edge.source_handle != null ? `port '${edge.source_handle}'` : `index ${edge.source_output}`}`
      )
    }

    // Determine target input type via inputs[] → arguments[] indirection
    const targetInputArg = targetParameterExposure
      ? {
          type: parameterPortCoralType(targetParameterExposure.type),
        }
      : resolveInputArgument(
          targetNodeData,
          editorEdgePortIndex(edge, targetNodeData, 'inputs')
        )
    if (!targetInputArg) {
      throw new Error(
        `Edge ${edgeId}: Target node ${edge.target} has no argument at ${edge.target_handle != null ? `port '${edge.target_handle}'` : `index ${edge.target_input}`}`
      )
    }

    // Only ordinary ports and native parameter files allow widening.
    const handles = protocolEdgeHandles(edge, nodeDataById)
    const exact = isConfigurationInput(targetNodeData, handles.targetHandle)
    if (
      exact &&
      isSubGraphNodeDefinition(targetNodeData) &&
      targetNodeData.group_bindings &&
      !acceptsConnectionSource(
        { data: sourceNodeData, handle: handles.sourceHandle },
        { data: targetNodeData, handle: handles.targetHandle },
        () =>
          isSubGraphNodeDefinition(sourceNodeData) &&
          isSubnetworkParameterOutput(
            sourceNodeData,
            handles.sourceHandle,
            definitionFor
          ),
        definitionFor
      )
    ) {
      invalidEdges.push({
        edgeId,
        edge,
        error: `Edge ${edgeId}: incompatible source for group configuration input`,
      })
      return
    }
    const offered = selectionDomain(
      sourceNodeData,
      handles.sourceHandle,
      'outputs'
    )
    const accepted = selectionDomain(
      targetNodeData,
      handles.targetHandle,
      'inputs'
    )
    if (
      accepted
        ? !acceptsSelection(offered, accepted)
        : !(offered && ['std::string', 'str'].includes(targetInputArg.type)) &&
          !sourceOutputTypes.some((type) =>
            exact
              ? type === targetInputArg.type
              : isTypeCompatible(
                  type,
                  targetInputArg.type,
                  targetNodeData.type_matching
                )
          )
    ) {
      const errorMessage = `Edge id: ${edgeId} - Type mismatch - source output type '${sourceOutputType}' does not match target input '${targetInputArg.type}'`
      console.warn(errorMessage)
      invalidEdges.push({
        edgeId,
        edge,
        error: errorMessage,
      })
    } else {
      validEdges[edgeId] = edge
    }
  })

  return [validEdges, invalidEdges]
}

/** Convert native instance ports to canvas metadata before validating any nested edges. */
function nativeEditorPorts(node: LeanNodes[string]): LeanNodes[string] {
  const { instance_ports, ...fields } = node as LeanNodes[string] & {
    instance_ports?: Parameters<typeof configurationExposures>[0]
  }
  const resource =
    (node as { parameter_resource?: unknown }).parameter_resource === true
  if (!instance_ports && !resource) return node
  if ('parameter_resource' in fields && resource)
    delete fields.parameter_resource
  const exposures = configurationExposures(instance_ports)
  for (const side of ['inputs', 'outputs'] as const) {
    const files = instance_ports?.[side]?.filter(
      (port) => !port.configuration_path
    )
    if (files?.length)
      fields[`file_${side}`] = files.map(({ port_id, name }) => ({
        port_id,
        id: name,
      }))
  }
  return {
    ...fields,
    ...(resource
      ? { parameter_bindings: { exposures } }
      : exposures.length
        ? { configuration_exposures: { exposures } }
        : {}),
  }
}

/**
 * Removes the `qualified_id` field from every node in a Network, including
 * recursively in nested network nodes' `value` fields. Inverse of `addQualifiedIds`.
 * @param network - The network to process (may or may not have qualified_id fields)
 * @returns A new Network with qualified_id removed from all nodes
 */
export const removeQualifiedIds = (
  network: Network | QualifiedNetwork
): Network => {
  const cleanedNodes: LeanNodes = {}

  for (const [nodeId, node] of Object.entries(network.workflow.nodes)) {
    const { qualified_id, ...rest } = node as typeof node & {
      qualified_id?: string
    }

    const adapted = nativeEditorPorts(rest)
    if (isSubGraphNodeDefinition(adapted)) {
      const cleanedValue = removeQualifiedIds(adapted.value)
      cleanedNodes[nodeId] = { ...adapted, value: cleanedValue }
    } else {
      cleanedNodes[nodeId] = adapted
    }
  }

  return {
    ...network,
    workflow: { ...network.workflow, nodes: cleanedNodes },
  }
}

// =================== From Svelte xyflow to CORAL Protocol ======================
/**
 * Parse nodes and edges into the CORAL network JSON format.
 * @param {Node[]} nodes - Array of node objects (must be plain objects/snapshots, not reactive)
 * @param {Edge[]} edges - Array of edge objects (must be plain objects/snapshots, not reactive)
 * @returns {Network} Complete network object in CORAL protocol format
 * @throws {UnresolvedOverloadError} If an overload family has more or fewer than one variant left
 * @remarks Callers should pass snapshots of reactive data using $state.snapshot() or snapshot()
 */
export const parseGraphToProtocol = (nodes: Node[], edges: Edge[]): Network => {
  // Families are editor state only: Coral receives their resolved variants.
  const concreteNodes = lowerOverloadFamilies(nodes, edges)

  const nodesGraph = concreteNodes.reduce<LeanNodes>((acc, obj) => {
    const data = obj.data as NodeDefinitions

    if (isSubGraphNodeDefinition(data)) {
      acc[obj.id] = {
        type: data.type,
        node_type: data.node_type,
        name: data.name,
        ...(data.group_ports && { group_ports: data.group_ports }),
        ...(data.group_bindings && { group_bindings: data.group_bindings }),
        ...(data.stage_inputs && { stage_inputs: data.stage_inputs }),
        ...(data.configuration_exposures && {
          configuration_exposures: normalizeParameterFile(
            data.configuration_exposures
          ),
        }),
        ...(data.file_inputs && { file_inputs: data.file_inputs }),
        ...(data.file_outputs && { file_outputs: data.file_outputs }),
        arguments: data.arguments,
        inputs: data.inputs,
        outputs: data.outputs,
        value: data.value,
        ...(data.configuration && { configuration: data.configuration }),
        ...(data.run_when && { run_when: data.run_when }),
        position: topLeftNodePosition(obj),
      }
    } else {
      // Regular nodes: only keep relevant fields not already present in the registry
      const node: LeanStandardNode = {
        type: data.type,
        position: topLeftNodePosition(obj),
      }
      if ('file_inputs' in data && data.file_inputs)
        node.file_inputs = [...data.file_inputs]
      if ('file_outputs' in data && data.file_outputs)
        node.file_outputs = [...data.file_outputs]
      if ('run_when' in data && data.run_when) node.run_when = data.run_when
      const bases = getBaseTypes(data as StandardNodeDefinition)
      if (bases.length) node.bases = bases
      if (data.name) node.name = data.name
      if ('choices' in data && data.choices) node.choices = [...data.choices]
      if (
        'value' in data &&
        data.value !== undefined &&
        !primitiveConfiguration(data)
      )
        node.value = data.value
      // Kept with no exposures: the marker is what makes the node a parameter file.
      if ('parameter_bindings' in data && data.parameter_bindings) {
        node.parameter_bindings = normalizeParameterFile(
          data.parameter_bindings
        )
      }
      // A node created from the palette starts from the registry's template.
      if ('configuration' in data && data.configuration) {
        node.configuration = data.configuration
      }
      if ('configuration_exposures' in data && data.configuration_exposures) {
        node.configuration_exposures = normalizeParameterFile(
          data.configuration_exposures
        )
      }
      acc[obj.id] = node
    }

    if (data.stable_id) acc[obj.id].stable_id = data.stable_id
    return acc
  }, {})

  const definitions = new Map(
    concreteNodes.map(({ id, data }) => [id, data as NodeDefinitions])
  )
  const edgesGraph = edges.reduce<NetworkEdges>((acc, obj, index) => {
    const sourceHandle = obj.sourceHandle as string
    const targetHandle = obj.targetHandle as string
    const sourceOutput = portIndex(
      definitions.get(obj.source)!,
      'outputs',
      sourceHandle
    )
    const targetInput = portIndex(
      definitions.get(obj.target)!,
      'inputs',
      targetHandle
    )
    const exposedSource = parameterExposureForHandle(
      definitions.get(obj.source)!,
      sourceHandle,
      'output'
    )
    const exposedTarget = parameterExposureForHandle(
      definitions.get(obj.target)!,
      targetHandle,
      'input'
    )
    if (
      (sourceOutput < 0 && !exposedSource) ||
      (targetInput < 0 && !exposedTarget)
    )
      throw new Error(`Unknown endpoint in ${obj.id}.`)
    acc[index] = {
      source: parseInt(obj.source),
      target: parseInt(obj.target),
      ...(exposedSource
        ? { source_handle: sourceHandle }
        : { source_output: sourceOutput }),
      ...(exposedTarget
        ? { target_handle: targetHandle }
        : { target_input: targetInput }),
    }
    return acc
  }, {})

  return {
    workflow: {
      nodes: nodesGraph,
      edges: edgesGraph,
    },
    ...buildExportMeta(),
  }
}

/**
 * Adds a `qualified_id` field to every node in a Network. The qualified_id
 * encodes the node's position in the nesting hierarchy by concatenating
 * parent ids with underscores (e.g., "12_3" for node "3" inside node "12").
 * @param network - The network to process
 * @param parentQualifiedId - Prefix from parent nodes (used in recursion)
 * @returns A new Network with qualified_id added to all nodes
 */
export const addQualifiedIds = (
  network: Network,
  parentQualifiedId: string = ''
): QualifiedNetwork => {
  const transformedNodes: QualifiedLeanNodes = {}

  for (const [nodeId, node] of Object.entries(network.workflow.nodes)) {
    const qualifiedId = parentQualifiedId
      ? `${parentQualifiedId}_${nodeId}`
      : nodeId

    if (isSubGraphNodeDefinition(node)) {
      const transformedValue = addQualifiedIds(node.value, qualifiedId)
      transformedNodes[nodeId] = {
        ...node,
        qualified_id: qualifiedId,
        value: transformedValue,
      }
    } else {
      transformedNodes[nodeId] = { ...node, qualified_id: qualifiedId }
    }
  }

  return {
    ...network,
    workflow: { ...network.workflow, nodes: transformedNodes },
  }
}

/**
 * Parse nodes and edges into the CORAL network JSON format with qualified IDs.
 * Use this for all export paths (save, download, execute) where qualified IDs are needed.
 * The network carries the `backend` header of the active registry, when it has one.
 * @param {Node[]} nodes - Array of node objects (must be plain objects/snapshots, not reactive)
 * @param {Edge[]} edges - Array of edge objects (must be plain objects/snapshots, not reactive)
 * @param backend - Identity of an explicitly selected registry.
 * @returns {QualifiedNetwork} Complete network object with qualified_id on all nodes
 */
export const parseGraphWithQualifiedIds = (
  nodes: Node[],
  edges: Edge[],
  ...identity: [backend?: BackendIdentity]
): QualifiedNetwork => {
  const network = parseGraphToProtocol(nodes, edges)
  const registryHeader = identity.length ? identity[0] : getRegistryBackend()
  if (registryHeader) {
    const { id, plugin, version, plugins, registry_digest } = registryHeader
    network.backend = {
      id,
      ...(plugin && { plugin }),
      ...(version && { version }),
      ...(plugins && { plugins }),
      ...(registry_digest && { registry_digest }),
    }
  }
  if (importedGeneration === graphStackState.generation)
    Object.assign(network, importedMetadata)
  return addQualifiedIds(network)
}

// ── Private helpers ──

/**
 * Appends a stage's input arguments, one per label in `stage_inputs`, after the registry ones.
 * @param definition - The stage's registry definition.
 * @param node - The protocol node, whose arguments include its stage inputs.
 * @returns The arguments and input indices the canvas draws.
 */
function withStageArguments(
  definition: StandardNodeDefinition,
  node: SubGraphNodeDefinition
): Pick<StandardNodeDefinition, 'arguments' | 'inputs'> {
  const labels = node.stage_inputs ?? {}
  const extra = (node.arguments ?? []).filter(
    (arg) => arg.port_id !== undefined && arg.port_id in labels
  )
  return {
    arguments: [...definition.arguments, ...extra],
    inputs: [
      ...definition.inputs,
      ...extra.map((_, i) => definition.arguments.length + i),
    ],
  }
}
