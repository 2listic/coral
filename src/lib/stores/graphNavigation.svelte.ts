import type { Edge, Node } from '@xyflow/svelte'
import {
  getEdgesSnapshot,
  getNodesSnapshot,
  setEdges,
  setNodes,
  updateLastNodeId,
} from './nodes.svelte'
import { documentScope, rootCanvasRegistry } from './registryStore.svelte'
import {
  createNetworkNodeDefinition,
  internalGroupHandles,
} from '../graph/networkNode'
import {
  explicitGroupExposure,
  getGroupExposure,
  groupPortKey,
  groupPortLock,
  groupPortUses,
  setGroupExposure,
} from '../graph/groupExposure'
import { isNetworkCanvasNode } from '../graph/networkNodeCanvas'
import {
  enterStageInputs,
  remapStageEdges,
  stageInterface,
} from '../graph/stageInputs'
import {
  edgesFromProtocolToFlow,
  nodesFromProtocolToFlow,
  parseGraphWithQualifiedIds,
  snapshotCanvasWorkflow,
} from '../graph/graphParser'
import {
  edgeHandle,
  handleIdToIndex,
  isParameterHandle,
} from '../graph/handleIds'
import {
  canvasOutputTypeCandidates,
  clearConnectionCache,
} from '../graph/connectionsValidation'
import {
  parameterExposureForHandle,
  parameterPortCoralType,
} from '../parameters/parameterPorts'
import type {
  NodeDefinitions,
  StandardNodeDefinition,
  SubGraphNodeDefinition,
} from '../types/nodeTypes'
import { isTypeCompatible, TypeField } from '../types/nodeTypes'
import {
  overloadInputTypes,
  withOverloadAction,
} from '../registry/overloadResolution'
import { toastState } from './toastsStore.svelte.js'
import {
  definitionInRegistry,
  embeddedRegistry,
  filterValidNodes,
  registryBackend,
} from '../registry/registryValidator'
import {
  graphHistoryState,
  graphStackState,
  type GraphContext,
} from './graphStack.svelte'
import { canvasRegistry } from '../../../protocol/registry.mjs'

/**
 * Drills into a subnetwork node, replacing the canvas with its inner graph.
 *
 * The current canvas is snapshotted onto the context stack so it can be
 * restored when the user navigates back. The subnetwork's inner nodes and
 * edges are loaded from the selected instance and converted to @xyflow
 * format before being applied to the canvas.
 *
 * @param nodeId - The canvas node ID of the subnetwork to enter.
 */
export const enterSubnetwork = async (nodeId: string): Promise<void> => {
  try {
    // Validate that the target node is a subnetwork canvas node.
    const currentNodes = getNodesSnapshot()
    const targetNode = currentNodes.find((node) => node.id === nodeId)
    if (!isNetworkCanvasNode(targetNode)) {
      throw new Error(`Node '${nodeId}' is not a subnetwork`)
    }

    const enclosing = graphStackState.getTopContext()
    if (!enclosing) throw new Error('The active workflow has no canvas.')
    const generation = graphStackState.generation
    const revision = graphHistoryState.revision
    const next = await subnetworkContext(targetNode, {
      ...enclosing,
      current: { nodes: currentNodes, edges: getEdgesSnapshot() },
    })
    if (
      generation !== graphStackState.generation ||
      revision !== graphHistoryState.revision ||
      enclosing !== graphStackState.getTopContext()
    )
      return
    if (next.linkedBackend && 'error' in next.linkedBackend)
      toastState.add({ message: next.linkedBackend.error, type: 'error' })
    graphStackState.syncCurrent()
    graphStackState.pushContext(next)

    // Replace the canvas with the inner graph.
    applyCanvasState(next.current.nodes, next.current.edges)
  } catch (error) {
    console.error('Failed to enter subnetwork:', error)
    toastState.add({
      message: errorMessage(error, 'Failed to open subnetwork'),
      type: 'error',
    })
  }
}

