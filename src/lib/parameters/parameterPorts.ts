import type { ParameterLeaf, ParameterTree } from '../types/parameterTypes'
import {
  ConnectionType,
  Type,
  isSubGraphNodeDefinition,
  type Argument,
  type NodeDefinitions,
  type Network,
  type ParameterExposure,
  type ParameterFileMetadata,
  type ParameterPortType,
  type StandardNodeDefinition,
} from '../types/nodeTypes'
import { handleIdToIndex, parameterHandlePath } from '../graph/handleIds'
import { isParameterLeaf } from './parameterFileFormat'

/**
 * Whether an input handle binds backend configuration, which takes an exact scalar type.
 * @param data - Node definition owning the handle.
 * @param handle - Target handle id.
 * @returns True for an exposed parameter input, a forwarded workflow input, or an input argument with a `configuration_path`.
 */
export const isConfigurationInput = (
  data: NodeDefinitions,
  handle: string | null | undefined
): boolean => {
  const port = parameterHandlePath(handle)
  if (!port) return configurationInputPath(data, handle) !== undefined
  return (
    port.direction === 'input' &&
    (('configuration_exposures' in data &&
      Boolean(data.configuration_exposures)) ||
      ('workflow_inputs' in data &&
        Boolean(data.workflow_inputs) &&
        port.path[0] === '$workflow'))
  )
}

/**
 * Returns the configuration leaf an input handle stands for.
 * @param data - Node definition owning the handle.
 * @param handle - Target handle id.
 * @returns The path of a parameter input handle, the `configuration_path` of the input argument at an ordinary handle, or undefined for an input bound to no leaf.
 */
export const configurationInputPath = (
  data: NodeDefinitions,
  handle: string | null | undefined
): string[] | undefined => {
  const port = parameterHandlePath(handle)
  if (port) return port.direction === 'input' ? port.path : undefined
  if (!handle?.startsWith('input-')) return undefined
  return data.arguments?.[data.inputs?.[handleIdToIndex(handle)] ?? -1]
    ?.configuration_path
}

