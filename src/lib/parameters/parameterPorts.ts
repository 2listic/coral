import type { ParameterLeaf, ParameterTree } from '../types/parameterTypes'
import {
  ConnectionType,
  Type,
  type Argument,
  type NodeDefinitions,
  type ParameterExposure,
  type ParameterFileMetadata,
  type ParameterPortType,
  type StandardNodeDefinition,
} from '../types/nodeTypes'
import { portIndex, portName } from '../graph/handleIds'
import {
  configurationExposures,
  configurationInstancePorts,
} from '../../../protocol/workflow.mjs'
import {
  isBooleanParameter,
  isParameterLeaf,
  isSelectionParameter,
  parameterSelectionOptions,
  parameterTreeAtPath,
} from './parameterFileFormat'

/**
 * Whether an input handle binds backend configuration, which takes an exact scalar type.
 * @param data - Node definition owning the handle.
 * @param handle - Target handle id.
 * @returns True for an exposed parameter input or an input argument with a `configuration_path`.
 */
export const isConfigurationInput = (
  data: NodeDefinitions,
  handle: string | null | undefined
): boolean => {
  const port = parameterExposureForHandle(data, handle, 'input')
  if (port)
    return 'configuration_exposures' in data && !!data.configuration_exposures
  return configurationInputPath(data, handle) !== undefined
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
  const port = parameterExposureForHandle(data, handle, 'input')
  if (port) return port.path
  if (!handle) return undefined
  return data.arguments?.[
    data.inputs?.[portIndex(data, 'inputs', handle)] ?? -1
  ]?.configuration_path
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

/** Match the port to the field's declared editor, native pattern or saved domain. */
export function parameterExposureForField(
  parameters: ParameterTree,
  path: string[],
  leaf: ParameterLeaf,
  previous?: ParameterExposure
): ParameterExposure {
  const choices = isSelectionParameter(leaf)
    ? parameterSelectionOptions(
        parameterTreeAtPath(parameters, path.slice(0, -1)) ?? {},
        leaf
      )
    : previous?.choices
  const type =
    leaf.editor?.port_type ??
    (choices
      ? 'selection'
      : (previous?.type ??
        (isBooleanParameter(leaf)
          ? 'bool'
          : leaf.editor
            ? ({ integer: 'int', number: 'double' }[leaf.editor.kind] ??
              'string')
            : parameterPortType(leaf.pattern_description))))
  return {
    ...previous,
    path: [...path],
    ...(choices && { choices: [...choices] }),
    type,
    input: previous?.input ?? false,
    output: previous?.output ?? false,
  }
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

/** Allocate an ID only on first exposure. The leaf path and visible label may change independently. */
export function assignParameterPortIds(
  data: NodeDefinitions,
  exposures: ParameterExposure[]
) {
  const reserved = (side: 'inputs' | 'outputs') =>
    (data[side] ?? []).map((_, i) => portName(data, side, i))
  return configurationExposures(
    configurationInstancePorts(exposures, {
      inputs: reserved('inputs'),
      outputs: reserved('outputs'),
    })
  )
}

export function parameterPortId(
  exposure: ParameterExposure,
  direction: 'input' | 'output'
) {
  const id = exposure[`${direction}_port_id`]
  if (!id)
    throw new Error(
      `Missing ${direction} port ID for ${parameterPathLabel(exposure.path)}.`
    )
  return id
}

/** Clone internal editor metadata without deriving an ID from the current path. */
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
        ...(value.input &&
          value.input_port_id && { input_port_id: value.input_port_id }),
        ...(value.output &&
          value.output_port_id && { output_port_id: value.output_port_id }),
        ...(value.input &&
          value.input_name && { input_name: value.input_name }),
        ...(value.output &&
          value.output_name && { output_name: value.output_name }),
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
 * Collects the node's file and configuration ports.
 * @param data - Canvas node data enriched with its registry capabilities.
 * @returns Typed parameter ports and the configuration paths they address.
 */
export const nodeParameterExposures = (
  data:
    | NodeDefinitions
    | Pick<
        StandardNodeDefinition,
        'parameter_bindings' | 'configuration_exposures'
      >
): ParameterExposure[] =>
  normalizeParameterExposures(
    (
      ('configuration_exposures' in data
        ? data.configuration_exposures
        : undefined) ??
      ('parameter_bindings' in data ? data.parameter_bindings : undefined)
    )?.exposures
  )

/** Returns the virtual inputs of a parameter-file node in persisted order. */
export const parameterInputExposures = (
  data: StandardNodeDefinition
): ParameterExposure[] =>
  nodeParameterExposures(data).filter((exposure) => exposure.input)

export function legacyParameterResource(
  data: StandardNodeDefinition,
  stageType?: string
) {
  if (data.parameter_resource) return data.parameter_resource
  if (data.parameter_bindings && stageType && typeof data.value === 'string')
    return { target_type: stageType, resource_id: data.value }
}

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
  data: Parameters<typeof nodeParameterExposures>[0],
  handle: string | null | undefined,
  direction: 'input' | 'output'
): ParameterExposure | null => {
  if (!handle) return null
  return (
    nodeParameterExposures(data).find(
      (entry) => entry[direction] && entry[`${direction}_port_id`] === handle
    ) ?? null
  )
}