/** Load the same scoped graph and profile for navigation or read-only inspection. */
async function subnetworkContext(
  targetNode: Node<SubGraphNodeDefinition>,
  enclosing: GraphContext
): Promise<GraphContext> {
  const backendNode = targetNode.data.type !== TypeField.CORAL_NETWORK
  const enclosingRegistry = enclosing.registry
  const networkNodeData = targetNode.data
  let registry = enclosingRegistry
  let linkedBackend = enclosing.linkedBackend
  const linked = targetNode.data.value?.linked_workflow?.backend_profile
  if (linked) {
    try {
      const profile = await window.electron.workflow.inspectProfile(
        linked.document
      )
      if (!profile)
        throw new Error('The linked workflow profile is unavailable.')
      if (
        linked.digest &&
        linked.digest !== profile.registry.__backend.configuration_digest
      )
        throw new Error('The linked workflow profile changed on disk.')
      const definitions = canvasRegistry(profile.registry)
      registry = {
        nodes: {
          ...(enclosingRegistry ?? rootCanvasRegistry()).nodes,
          ...filterValidNodes(definitions)[0],
        },
        backend: registryBackend(definitions),
      }
      linkedBackend = profile
    } catch (error) {
      linkedBackend = {
        error: errorMessage(
          error,
          'Could not open the linked workflow profile'
        ),
      }
    }
  }

  if (backendNode) {
    const document =
      documentScope(targetNode.data.value?.editor_scope) ??
      embeddedRegistry(
        definitionInRegistry(
          (enclosingRegistry ?? rootCanvasRegistry()).nodes,
          targetNode.data.type
        )
      )
    if (!document)
      throw new Error('Sync the parent registry to open the CORAL workflow')
    registry = {
      nodes: filterValidNodes(document)[0],
      backend: registryBackend(document),
    }
  }
  let nextNodes = nodesFromProtocolToFlow(
    networkNodeData.value.workflow.nodes,
    (type) =>
      definitionInRegistry((registry ?? rootCanvasRegistry()).nodes, type)
  )
  const nextEdges = edgesFromProtocolToFlow(
    networkNodeData.value.workflow.edges
  )
  const explicitGroup = !backendNode
  const forwardsConfigurationInputs = !!(
    backendNode && networkNodeData.workflow_inputs
  )
  let lockedGroupPorts: NonNullable<GraphContext['lockedGroupPorts']> = {}
  if (forwardsConfigurationInputs) {
    const stage = enterStageInputs(
      nextNodes,
      targetNode,
      enclosing.current.edges
    )
    nextNodes = stage.nodes
    lockedGroupPorts = stage.locked
  } else if (explicitGroup) {
    const [inputs, outputs] = internalGroupHandles(nextNodes, networkNodeData)
    for (const [direction, handles, prefix] of [
      ['inputs', inputs, 'input'],
      ['outputs', outputs, 'output'],
    ] as const) {
      for (const [index, endpoint] of Object.entries(handles)) {
        const port = networkNodeData.group_ports![direction][Number(index)]
        const outerHandle = `${prefix}-${index}`
        nextNodes = nextNodes.map((node) => {
          if (node.id !== endpoint.nodeId) return node
          const direct = groupPortUses(
            enclosing.current.edges,
            targetNode.id,
            outerHandle
          )
          const inherited =
            groupPortLock(enclosing.lockedGroupPorts, targetNode, outerHandle)
              ?.reserved ?? 0
          if (
            direct ||
            inherited ||
            getGroupExposure(targetNode, outerHandle) !== undefined
          ) {
            lockedGroupPorts[groupPortKey(node, endpoint.handleId)] = {
              direction,
              port,
              reserved: Math.max(1, direct + inherited),
            }
          }
          return setGroupExposure(node, endpoint.handleId, port)
        })
      }
    }
  }

  return {
    label: targetNode.data.name,
    originalName: targetNode.data.name,
    parentNodeId: targetNode.id,
    usesRegistryPorts: backendNode,
    forwardsConfigurationInputs,
    explicitGroup,
    lockedGroupPorts,
    registry,
    linkedBackend,
    current: { nodes: cloneNodes(nextNodes), edges: cloneEdges(nextEdges) },
    past: [],
    future: [],
  }
}

/** Resolve a stable path against a snapshot, keeping the visible canvas in place. */
export async function inspectCanvasNode(path: string[]) {
  const ancestry = graphStackState.snapshotContexts()
  const currentPath = graphStackState.path
  let sharedDepth = 0
  while (
    sharedDepth + 1 < path.length &&
    currentPath[sharedDepth] === path[sharedDepth]
  )
    sharedDepth++
  const contexts = ancestry.slice(0, sharedDepth + 1)
  for (let depth = sharedDepth; depth < path.length; depth++) {
    const current = contexts.at(-1)!
    const node = current.current.nodes.find(
      ({ id, data }) => String(data.stable_id ?? id) === path[depth]
    )
    if (!node)
      throw new Error(
        `Node ${JSON.stringify(path.slice(0, depth + 1))} does not exist in the active workflow.`
      )
    if (depth === path.length - 1)
      return {
        node,
        contexts,
        registry: current.registry ?? rootCanvasRegistry(),
      }
    if (!isNetworkCanvasNode(node))
      throw new Error(
        `Node ${JSON.stringify(path.slice(0, depth + 1))} is not a subnetwork.`
      )
    contexts.push(await subnetworkContext(node, current))
  }
  throw new Error('Provide a node path in the active workflow.')
}

