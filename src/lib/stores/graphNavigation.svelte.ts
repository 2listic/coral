import type { Edge, Node } from '@xyflow/svelte'
import {
  getEdgesSnapshot,
  getNodesSnapshot,
  setEdges,
  setNodes,
  updateLastNodeId,
} from './nodes.svelte'
import {
  addNetworkNode,
  documentScope,
  rootCanvasRegistry,
  getNetworkNodeDefinition,
  isNodeInNetworkNodes,
  removeNetworkNode,
} from './registryStore.svelte'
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
 * edges are loaded from the network node store and converted to @xyflow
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
  const networkNodeData =
    (backendNode || enclosingRegistry || targetNode.data.group_bindings) &&
    targetNode.data.value
      ? targetNode.data
      : getNetworkNodeDefinition(targetNode.data.name)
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
  const explicitGroup = Boolean(networkNodeData.group_bindings)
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
    const { nodes, edges } = child.current
    const index = parent.current.nodes.findIndex(
      ({ id }) => id === child.parentNodeId
    )
    const owner = parent.current.nodes[index]
    if (!isNetworkCanvasNode(owner))
      throw new Error('Missing parent subnetwork.')
    const updated = child.explicitGroup
      ? createNetworkNodeDefinition(
          child.label,
          nodes,
          edges,
          explicitGroupExposure(nodes, edges)
        )
      : createNetworkNodeDefinition(child.label, nodes, edges)
    const parentEdges = parent.current.edges
    const stage = child.forwardsConfigurationInputs
      ? stageInterface(owner.data, nodes, edges)
      : undefined
    if (stage) remapStageEdges(parentEdges, owner.id, owner.data, stage)
    if (child.explicitGroup) {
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
              `Restore connected port ${port} before saving the linked workflow.`
            )
          if (side === 'source') edge.sourceHandle = `${prefix}-${next}`
          else edge.targetHandle = `${prefix}-${next}`
        }
      }
    }
    parent.current.nodes[index] = {
      ...owner,
      data: {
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
            }),
        ...(child.explicitGroup && {
          group_bindings: updated.group_bindings,
          group_ports: updated.group_ports,
        }),
        value: { ...owner.data.value, workflow: updated.value.workflow },
      },
    }
  }
  const { nodes, edges } = contexts[0].current
  return { ...parseGraphWithQualifiedIds(nodes, edges), version: 1 as const }
}

/**
 * Navigates back to the parent graph, persisting any edits made to the
 * current subnetwork.
 *
 * The current canvas is snapshotted and used to rebuild the network node
 * definition. The parent context's canvas node is then updated with the
 * new definition (arguments, inputs, outputs) so the interface reflects
 * any structural changes made while editing.
 *
 * An empty backend-owned workflow returns to the parent without rebuilding
 * its node. Empty reusable subnetworks are removed from the parent and store.
 */
