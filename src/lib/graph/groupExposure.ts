import { instancePortId } from '../../../protocol/dynamicPorts.mjs'
import type { Connection, Edge, Node } from '@xyflow/svelte'
import type { GroupPortDirection, NodeDefinitions } from '../types/nodeTypes'
import { edgeHandle } from './handleIds'
import {
  isShareableGroupOutput,
  portId,
  type GroupExposure,
} from './networkNode'

/** Canvas-only preferences. The group serializes these as boundary bindings. */
type ExposedNode = Node & { data: { group_exposure?: Record<string, string> } }

export const directionFor = (handle: string): GroupPortDirection =>
  handle.startsWith('output-') || handle.startsWith('parameter-output-')
    ? 'outputs'
    : 'inputs'

/** An instance file keeps its identity when another declared file is removed. */
export function instanceFilePort(
  data: NodeDefinitions,
  direction: GroupPortDirection,
  port?: string
) {
  if (!port) return
  const files =
    direction === 'inputs'
      ? 'file_inputs' in data
        ? data.file_inputs
        : undefined
      : 'file_outputs' in data
        ? data.file_outputs
        : undefined
  return files?.find((entry, i) => instancePortId(entry, direction, i) === port)
}

export function instanceFilePortKey(
  data: NodeDefinitions,
  direction: GroupPortDirection,
  handle: string
) {
  const id = portId(data, direction, handle)
  return instanceFilePort(data, direction, id) === undefined ? undefined : id
}

const exposureKey = (data: NodeDefinitions, handle: string) => {
  const direction = directionFor(handle)
  return JSON.stringify([direction, portId(data, direction, handle)])
}

export const groupPortKey = (node: Node, handle: string) =>
  `${node.id}::${exposureKey(node.data as NodeDefinitions, handle)}`

/**
 * Returns the lock on a handle of the open group level, if it still applies.
 *
 * @param locks - The open level's `lockedGroupPorts`.
 * @param node - The node owning the handle.
 * @param handle - The handle id.
 * @returns The lock, or undefined when there is none or the handle no longer carries its exposure.
 */
export function groupPortLock<Lock extends { port: string }>(
  locks: Record<string, Lock> | undefined,
  node: Node,
  handle: string
): Lock | undefined {
  const lock = locks?.[groupPortKey(node, handle)]
  // A locked handle always carries the mark of its port; without it the key belongs to a removed node whose id was reused.
  return lock && getGroupExposure(node, handle) === lock.port ? lock : undefined
}

export function getGroupExposure(node: Node, handle: string) {
  return (node as ExposedNode).data.group_exposure?.[
    exposureKey(node.data as NodeDefinitions, handle)
  ]
}

export function setGroupExposure(
  node: Node,
  handle: string,
  value: string | undefined
): Node {
  const group_exposure = { ...(node as ExposedNode).data.group_exposure }
  const key = exposureKey(node.data as NodeDefinitions, handle)
  if (value === undefined) delete group_exposure[key]
  else group_exposure[key] = value
  return { ...node, data: { ...node.data, group_exposure } }
}

export const connectionPorts = (connection: Connection | Edge) =>
  [
    [connection.source, edgeHandle(connection, 'source')],
    [connection.target, edgeHandle(connection, 'target')],
  ] as const

export function groupPortUses(edges: Edge[], nodeId: string, handle: string) {
  const side = directionFor(handle) === 'outputs' ? 'source' : 'target'
  return edges.filter(
    (edge) => edge[side] === nodeId && edgeHandle(edge, side) === handle
  ).length
}

export function explicitGroupExposure(
  nodes: Node[],
  edges: Edge[]
): GroupExposure {
  const exposed: GroupExposure = new Map()
  for (const node of nodes) {
    const data = node.data as NodeDefinitions
    const marks = (node as ExposedNode).data.group_exposure
    for (const [encoded, id] of Object.entries(marks ?? {})) {
      const [direction, named] = JSON.parse(encoded) as [
        GroupPortDirection,
        string,
      ]
      const prefix = direction.slice(0, -1)
      const handle = named.startsWith('parameter-')
        ? named
        : data[direction]
            .map((_, i) => `${prefix}-${i}`)
            .find((candidate) => exposureKey(data, candidate) === encoded)
      if (!handle) continue
      const used = groupPortUses(edges, node.id, handle)
      if (
        direction === 'outputs'
          ? isShareableGroupOutput(data, handle, used)
          : !used
      )
        exposed.set(`${node.id}::${handle}`, id)
    }
  }
  return exposed
}

export function clearConnectedExposures(
  nodes: Node[],
  connection: Connection | Edge,
  edges: Edge[] = []
): Node[] {
  // The flow widget can invoke this callback before or after inserting the edge.
  const others = edges.filter(
    (edge) =>
      !(
        edge.source === connection.source &&
        edge.target === connection.target &&
        edgeHandle(edge, 'source') === edgeHandle(connection, 'source') &&
        edgeHandle(edge, 'target') === edgeHandle(connection, 'target')
      )
  )
  return nodes.map((node) =>
    connectionPorts(connection).reduce(
      (current, [id, handle]) =>
        id === current.id &&
        getGroupExposure(current, handle) !== undefined &&
        !isShareableGroupOutput(
          current.data as NodeDefinitions,
          handle,
          1 + groupPortUses(others, id, handle)
        )
          ? setGroupExposure(current, handle, undefined)
          : current,
      node
    )
  )
}
