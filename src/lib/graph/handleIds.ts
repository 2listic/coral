import type { Edge, Connection } from '@xyflow/svelte'
import type {
  NetworkEdge,
  NodeDefinitions,
  GroupPortDirection,
} from '../types/nodeTypes'

const PARAMETER_INPUT_PREFIX = 'parameter-input-'
const PARAMETER_OUTPUT_PREFIX = 'parameter-output-'

/** The same ID may name an input and an output (a pass-through). */
export function portName(
  data: NodeDefinitions,
  direction: GroupPortDirection,
  index: number
): string {
  const group = 'group_ports' in data && data.group_ports?.[direction][index]
  if (group) return group
  const argument = data[direction]?.[index]
  if (argument === -1) return 'self'
  const port = data.arguments?.[argument]
  if (!port)
    throw new Error(`Missing ${direction} port ${index} on ${data.type}.`)
  return port.port_id ?? port.name
}

/** Resolve a named endpoint in the current definition's presentation order. */
export function portIndex(
  data: NodeDefinitions,
  direction: GroupPortDirection,
  id: string
) {
  return (
    data[direction]?.findIndex((_, i) => portName(data, direction, i) === id) ??
    -1
  )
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
    portName(definitions[edge.source], 'outputs', edge.source_output!),
  targetHandle:
    edge.target_handle ??
    portName(definitions[edge.target], 'inputs', edge.target_input!),
})

/**
 * Creates the stable handle id of a parameter port.
 * @param direction - `'input'` or `'output'`.
 * @param path - Section names followed by the entry name.
 * @returns The handle id.
 */
export const parameterHandle = (
  direction: 'input' | 'output',
  path: string[]
): string => {
  const prefix =
    direction === 'input' ? PARAMETER_INPUT_PREFIX : PARAMETER_OUTPUT_PREFIX
  return `${prefix}${encodeURIComponent(JSON.stringify(path))}`
}

/**
 * Decodes a parameter handle id.
 * @param handle - Any handle id.
 * @returns The port's direction and parameter path, or null for an ordinary
 *   or malformed handle.
 */
export const parameterHandlePath = (
  handle: string | null | undefined
): { direction: 'input' | 'output'; path: string[] } | null => {
  if (!handle) return null
  const prefix = handle.startsWith(PARAMETER_INPUT_PREFIX)
    ? PARAMETER_INPUT_PREFIX
    : handle.startsWith(PARAMETER_OUTPUT_PREFIX)
      ? PARAMETER_OUTPUT_PREFIX
      : null
  if (!prefix) return null

  try {
    const path = JSON.parse(decodeURIComponent(handle.slice(prefix.length)))
    if (
      !Array.isArray(path) ||
      !path.every((part) => typeof part === 'string')
    ) {
      return null
    }
    return {
      direction: prefix === PARAMETER_INPUT_PREFIX ? 'input' : 'output',
      path,
    }
  } catch {
    return null
  }
}

/**
 * Whether a handle id belongs to a parameter port.
 * @param handle - Any handle id.
 * @returns True for a well-formed parameter handle.
 */
export const isParameterHandle = (handle: string | null | undefined): boolean =>
  parameterHandlePath(handle) !== null