/** Snapshot the root while keeping the open canvas and its undo stack in place. */
export function snapshotRootWorkflow() {
  const contexts = graphStackState.snapshotContexts()
  if (contexts.length < 2) return snapshotCanvasWorkflow()
  for (let depth = contexts.length - 1; depth > 0; depth--) {
    const child = contexts[depth]
    const parent = contexts[depth - 1]
    parent.current = rebuildParent(child, parent)
  }
  const { nodes, edges } = contexts[0].current
  return { ...parseGraphWithQualifiedIds(nodes, edges), version: 1 as const }
}

/** Back and save must rebind parent edges using exactly the same port IDs. */
function rebuildParent(child: GraphContext, parent: GraphContext) {
  const { nodes, edges } = child.current
  const parentNodes = cloneNodes(parent.current.nodes)
  const owner = parentNodes.find(({ id }) => id === child.parentNodeId)
  if (!isNetworkCanvasNode(owner)) throw new Error('Missing parent subnetwork.')
  const updated = createNetworkNodeDefinition(
    child.label,
    nodes,
    edges,
    explicitGroupExposure(nodes, edges)
  )
  const parentEdges = cloneEdges(parent.current.edges)
  const stage = child.forwardsConfigurationInputs
    ? stageInterface(owner.data, nodes, edges)
    : undefined
  if (stage) remapStageEdges(parentEdges, owner.id, owner.data, stage)
  if (child.explicitGroup) {
    for (const { direction, port } of Object.values(
      child.lockedGroupPorts ?? {}
    )) {
      if (!updated.group_ports?.[direction].includes(port))
        throw new Error('Restore the exposed port before leaving this group.')
    }
    for (const edge of parentEdges) {
      for (const [side, direction, prefix] of [
        ['source', 'outputs', 'output'],
        ['target', 'inputs', 'input'],
      ] as const) {
        if (edge[side] !== owner.id) continue
        const port =
          owner.data.group_ports![direction][
            handleIdToIndex(edgeHandle(edge, side))
          ]
        const next = updated.group_ports![direction].indexOf(port)
        if (next < 0)
          throw new Error(
            `Restore connected port ${port} before saving the group.`
          )
        if (side === 'source') edge.sourceHandle = `${prefix}-${next}`
        else edge.targetHandle = `${prefix}-${next}`
      }
    }
  }
  owner.data = {
    ...owner.data,
    name: child.label,
    ...(child.usesRegistryPorts
      ? stage && {
          arguments: stage.arguments,
          inputs: stage.inputs,
          stage_inputs: stage.stage_inputs,
        }
      : {
          arguments: updated.arguments,
          inputs: updated.inputs,
          outputs: updated.outputs,
          group_bindings: updated.group_bindings,
          group_ports: updated.group_ports,
        }),
    value: { ...owner.data.value, workflow: updated.value.workflow },
  }
  return { nodes: parentNodes, edges: parentEdges }
}

/** Save this instance into its parent and restore the parent canvas. */
export const loadParentGraph = async (): Promise<void> => {
  if (!graphStackState.canGoBack) return
  graphStackState.syncCurrent()
  const currentContext = graphStackState.getTopContext()
  const parentContext = graphStackState.getParentContext()
  if (!currentContext || !parentContext) return

  try {
    if (
      currentContext.usesRegistryPorts &&
      !currentContext.current.nodes.length
    ) {
      graphStackState.collapseToParent(parentContext)
      applyCanvasState(parentContext.current.nodes, parentContext.current.edges)
      return
    }
    const { nodes: parentNodes, edges: restoredEdges } = rebuildParent(
      currentContext,
      parentContext
    )
    const owner = parentNodes.find(
      ({ id }) => id === currentContext.parentNodeId
    )
    if (!isNetworkCanvasNode(owner))
      throw new Error('Missing parent subnetwork.')
    const [validParentEdges, removedEdgesCount] = filterStaleParentEdges(
      restoredEdges,
      parentNodes,
      owner.id,
      owner.data
    )
    if (currentContext.explicitGroup && removedEdgesCount)
      throw new Error(
        'The group change would invalidate existing external connections.'
      )

    // Pop current context and update parent context with new subnetwork definition and validated edges
    graphStackState.collapseToParent({
      ...parentContext,
      current: { nodes: parentNodes, edges: validParentEdges },
    })
    // Restore the parent graph on canvas
    applyCanvasState(parentNodes, validParentEdges)
    toastState.add({
      message: `Saved changes to subnetwork "${currentContext.label}"`,
      timeout: 2500,
    })
    if (removedEdgesCount > 0) {
      toastState.add({
        message: `Removed ${removedEdgesCount} edge${removedEdgesCount === 1 ? '' : 's'} — subnetwork interface changed`,
        type: 'error',
      })
    }
  } catch (error) {
    console.error('Failed to leave subnetwork:', error)
    toastState.add({
      message: errorMessage(
        withOverloadAction(error, 'Cannot leave the subnetwork'),
        `Failed to save changes for subnetwork "${currentContext.label}"`
      ),
      type: 'error',
    })
  }
}

