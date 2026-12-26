import type { Edge, Connection } from '@xyflow/svelte'
import type {
  NetworkEdge,
  NodeDefinitions,
  GroupPortDirection,
} from '../types/nodeTypes'

export function port(
  data: Pick<NodeDefinitions, 'inputs' | 'outputs'>,
  direction: GroupPortDirection,
  id: string
) {
  const ports = data[direction]
  return ports && Object.hasOwn(ports, id) ? ports[id] : undefined
}

/** Native workflow imports supply ordinals only at this boundary. */
export function nativePort(
  data: NodeDefinitions,
  direction: GroupPortDirection,
  index: number
) {
  const id = Object.keys(data[direction])[index]
  if (id === undefined)
    throw new Error(
      'Missing ' + direction + ' port ' + index + ' on ' + data.type + '.'
    )
  return id
}

export const edgeHandle = (
  edge: Pick<Edge, 'sourceHandle' | 'targetHandle'>,
  end: 'source' | 'target'
): string => {
  const id = end === 'source' ? edge.sourceHandle : edge.targetHandle
  if (!id) throw new Error(`Missing ${end} port ID.`)
  return id
}

// XYFlow embeds handle IDs in a quoted CSS attribute selector. Encode only
// unsafe IDs (including generated JSON group IDs) at the widget boundary.
const escapePrefix = '~port:'
export const widgetHandle = (id: string) =>
  id.startsWith(escapePrefix) || /["\\\r\n\f]/.test(id)
    ? escapePrefix + encodeURIComponent(id)
    : id
export const canvasHandle = (id: string) =>
  id.startsWith(escapePrefix)
    ? decodeURIComponent(id.slice(escapePrefix.length))
    : id

export function mapHandles<T extends Connection | Edge>(
  edge: T,
  convert: (id: string) => string
): T {
  const sourceHandle = edge.sourceHandle && convert(edge.sourceHandle)
  const targetHandle = edge.targetHandle && convert(edge.targetHandle)
  return sourceHandle === edge.sourceHandle &&
    targetHandle === edge.targetHandle
    ? edge
    : { ...edge, sourceHandle, targetHandle }
}

/** Translate native CORAL ordinals once, when importing their owning graph. */
export const protocolEdgeHandles = (
  edge: NetworkEdge,
  definitions: Record<string, NodeDefinitions>
) => ({
  sourceHandle:
    edge.source_handle ??
    nativePort(definitions[edge.source], 'outputs', edge.source_output!),
  targetHandle:
    edge.target_handle ??
    nativePort(definitions[edge.target], 'inputs', edge.target_input!),
})