export const loadParentGraph = async (): Promise<void> => {
  // Can't go back from the root context.
  if (!graphStackState.canGoBack) {
    return
  }

  // Snapshot any unsaved edits from the live canvas into the current context.
  graphStackState.syncCurrent()

  const currentContext = graphStackState.getTopContext()
  const parentContext = graphStackState.getParentContext()
  if (!currentContext || !parentContext) {
    return
  }

  try {
    const owner = parentContext.current.nodes.find(
      (node) => node.id === currentContext.parentNodeId
    )
    const ownsWorkflow =
      isNetworkCanvasNode(owner) &&
      Boolean(
        (currentContext.registry || currentContext.explicitGroup) &&
          owner.data.value
      )
    if (
      currentContext.current.nodes.length === 0 &&
      !currentContext.explicitGroup
    ) {
      if (ownsWorkflow) {
        graphStackState.collapseToParent(parentContext)
        applyCanvasState(
          parentContext.current.nodes,
          parentContext.current.edges
        )
        return
      }

      // Remove an empty reusable node from the parent and the store.
      if (
        currentContext.originalName &&
        isNodeInNetworkNodes(currentContext.originalName)
      ) {
        await removeNetworkNode(currentContext.originalName)
      }

      const removedIds = parentContext.current.nodes
        .filter((node) =>
          matchesInstance(
            node,
            currentContext.parentNodeId,
            currentContext.originalName
          )
        )
        .map((node) => node.id)
      const parentNodes = cloneNodes(parentContext.current.nodes).filter(
        (node) => !removedIds.includes(node.id)
      )
      const parentEdges = cloneEdges(parentContext.current.edges).filter(
        (edge) =>
          !removedIds.includes(edge.source) && !removedIds.includes(edge.target)
      )

      graphStackState.collapseToParent({
        ...parentContext,
        current: { nodes: parentNodes, edges: parentEdges },
      })
      applyCanvasState(parentNodes, parentEdges)
      toastState.add({
        message: `Removed empty subnetwork "${currentContext.label}"`,
        timeout: 2500,
      })
      return
    }

    // Rebuild the network node definition from the current subnetwork's graph.
    const child = [
      currentContext.label,
      currentContext.current.nodes,
      currentContext.current.edges,
    ] as const
    const updatedNetworkNode = currentContext.explicitGroup
      ? createNetworkNodeDefinition(
          ...child,
          explicitGroupExposure(
            currentContext.current.nodes,
            currentContext.current.edges
          )
        )
      : createNetworkNodeDefinition(...child)
    const stage =
      ownsWorkflow && currentContext.forwardsConfigurationInputs
        ? stageInterface(
            owner.data,
            currentContext.current.nodes,
            currentContext.current.edges
          )
        : undefined
    if (ownsWorkflow) {
      updatedNetworkNode.type = owner.data.type
      if (currentContext.usesRegistryPorts) {
        updatedNetworkNode.arguments = stage?.arguments ?? owner.data.arguments
        updatedNetworkNode.inputs = stage?.inputs ?? owner.data.inputs
        updatedNetworkNode.outputs = owner.data.outputs
      }
      updatedNetworkNode.value = {
        ...owner.data.value,
        workflow: updatedNetworkNode.value.workflow,
      }
    }

    // If the name changed during editing, remove the stale store entry.
    if (
      !ownsWorkflow &&
      currentContext.originalName &&
      currentContext.originalName !== updatedNetworkNode.name &&
      isNodeInNetworkNodes(currentContext.originalName)
    ) {
      await removeNetworkNode(currentContext.originalName)
    }

    // Persist the updated definition to the network nodes store.
    if (!ownsWorkflow)
      await addNetworkNode(updatedNetworkNode.name, updatedNetworkNode)

    // Update the subnetwork's canvas node in the parent context so its
    // handle interface (arguments, inputs, outputs) stays in sync.
    const updatedIds: string[] = []
    const parentNodes = cloneNodes(parentContext.current.nodes).map((node) => {
      if (
        !isNetworkCanvasNode(node) ||
        !matchesInstance(
          node,
          currentContext.parentNodeId,
          ownsWorkflow ? null : currentContext.originalName
        )
      ) {
        return node
      }

      updatedIds.push(node.id)
      return {
        ...node,
        data: {
          ...node.data,
          name: updatedNetworkNode.name,
          ...(ownsWorkflow && { value: updatedNetworkNode.value }),
          arguments: updatedNetworkNode.arguments,
          inputs: updatedNetworkNode.inputs,
          outputs: updatedNetworkNode.outputs,
          ...(currentContext.explicitGroup && {
            group_bindings: updatedNetworkNode.group_bindings,
            group_ports: updatedNetworkNode.group_ports,
          }),
          ...(stage && { stage_inputs: stage.stage_inputs }),
        },
      }
    })

    if (
      !currentContext.parentNodeId ||
      !updatedIds.includes(currentContext.parentNodeId)
    ) {
      throw new Error('Parent subnetwork node was not found.')
    }

    // Remove edges that became stale because the subnetwork interface changed
    // (out-of-bounds handle indices or type mismatches after boundary rebuild).
    let restoredEdges = cloneEdges(parentContext.current.edges)
    if (stage && isNetworkCanvasNode(owner))
      remapStageEdges(restoredEdges, owner.id, owner.data, stage)
    if (currentContext.explicitGroup && isNetworkCanvasNode(owner)) {
      for (const { direction, port } of Object.values(
        currentContext.lockedGroupPorts ?? {}
      )) {
        if (!updatedNetworkNode.group_ports?.[direction].includes(port))
          throw new Error('Restore the exposed port before leaving this group.')
      }
      restoredEdges = restoredEdges.map((edge) => {
        for (const [side, direction, prefix] of [
          ['source', 'outputs', 'output'],
          ['target', 'inputs', 'input'],
        ] as const) {
          if (edge[side] !== owner.id) continue
          const port =
            owner.data.group_ports![direction][
              handleIdToIndex(edgeHandle(edge, side))
            ]
          const next = updatedNetworkNode.group_ports![direction].indexOf(port)
          if (next < 0)
            throw new Error(
              'Restore the connected port before leaving this group.'
            )
          if (side === 'source') edge.sourceHandle = `${prefix}-${next}`
          else edge.targetHandle = `${prefix}-${next}`
        }
        return edge
      })
    }
    const [validParentEdges, removedEdgesCount] = filterInstanceEdges(
      restoredEdges,
      parentNodes,
      updatedIds,
      updatedNetworkNode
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
      message: `Saved changes to subnetwork "${updatedNetworkNode.name}"`,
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

/**
 * Renames the current subnetwork in place without navigating away.
 *
 * Re-creates the network node definition under the new name, removes the
 * old store entry if the name changed, and updates both the top context
 * and the parent context's canvas node so everything stays in sync.
 *
 * @param name - The new name for the current subnetwork.
 * @throws If the name is empty.
 * @throws {UnresolvedOverloadError} If a family inside has more or fewer than one variant left.
 */
export const renameCurrentSubnetwork = async (name: string): Promise<void> => {
  // Only works when inside a subnetwork.
  if (!graphStackState.canGoBack) {
    return
  }

  const trimmedName = name.trim()
  if (!trimmedName) {
    throw new Error('Subnetwork name cannot be empty.')
  }

  const currentContext = graphStackState.getTopContext()
  if (!currentContext) {
    return
  }

  if (trimmedName === currentContext.label) {
    return
  }

  // Flush any unsaved canvas edits into the top context before rebuilding the
  // definition — otherwise changes made since the last navigation sync are lost.
  graphStackState.syncCurrent()

  // Re-read the top context: syncCurrent() just replaced it in the stack.
  const refreshedCurrentContext = graphStackState.getTopContext()
  const parentContext = graphStackState.getParentContext()
  if (!refreshedCurrentContext || !parentContext) {
    return
  }

  const owner = parentContext.current.nodes.find(
    (node) => node.id === refreshedCurrentContext.parentNodeId
  )
  if (
    isNetworkCanvasNode(owner) &&
    (refreshedCurrentContext.registry ||
      refreshedCurrentContext.explicitGroup) &&
    owner.data.value
  ) {
    graphStackState.updateParentContext({
      current: {
        ...parentContext.current,
        nodes: parentContext.current.nodes.map((node) =>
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
    return
  }

  // Rebuild the full network node definition under the new name.
  // createNetworkNodeDefinition recomputes arguments/inputs/outputs from the
  // boundary analysis, so this is not a simple key rename in the store.
  if (refreshedCurrentContext.current.nodes.length === 0) return
  let updatedNetworkNode: SubGraphNodeDefinition
  try {
    updatedNetworkNode = createNetworkNodeDefinition(
      trimmedName,
      refreshedCurrentContext.current.nodes,
      refreshedCurrentContext.current.edges
    )
  } catch (error) {
    throw withOverloadAction(error, 'Cannot rename the subnetwork')
  }

  // Swap the store entry: remove the old key (if it exists) then write the new one.
  if (
    refreshedCurrentContext.originalName &&
    refreshedCurrentContext.originalName !== updatedNetworkNode.name &&
    isNodeInNetworkNodes(refreshedCurrentContext.originalName)
  ) {
    await removeNetworkNode(refreshedCurrentContext.originalName)
  }
  await addNetworkNode(updatedNetworkNode.name, updatedNetworkNode)

  // Patch the subnetwork's canvas node in the parent context.
  // The parent stores name + the full handle interface (arguments, inputs, outputs),
  // so all four fields must be updated together to keep handles in sync.
  const updatedIds: string[] = []
  const parentNodes = cloneNodes(parentContext.current.nodes).map((node) => {
    if (
      !isNetworkCanvasNode(node) ||
      !matchesInstance(
        node,
        refreshedCurrentContext.parentNodeId,
        refreshedCurrentContext.originalName
      )
    ) {
      return node
    }

    updatedIds.push(node.id)
    return {
      ...node,
      data: {
        ...node.data,
        name: updatedNetworkNode.name,
        arguments: updatedNetworkNode.arguments,
        inputs: updatedNetworkNode.inputs,
        outputs: updatedNetworkNode.outputs,
      },
    }
  })

  const [parentEdges, removed] = filterInstanceEdges(
    parentContext.current.edges,
    parentNodes,
    updatedIds,
    updatedNetworkNode
  )
  if (removed)
    toastState.add({
      message: `Removed ${removed} edge${removed === 1 ? '' : 's'} — subnetwork interface changed`,
      type: 'error',
    })
  // Persist both sides of the rename: parent canvas node and current breadcrumb label.
  graphStackState.updateParentContext({
    current: { nodes: parentNodes, edges: parentEdges },
  })
  graphStackState.updateTopContext({
    label: updatedNetworkNode.name,
    originalName: updatedNetworkNode.name,
  })
}

// ── Private helpers ────────────────────────────────────────────────────────────

function matchesInstance(
  node: Node,
  owner: string | null,
  name: string | null
): boolean {
  return (
    node.id === owner ||
    (name !== null &&
      isNetworkCanvasNode(node) &&
      node.data.type === TypeField.CORAL_NETWORK &&
      !node.data.group_bindings &&
      node.data.name === name)
  )
}

function filterInstanceEdges(
  edges: Edge[],
  nodes: Node[],
  ids: string[],
  definition: SubGraphNodeDefinition
): [Edge[], number] {
  let valid = edges
  for (const id of ids)
    [valid] = filterStaleParentEdges(valid, nodes, id, definition)
  return [valid, edges.length - valid.length]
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
 * Both cases arise when `analyzeNetworkBoundary` rebuilds the interface from scratch
 * (e.g. a free port was consumed internally, or argument order shifted due to new nodes).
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