/** Rename only the instance being edited. Palette entries and siblings are independent. */
export const renameCurrentSubnetwork = async (name: string): Promise<void> => {
  if (!graphStackState.canGoBack) return
  const trimmedName = name.trim()
  if (!trimmedName) throw new Error('Subnetwork name cannot be empty.')
  const child = graphStackState.getTopContext()
  const parent = graphStackState.getParentContext()
  if (!child || !parent || trimmedName === child.label) return
  const owner = parent.current.nodes.find(
    (node) => node.id === child.parentNodeId
  )
  if (!isNetworkCanvasNode(owner)) throw new Error('Missing parent subnetwork.')
  graphStackState.updateParentContext({
    current: {
      ...parent.current,
      nodes: parent.current.nodes.map((node) =>
        node.id === owner.id
          ? { ...node, data: { ...owner.data, name: trimmedName } }
          : node
      ),
    },
  })
  graphStackState.updateTopContext({
    label: trimmedName,
    originalName: trimmedName,
  })
}

const cloneNodes = (nodes: Node[]): Node[] =>
  $state.snapshot(nodes) as unknown as Node[]

const cloneEdges = (edges: Edge[]): Edge[] =>
  $state.snapshot(edges) as unknown as Edge[]

const errorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof Error && error.message) {
    return error.message
  }

  return fallback
}

/**
 * Replaces the live canvas with the given nodes and edges.
 * Clones both arrays before writing so the stack's stored context
 * and the canvas state remain independent references.
 * @param nodes - Nodes to load onto the canvas.
 * @param edges - Edges to load onto the canvas.
 */
const applyCanvasState = (nodes: Node[], edges: Edge[]) => {
  setNodes(cloneNodes(nodes))
  setEdges(cloneEdges(edges))
  clearConnectionCache()
  updateLastNodeId()
}

/**
 * Filters parent graph edges that became stale after a subnetwork interface changed.
 *
 * An edge is removed if its handle index is out of bounds on the updated subnetwork node,
 * or if the type at that handle no longer matches the connecting node's type.
 * A group refuses the edit if any connections would be dropped.
 *
 * @returns A tuple of [valid edges, number of removed edges].
 */
const filterStaleParentEdges = (
  edges: Edge[],
  parentNodes: Node[],
  parentNodeId: string,
  updatedNetworkNode: SubGraphNodeDefinition
): [Edge[], number] => {
  let removedCount = 0
  const sourceTypes = (edge: Edge) =>
    canvasOutputTypeCandidates(
      edge.source,
      edgeHandle(edge, 'source'),
      parentNodes as Node<NodeDefinitions>[],
      edges
    )

  const validEdges = edges.filter((edge) => {
    if (edge.source !== parentNodeId && edge.target !== parentNodeId) {
      return true
    }

    if (edge.target === parentNodeId) {
      if (isParameterHandle(edge.targetHandle)) {
        const updatedData = parentNodes.find((node) => node.id === parentNodeId)
          ?.data as StandardNodeDefinition | undefined
        const port =
          updatedData &&
          parameterExposureForHandle(updatedData, edge.targetHandle, 'input')
        const valid =
          port && sourceTypes(edge).includes(parameterPortCoralType(port.type))
        if (!valid) removedCount++
        return Boolean(valid)
      }
      // Incoming edge: check the target handle exists and types still match.
      const inputIndex = handleIdToIndex(edge.targetHandle as string)
      const argIndex = updatedNetworkNode.inputs[inputIndex]
      if (argIndex == null) {
        removedCount++
        return false
      }
      const expectedType = updatedNetworkNode.arguments[argIndex]?.type
      if (
        !sourceTypes(edge).some((type) =>
          isTypeCompatible(type, expectedType, updatedNetworkNode.type_matching)
        )
      ) {
        removedCount++
        return false
      }
    } else {
      // Outgoing edge: check the source handle exists and types still match.
      const outputIndex = handleIdToIndex(edge.sourceHandle as string)
      const argIndex = updatedNetworkNode.outputs[outputIndex]
      if (argIndex == null) {
        removedCount++
        return false
      }
      const targetNode = parentNodes.find((n) => n.id === edge.target)
      // A family target accepts the input type of any of its variants.
      const targetTypes = targetNode
        ? overloadInputTypes(
            targetNode.data as NodeDefinitions,
            handleIdToIndex(edge.targetHandle as string)
          )
        : []
      if (
        !sourceTypes(edge).some((type) =>
          targetTypes.some((targetType) =>
            isTypeCompatible(
              type,
              targetType,
              (targetNode?.data as NodeDefinitions)?.type_matching
            )
          )
        )
      ) {
        removedCount++
        return false
      }
    }

    return true
  })

  return [validEdges, removedCount]
}
