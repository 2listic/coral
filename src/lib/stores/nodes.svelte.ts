import { SvelteSet } from 'svelte/reactivity'
import { initialNodes, initialEdges } from '../data/flowData'
import { setLastNodeId, getNextNodeId } from './nodeIdCounter.svelte'
export { getNextNodeId }
import type { Node, Edge } from '@xyflow/svelte'
import { nearestFreePosition } from '../graph/nodePlacement'

// ============= Nodes and edges states (on the canvas) ================
/**
 * Svelte internal nodes and edges states
 */
let nodes = $state.raw(initialNodes)
let edges = $state.raw(initialEdges)
// One-shot bookkeeping for nodes whose dimensions XYFlow has not measured yet.
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- not read reactively
const pendingPlacements = new Map<
  string,
  { anchor: Node['position']; node: Node }
>()

const isMeasured = (node: Node) =>
  (node.width ?? node.measured?.width ?? 0) > 0 &&
  (node.height ?? node.measured?.height ?? 0) > 0

const peersOf = (node: Node, candidates: Node[]) =>
  candidates.filter(
    (other) => other.id !== node.id && other.parentId === node.parentId
  )

/**
 * Get the current nodes in the flow editor
 * @remarks Returns reactive state - changes will trigger UI updates
 * @returns {Node[]} Array of flow nodes
 */
export const getNodes = (): Node[] => nodes

/**
 * Get the current edges in the flow editor
 * @remarks Returns reactive state - changes will trigger UI updates
 * @returns {Edge[]} Array of flow edges
 */
export const getEdges = (): Edge[] => edges

/**
 * Get a plain snapshot of the current nodes for serialization/computation
 * @remarks Returns non-reactive snapshot
 * @returns {Node[]} Plain array of flow nodes
 */
export const getNodesSnapshot = (): Node[] => {
  return $state.snapshot(getNodes()) as unknown as Node[]
}

/**
 * Get a plain snapshot of the current edges for serialization/computation
 * @remarks Returns non-reactive snapshot
 * @returns {Edge[]} Plain array of flow edges
 */
export const getEdgesSnapshot = (): Edge[] => {
  return $state.snapshot(getEdges()) as unknown as Edge[]
}

/**
 * Replace all nodes in the flow editor
 * @param {Node[]} newNodes - Array of nodes to set
 */
export const setNodes = (newNodes: Node[]): void => {
  if (pendingPlacements.size) {
    const updated = [...newNodes]
    for (const [id, pending] of pendingPlacements) {
      const index = updated.findIndex((node) => node.id === id)
      const current = updated[index]
      if (
        !current ||
        current.dragging ||
        current.position.x !== pending.node.position.x ||
        current.position.y !== pending.node.position.y ||
        (current.position !== pending.node.position &&
          current.data !== pending.node.data)
      ) {
        pendingPlacements.delete(id)
      } else if (isMeasured(current)) {
        pendingPlacements.delete(id)
        const position = nearestFreePosition(
          { ...current, position: pending.anchor },
          peersOf(current, updated)
        )
        if (
          position.x !== current.position.x ||
          position.y !== current.position.y
        )
          updated[index] = { ...current, position }
      }
    }
    nodes = updated
    return
  }
  nodes = newNodes
}

/**
 * Remove a node and all connected edges from the flow editor
 * @param {string} nodeId - ID of the node to remove
 */
export const removeNode = (nodeId: string): void => {
  pendingPlacements.delete(nodeId)
  nodes = nodes.filter((node) => node.id !== nodeId)
  edges = edges.filter(
    (edge) => edge.source !== nodeId && edge.target !== nodeId
  )
}

/**
 * Remove multiple nodes and all edges connected to any of them in a single state update.
 * @param {string[]} nodeIds - IDs of the nodes to remove
 */
export const removeNodes = (nodeIds: string[]): void => {
  const idSet = new SvelteSet(nodeIds)
  for (const id of idSet) pendingPlacements.delete(id)
  nodes = nodes.filter((node) => !idSet.has(node.id))
  edges = edges.filter(
    (edge) => !idSet.has(edge.source) && !idSet.has(edge.target)
  )
}

/**
 * Replace all edges in the flow editor
 * @param {Edge[]} newEdges - Array of edges to set
 */
export const setEdges = (newEdges: Edge[]): void => {
  edges = newEdges
}

/**
 * Append a single node to the flow editor
 * @param {Node} node - The node to add
 */
export const addNode = (node: Node): void => {
  const placed = {
    ...node,
    position: nearestFreePosition(node, peersOf(node, nodes)),
  }
  if (!isMeasured(placed))
    pendingPlacements.set(node.id, { anchor: node.position, node: placed })
  nodes = [...nodes, placed]
}

/**
 * Append a single edge to the flow editor
 * @param {Edge} edge - The edge to add
 */
export const addEdge = (edge: Edge): void => {
  edges = [...edges, edge]
}

/**
 * Sync the ID counter to the highest node ID in the current graph.
 * Call this after loading a graph so new nodes don't collide with existing ones.
 */
export const updateLastNodeId = (): void => {
  setLastNodeId(
    nodes.reduce((max, node) => Math.max(max, parseInt(node.id)), -1)
  )
}
updateLastNodeId() // Initialize counter from current nodes