/** Returns the frontend port type implied by a parameter template description. */
export const parameterPortType = (
  patternDescription: string | undefined
): ParameterPortType => {
  const description = patternDescription?.trim() ?? ''
  if (description === '[Bool]') return 'bool'
  if (description.startsWith('[Integer')) {
    // Keep an int port when the declared range fits an int literal.
    const bounds = description.match(
      /^\[Integer\s+range\s+([+-]?\d+)\s*\.\.\.?\s*([+-]?\d+)/i
    )
    if (bounds && Number(bounds[1]) >= 0 && Number(bounds[2]) > 2147483647) {
      return 'unsigned int'
    }
    return 'int'
  }
  if (description.startsWith('[Double')) return 'double'
  return 'string'
}

/** Maps a frontend parameter type to the corresponding Coral scalar type. */
export const parameterPortCoralType = (type: ParameterPortType): Type => {
  return type === 'string' ? Type.STRING : (type as Type)
}

/** Returns the parameter leaf at a path, or null when the path is stale. */
export const parameterAtPath = (
  tree: ParameterTree,
  path: string[]
): ParameterLeaf | null => {
  let current: unknown = tree
  for (const segment of path) {
    if (!current || typeof current !== 'object') return null
    current = (current as Record<string, unknown>)[segment]
  }
  return isParameterLeaf(current) ? current : null
}

/** Returns a display label for a parameter path. */
export const parameterPathLabel = (path: string[]): string =>
  path.length ? path.join(' / ') : 'parameter'

/** Returns an exposure by path, comparing path segments rather than object identity. */
export const findParameterExposure = (
  exposures: ParameterExposure[] | undefined,
  path: string[]
): ParameterExposure | undefined =>
  exposures?.find(
    (exposure) =>
      exposure.path.length === path.length &&
      exposure.path.every((segment, index) => segment === path[index])
  )

/** Normalises metadata from older or hand-written graph files. */
export const normalizeParameterExposures = (
  exposures: unknown
): ParameterExposure[] => {
  if (!Array.isArray(exposures)) return []
  return exposures.flatMap((candidate) => {
    if (!candidate || typeof candidate !== 'object') return []
    const value = candidate as Partial<ParameterExposure>
    if (
      !Array.isArray(value.path) ||
      !value.path.every((segment) => typeof segment === 'string') ||
      (!value.input && !value.output)
    ) {
      return []
    }
    const type =
      typeof value.type === 'string' && value.type ? value.type : 'string'
    return [
      {
        path: [...value.path],
        ...(type === 'selection' &&
          value.choices && { choices: [...value.choices] }),
        type,
        input: Boolean(value.input),
        output: Boolean(value.output),
      },
    ]
  })
}

/**
 * Normalises a parameter-file marker for the graph: valid exposures only.
 * @param marker - The marker as found in node data or a graph file.
 * @returns A fresh marker, sharing nothing with the input.
 */
export const normalizeParameterFile = (
  marker: ParameterFileMetadata
): ParameterFileMetadata => ({
  exposures: normalizeParameterExposures(marker.exposures),
})

/** Converts a parameter exposure into a normal graph argument descriptor. */
export const parameterExposureArgument = (
  exposure: ParameterExposure
): Argument => ({
  connection_type:
    exposure.input && exposure.output
      ? ConnectionType.PASSTHROUGH
      : exposure.input
        ? ConnectionType.INPUT
        : ConnectionType.OUTPUT,
  name: parameterPathLabel(exposure.path),
  type: parameterPortCoralType(exposure.type),
  ...(exposure.choices && { choices: exposure.choices }),
})

/**
 * Collects the node's file, configuration and embedded workflow ports.
 * @param data - Canvas node data enriched with its registry capabilities.
 * @returns Typed parameter ports with their stable handle paths.
 */
export const nodeParameterExposures = (
  data: Pick<
    StandardNodeDefinition,
    | 'parameter_bindings'
    | 'configuration_exposures'
    | 'workflow_inputs'
    | 'value'
  >
): ParameterExposure[] => {
  const exposures = normalizeParameterExposures(
    (data.configuration_exposures ?? data.parameter_bindings)?.exposures
  )
  if (data.workflow_inputs && data.value?.workflow) {
    exposures.push(...workflowParameterInputs(data.value as Network))
  }
  return exposures
}

/** Returns the virtual inputs of a parameter-file node in persisted order. */
export const parameterInputExposures = (
  data: StandardNodeDefinition
): ParameterExposure[] =>
  nodeParameterExposures(data).filter((exposure) => exposure.input)

/** Returns the virtual outputs of a parameter-file node in persisted order. */
export const parameterOutputExposures = (
  data: StandardNodeDefinition
): ParameterExposure[] =>
  nodeParameterExposures(data).filter((exposure) => exposure.output)

/**
 * Groups exposures by their section (every path segment but the last), in
 * the order each section first appears.
 *
 * @param exposures - The exposures, in persisted order.
 * @returns One group per section, with its exposures in persisted order.
 */
export const groupExposuresBySection = (
  exposures: ParameterExposure[]
): { section: string[]; exposures: ParameterExposure[] }[] => {
  const groups = new Map<
    string,
    { section: string[]; exposures: ParameterExposure[] }
  >()
  for (const exposure of exposures) {
    const section = exposure.path.slice(0, -1)
    const key = JSON.stringify(section)
    if (!groups.has(key)) groups.set(key, { section, exposures: [] })
    groups.get(key)!.exposures.push(exposure)
  }
  return [...groups.values()]
}

export const parameterExposureForHandle = (
  data: StandardNodeDefinition,
  handle: string | null | undefined,
  direction: 'input' | 'output'
): ParameterExposure | null => {
  const parsed = parameterHandlePath(handle)
  if (!parsed || parsed.direction !== direction) return null
  const exposures =
    direction === 'input'
      ? parameterInputExposures(data)
      : parameterOutputExposures(data)
  return findParameterExposure(exposures, parsed.path) ?? null
}

// ── Private helpers ──

function workflowParameterInputs(
  network: Network,
  prefix = ''
): ParameterExposure[] {
  const { nodes, edges } = network.workflow
  const wired = new Set(
    Object.values(edges).flatMap((edge) => {
      const handle = parameterHandlePath(edge.target_handle)
      return handle?.direction === 'input'
        ? [JSON.stringify([String(edge.target), ...handle.path])]
        : []
    })
  )
  return Object.entries(nodes)
    .sort(([a], [b]) => Number(a) - Number(b))
    .flatMap(([key, node]) => {
      const address = prefix + key
      if (isSubGraphNodeDefinition(node)) {
        return workflowParameterInputs(node.value, address + '_')
      }
      return normalizeParameterExposures(
        (node.configuration_exposures ?? node.parameter_bindings)?.exposures
      )
        .filter(
          (port) =>
            port.input && !wired.has(JSON.stringify([key, ...port.path]))
        )
        .map((port) => ({
          ...port,
          output: false,
          path: ['$workflow', address, ...port.path],
        }))
    })
}
