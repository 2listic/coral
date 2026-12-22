import { getEdges, getNodes } from '../stores/nodes.svelte'
import { graphStackState, type GraphContext } from '../stores/graphStack.svelte'
import { edgeHandle, handleIdToIndex } from './handleIds'
import { portId } from './networkNode'
import type {
  LeanStandardNode,
  NodeDefinitions,
  SubGraphNodeDefinition,
} from '../types/nodeTypes'

// Follow ordinary File connections across transparent group boundaries.
export function* connectedFiles(
  id: string,
  input: boolean,
  port: string,
  levelsUp = 0,
  contexts?: GraphContext[]
) {
  const side = input ? 'target' : 'source'
  const other = input ? 'source' : 'target'
  const direction = input ? 'inputs' : 'outputs'
  const opposite = input ? 'outputs' : 'inputs'
  const contextAt = (depth: number) =>
    contexts ? contexts.at(-1 - depth) : graphStackState.getParentContext(depth)
  let context = contextAt(levelsUp)
  let nodes = contexts || levelsUp ? (context?.current.nodes ?? []) : getNodes()
  let edges = contexts || levelsUp ? (context?.current.edges ?? []) : getEdges()

  for (let depth = levelsUp + 1; context; depth++) {
    const current = nodes.find((node) => node.id === id)
    if (!current) return
    const matching = edges.filter(
      (e) =>
        e[side] === id &&
        portId(
          current.data as NodeDefinitions,
          direction,
          edgeHandle(e, side)
        ) === port
    )
    for (const edge of matching) {
      let peer = nodes.find((node) => node.id === edge[other])?.data as
        | LeanStandardNode
        | SubGraphNodeDefinition
        | undefined
      let index = handleIdToIndex(edgeHandle(edge, other))
      while (peer && 'group_bindings' in peer && peer.group_bindings) {
        const endpoint = peer.group_bindings[opposite][index]
        if (!endpoint) {
          peer = undefined
          break
        }
        const child = Object.entries(peer.value.workflow.nodes).find(
          ([key, n]) => (n.stable_id ?? key) === endpoint.node
        )?.[1]
        peer = child
        index =
          child && 'group_ports' in child
            ? (child.group_ports?.[opposite].indexOf(endpoint.port) ?? -1)
            : -1
      }
      if (peer) yield peer
    }
    const parentId = context.parentNodeId
    context = contextAt(depth)
    if (!context || !parentId) return
    const group = context.current.nodes.find((node) => node.id === parentId)
      ?.data as SubGraphNodeDefinition | undefined
    const index = group?.group_bindings?.[direction].findIndex(
      (endpoint) =>
        endpoint.node === (current.data.stable_id ?? id) &&
        endpoint.port === port
    )
    const outerPort =
      index === undefined ? undefined : group?.group_ports?.[direction][index]
    if (outerPort === undefined) return
    id = parentId
    port = outerPort
    nodes = context.current.nodes
    edges = context.current.edges
  }
}
