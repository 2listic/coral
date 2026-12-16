import { inheritedParameters } from '../parameters/configurationPreview'
import { preservesConfiguration } from '../parameters/configurationSchema'
import type { ParameterTree } from '../types/parameterTypes'
import {
  embeddedRegistry,
  registryBackend,
} from '../registry/registryValidator'
import { buildExportMeta } from './exportMeta'
/**
 * Utilities for creating and connecting nodes on the canvas.
 * Handles the drag-to-connect flow: resolving compatible node types,
 * building new nodes, and wiring edges.
 */

import type { Edge, Node, XYPosition } from '@xyflow/svelte'
import {
  ConnectionType,
  getBaseTypes,
  isOverloadNodeDefinition,
  isTypeCompatible,
  NodeType,
  SELF,
  type Argument,
  type NodeDefinitions,
  type StandardNodeDefinition,
} from '../types/nodeTypes'
import {
  elementaryValueConfiguration,
  primitiveConfiguration,
} from '../parameters/primitiveConfiguration'
import { getNextNodeId } from '../stores/nodeIdCounter.svelte'
import {
  handleIdToIndex,
  parameterHandle,
  parameterHandlePath,
} from './handleIds'
import {
  configurationInputPath,
  isConfigurationInput,
  parameterAtPath,
  parameterExposureForHandle,
  parameterPathLabel,
  parameterPortCoralType,
} from '../parameters/parameterPorts'
import {
  formatSuggestedNodeName,
  nodeOwnerDisplayName,
} from '../registry/nodePalette'
import {
  overloadInputTypes,
  overloadOutputTypes,
} from '../registry/overloadResolution'

import {
  isParameterLeaf,
  isParameterTree,
  isSelectionParameter,
  parameterSelectionOptions,
  parameterTreeAtPath,
} from '../parameters/parameterFileFormat'
import { instanceFilePort } from './groupExposure'
import { portId } from './networkNode'

/** Actual choices at a named or exposed canvas endpoint, including literal instances. */
export function selectionDomain(
  data: NodeDefinitions,
  handle: string
): string[] | undefined {
  const virtual = parameterHandlePath(handle)
  if (virtual && 'configuration' in data && data.configuration) {
    const leaf = parameterAtPath(data.configuration, virtual.path)
    const parent = parameterTreeAtPath(
      data.configuration,
      virtual.path.slice(0, -1)
    )
    if (leaf && parent && isSelectionParameter(leaf))
      return parameterSelectionOptions(parent, leaf)
  }
  const side = handle.startsWith('output-') ? 'outputs' : 'inputs'
  if (virtual)
    return parameterExposureForHandle(
      data as StandardNodeDefinition,
      handle,
      virtual.direction
    )?.choices
  const port = data.arguments?.[data[side]?.[handleIdToIndex(handle)] ?? -1]
  if (port?.type !== 'selection') return undefined
  return side === 'outputs' &&
    'selection_source' in data &&
    data.selection_source
    ? (data.choices ?? port.choices)
    : port.choices
}

export function acceptsSelection(
  offered: string[] | undefined,
  accepted: string[]
): boolean {
  return Boolean(
    offered?.length && offered.every((choice) => accepted.includes(choice))
  )
}

/** A candidate node definition that can be placed as a new connected node. */
export type CompatibleNodeOption = {
  nodeDefinition: NodeDefinitions
  /** Handle ID on the new node that will be wired to the originating handle. */
  handleId: string
  argumentName: string | null
}

/** Snapshot of the handle that initiated a connection drag. */
export type ConnectStartParams = {
  nodeId: string
  handleId: string
  handleType: 'source' | 'target'
}

/** Pending state while the user selects a node type to place via the modal. */
export type ConnectedNodeDraft = {
  options: CompatibleNodeOption[]
  sourceType: string
  suggestedName?: string
  position: XYPosition
  connectStartParams: ConnectStartParams
}

/**
 * Adds one connection option for a node. Overload families expose a union
 * interface, so several of their handles may accept the same source type;
 * the connected-node picker should still present the family only once.
 */
const appendCompatibleNodeOption = (
  options: CompatibleNodeOption[],
  option: CompatibleNodeOption
): void => {
  if (
    isOverloadNodeDefinition(option.nodeDefinition) &&
    options.some(
      (existing) =>
        isOverloadNodeDefinition(existing.nodeDefinition) &&
        existing.nodeDefinition.type === option.nodeDefinition.type
    )
  ) {
    return
  }

  options.push(option)
}

/**
 * The label of an output handle in the connected-node picker: the argument's
 * name; for a SELF output the node's name, else its type; for a family its
 * `display_name`.
 */
const outputConnectionName = (
  data: NodeDefinitions,
  handleIndex: number
): string => {
  const outputIndex = data.outputs?.[handleIndex]
  if (isOverloadNodeDefinition(data)) {
    return data.arguments[outputIndex ?? 0]?.name ?? data.display_name
  }
  if (outputIndex === SELF) return data.name?.trim() || data.type
  return (outputIndex != null && data.arguments?.[outputIndex]?.name) || ''
}

/**
 * Shallow-clones a node definition so canvas node mutations don't affect the registry.
 * @param nodeDefinition - Node definition to clone.
 * @returns A shallow clone with `arguments`, `inputs`, and `outputs` copied; `value` stripped for network nodes.
 */
const cloneNodeDefinition = (
  nodeDefinition: NodeDefinitions
): NodeDefinitions => {
  const cloned = {
    ...nodeDefinition,
    arguments: nodeDefinition.arguments.map((argument) => ({ ...argument })),
    inputs: [...nodeDefinition.inputs],
    outputs: [...nodeDefinition.outputs],
    ...('parameter_bindings' in nodeDefinition &&
      nodeDefinition.parameter_bindings && {
        parameter_bindings: {
          ...nodeDefinition.parameter_bindings,
          exposures: nodeDefinition.parameter_bindings.exposures.map(
            (exposure) => ({
              ...exposure,
              path: [...exposure.path],
            })
          ),
        },
      }),
    ...(isOverloadNodeDefinition(nodeDefinition) && {
      candidates: nodeDefinition.candidates.map((candidate) => ({
        ...candidate,
        arguments: candidate.arguments.map((argument) => ({ ...argument })),
        inputs: [...candidate.inputs],
        outputs: [...candidate.outputs],
      })),
    }),
  } as NodeDefinitions

  const childRegistry =
    cloned.node_type === 'network'
      ? embeddedRegistry(cloned as StandardNodeDefinition)
      : undefined
  if (
    childRegistry ||
    (cloned.type === 'network::coral' && cloned.node_type === 'network')
  ) {
    return {
      ...cloned,
      name: cloned.name ?? (childRegistry ? cloned.type : 'CORAL'),
      value: {
        backend: (childRegistry && registryBackend(childRegistry)) || {
          id: 'coral',
        },
        workflow: { nodes: {}, edges: {} },
        ...buildExportMeta(),
      },
    }
  }

  if ('value' in cloned && cloned.type === 'coral::Network') {
    // Stored network nodes keep an embedded graph that is not needed on-canvas.
    // eslint-disable-next-line no-unused-vars
    const { value, ...dataWithoutValue } = cloned
    return dataWithoutValue as NodeDefinitions
  }

  if (
    'selection_source' in cloned &&
    cloned.selection_source &&
    !cloned.choices
  ) {
    cloned.choices = [...(cloned.arguments[cloned.outputs[0]]?.choices ?? [])]
  }

  return cloned
}

function newElementaryValue(node: NodeDefinitions) {
  const elementary = elementaryValueConfiguration(node)
  if (!elementary) return
  // The `value` input is the definition's own port, so no exposure is added.
  return { configuration: elementary.configuration }
}

/**
 * Creates a new @xyflow `Node` from a node definition.
 * The node ID is generated automatically from the store counter.
 * @param nodeDefinition - Source node definition from the registry or network nodes store.
 * @param position - Canvas position for the new node.
 * @param options - Optional `name` override for the new node.
 * @returns A new XYFlow `Node` ready to be placed on the canvas.
 */
export const createCanvasNode = (
  nodeDefinition: NodeDefinitions,
  position: XYPosition,
  options?: { name?: string }
): Node => {
  const data = cloneNodeDefinition(nodeDefinition)
  const elementary = newElementaryValue(data)
  if (elementary) Object.assign(data, elementary)

  if (options?.name) {
    data.name = options.name
  }

  return {
    id: getNextNodeId().toString(),
    type: data.node_type,
    data,
    position,
    origin: [0.5, 0.0],
  }
}

/**
 * Builds an edge object with a deterministic ID from its endpoint handles.
 * @param params - Source/target node and handle IDs.
 * @returns An `Edge` with a deterministic ID derived from the endpoint handles.
 */
export const createCustomEdge = (params: {
  source: string
  sourceHandle: string
  target: string
  targetHandle: string
}): Edge => ({
  id: `xy-edge__${params.source}${params.sourceHandle}-${params.target}${params.targetHandle}`,
  source: params.source,
  sourceHandle: params.sourceHandle,
  target: params.target,
  targetHandle: params.targetHandle,
})

/**
 * Returns the output type and label for a given source handle. The types are
 * those of {@link resolveOutputTypeCandidates}, so the connected-node picker
 * offers what connection validation accepts.
 * @param sourceNode - The node the connection was dragged from.
 * @param sourceHandle - Handle ID in the form `"output-<index>"`.
 * @returns The `connectionType` and `connectionName` for the handle, or `null` if the handle is invalid.
 */
export const getOutputTypeAndName = (
  sourceNode: Node,
  sourceHandle: string
): {
  connectionType: string
  connectionName: string
  connectionTypes?: string[]
} | null => {
  const data = sourceNode.data as NodeDefinitions
  const parameterExposure = parameterExposureForHandle(
    data as StandardNodeDefinition,
    sourceHandle,
    'output'
  )
  if (parameterExposure) {
    return {
      connectionType: parameterPortCoralType(parameterExposure.type),
      connectionName: parameterPathLabel(parameterExposure.path),
    }
  }
  const handleIndex = handleIdToIndex(sourceHandle)
  if (Number.isNaN(handleIndex)) {
    console.warn('getOutputTypeAndName: invalid handle id', sourceHandle)
    return null
  }

  const connectionTypes = resolveOutputTypeCandidates(data, handleIndex)
  if (!connectionTypes.length) {
    console.warn(
      'getOutputTypeAndName: no output at index',
      handleIndex,
      'for node',
      sourceNode.id
    )
    return null
  }

  return {
    connectionType: connectionTypes.join(' | '),
    ...(connectionTypes.length > 1 && { connectionTypes }),
    connectionName: outputConnectionName(data, handleIndex),
  }
}

/**
 * Finds all available nodes that accept `sourceType` on any input handle.
 * @param availableNodes - All available node definitions to search.
 * @param sourceType - Output type to match against.
 * @param excludedNodeType - Node type to skip (usually the source node itself), except at inputs with a `configuration_path`.
 * @returns List of `CompatibleNodeOption` entries, one per matching input handle for concrete nodes and one per overload family.
 */
export const findCompatibleTargetNodesAsOptions = (
  availableNodes: NodeDefinitions[],
  sourceType: string | string[],
  excludedNodeType?: string
): CompatibleNodeOption[] => {
  const options: CompatibleNodeOption[] = []
  const sourceTypes = Array.isArray(sourceType) ? sourceType : [sourceType]
  for (const nodeDefinition of availableNodes) {
    if (nodeDefinition.node_type === NodeType.ABSTRACT) continue
    for (
      let handleIndex = 0;
      handleIndex < nodeDefinition.inputs.length;
      handleIndex++
    ) {
      const argument = resolveInputArgument(nodeDefinition, handleIndex)
      // A new instance of the source's type can still take its value.
      if (
        nodeDefinition.type === excludedNodeType &&
        !argument?.configuration_path
      )
        continue
      const inputTypes = overloadInputTypes(nodeDefinition, handleIndex)
      if (!argument && !inputTypes.length) continue
      if (
        !sourceTypes.some((source) =>
          inputTypes.some((target) =>
            isTypeCompatible(source, target, nodeDefinition.type_matching)
          )
        )
      )
        continue
      appendCompatibleNodeOption(options, {
        nodeDefinition,
        handleId: `input-${handleIndex}`,
        argumentName: argument?.name ?? inputTypes.join(' | '),
      })
    }
  }
  return options
}

/**
 * Returns the expected input type and label for a given target handle.
 * @param targetNode - The node the connection was dropped onto.
 * @param targetHandle - Handle ID in the form `"input-<index>"`.
 * @returns The `connectionType` and `connectionName` for the handle, or `null` if the handle is invalid.
 */
export const getInputTypeAndName = (
  targetNode: Node,
  targetHandle: string
): {
  connectionType: string
  connectionName: string
  connectionTypes?: string[]
} | null => {
  const data = targetNode.data as NodeDefinitions
  const handleIndex = handleIdToIndex(targetHandle)
  if (isOverloadNodeDefinition(data) && !Number.isNaN(handleIndex)) {
    const types = overloadInputTypes(data, handleIndex)
    if (!types.length) return null
    return {
      connectionType: types.join(' | '),
      connectionTypes: types,
      connectionName:
        data.arguments[data.inputs[handleIndex] ?? 0]?.name ??
        data.display_name,
    }
  }
  const parameterExposure = parameterExposureForHandle(
    data as StandardNodeDefinition,
    targetHandle,
    'input'
  )
  if (parameterExposure) {
    return {
      connectionType: parameterPortCoralType(parameterExposure.type),
      connectionName: parameterPathLabel(parameterExposure.path),
    }
  }
  if (Number.isNaN(handleIndex)) {
    console.warn('getInputTypeAndName: invalid handle id', targetHandle)
    return null
  }

  const argument = resolveInputArgument(data, handleIndex)
  if (!argument) {
    console.warn(
      'getInputTypeAndName: no argument for input handle',
      handleIndex,
      'for node',
      targetNode.id
    )
    return null
  }

  return {
    connectionType: argument.type,
    connectionName: argument.name,
  }
}

/**
 * Returns the display name for a node definition: its stored instance name,
 * file path when requested, family or owner label, or "Subnetwork".
 *
 * @param node - Registry node or stored subgraph node.
 * @returns Display name.
 */
export const returnNodeName = (
  node: NodeDefinitions,
  { showFilePath = true } = {}
): string => {
  if (node.name) return formatSuggestedNodeName(node.name)

  if (
    showFilePath &&
    'path_source' in node &&
    node.path_source &&
    node.configuration
  ) {
    const path = parameterAtPath(
      node.configuration,
      node.path_source.path
    )?.value
    if (path) return path
  }

  if (node.node_type !== NodeType.NETWORK) {
    if (isOverloadNodeDefinition(node)) {
      return formatSuggestedNodeName(node.display_name)
    }
    const registryNode = node as StandardNodeDefinition
    return formatSuggestedNodeName(nodeOwnerDisplayName(registryNode))
  }

  return 'Subnetwork'
}

/**
 * Label for a node type in the "Create Connected Node" list, with its
 * connection port when it adds information.
 *
 * @param option - A compatible node and the port that would be wired.
 * @returns The label, e.g. `"Scalar field (space)"`.
 */
export const compatibleNodeOptionLabel = (
  option: CompatibleNodeOption
): string => {
  const { nodeDefinition, handleId } = option
  const name = returnNodeName(nodeDefinition, { showFilePath: false })
  const direction = handleId.startsWith('output-') ? 'outputs' : 'inputs'
  const index = nodeDefinition[direction]?.[handleIdToIndex(handleId)]
  const path =
    index === undefined ? undefined : nodeDefinition.arguments[index]?.file_path
  const port = option.argumentName?.trim()
  const suffix = path && ` · ${path}`
  const label =
    suffix && port?.endsWith(suffix) ? port.slice(0, -suffix.length) : port
  return label && label !== name.trim() ? `${name} (${label})` : name
}

/**
 * Finds all available nodes that produce `expectedInputType` on any output handle.
 * Mirror of {@link findCompatibleTargetNodesAsOptions} for the reverse drag direction (from a target handle).
 * @param availableNodes - All available node definitions to search.
 * @param expectedInputType - Input type to match against.
 * @param excludedNodeType - Node type to skip (usually the target node itself).
 * @param frontendScalarOnly - Only offer editable literals.
 * @param requireExactType - Reject widening when binding backend configuration.
 * @returns List of `CompatibleNodeOption` entries, one per matching output handle for concrete nodes and one per overload family.
 */
export const findCompatibleSourceNodesAsOptions = (
  availableNodes: NodeDefinitions[],
  expectedInputType: string | string[],
  excludedNodeType?: string,
  frontendScalarOnly = false,
  requireExactType = false
): CompatibleNodeOption[] => {
  const options: CompatibleNodeOption[] = []
  const expectedTypes = Array.isArray(expectedInputType)
    ? expectedInputType
    : [expectedInputType]
  for (const nodeDefinition of availableNodes) {
    if (nodeDefinition.node_type === NodeType.ABSTRACT) continue
    if (
      frontendScalarOnly &&
      ![NodeType.ELEMENTARY_CONSTRUCTOR, NodeType.PRIMITIVE].includes(
        nodeDefinition.node_type
      )
    ) {
      continue
    }
    if (nodeDefinition.type === excludedNodeType) continue
    for (
      let handleIndex = 0;
      handleIndex < nodeDefinition.outputs.length;
      handleIndex++
    ) {
      const outputTypes = overloadOutputTypes(nodeDefinition, handleIndex)
      if (!outputTypes.length) continue
      if (
        !outputTypes.some((output) =>
          expectedTypes.some((expected) =>
            requireExactType
              ? output === expected
              : isTypeCompatible(output, expected, nodeDefinition.type_matching)
          )
        )
      )
        continue
      appendCompatibleNodeOption(options, {
        nodeDefinition,
        handleId: `output-${handleIndex}`,
        argumentName: resolveOutputName(nodeDefinition, handleIndex),
      })
    }
  }
  return options
}

/**
 * Whether a target input can take its value from a source output, given when the value is known.
 * An input bound to a configuration leaf is resolved before the run: it takes a literal, a parameter
 * or configuration output or a Selection, and a primitive's `value` also takes a runtime value.
 * A runtime value goes only there or to an input declaring `runtime_input`.
 * @param source - Source node definition and output handle.
 * @param target - Target node definition and input handle.
 * @param isSubnetworkParameterOutput - Whether the source stands for a parameter output inside a subnetwork; called only when needed.
 * @returns False when the source cannot supply the input.
 */
export const acceptsConnectionSource = (
  source: { data: NodeDefinitions; handle: string },
  target: { data: NodeDefinitions; handle: string },
  isSubnetworkParameterOutput: () => boolean = () => false
): boolean => {
  const output =
    source.data.arguments?.[
      source.data.outputs?.[handleIdToIndex(source.handle)] ?? -1
    ]
  const targetArgument =
    target.data.arguments?.[
      target.data.inputs?.[handleIdToIndex(target.handle)] ?? -1
    ]
  const targetPath = configurationInputPath(target.data, target.handle)
  const runtime = output?.runtime_value === true
  const runtimeTarget =
    runtime &&
    targetPath?.length === 1 &&
    targetPath[0] === 'value' &&
    Boolean(primitiveConfiguration(target.data))
  if (runtime && !runtimeTarget && !targetArgument?.runtime_input) return false
  if (!targetPath || runtimeTarget) return true
  return Boolean(
    parameterHandlePath(source.handle) ||
      output?.configuration_path ||
      selectionDomain(source.data, source.handle) ||
      source.data.node_type === NodeType.ELEMENTARY_CONSTRUCTOR ||
      source.data.node_type === NodeType.PRIMITIVE ||
      isSubnetworkParameterOutput()
  )
}

function compatibleFilePaths(
  availableNodes: NodeDefinitions[]
): CompatibleNodeOption[] {
  return availableNodes.flatMap((definition) => {
    if (
      !('path_source' in definition) ||
      !definition.path_source ||
      !definition.configuration
    )
      return []
    const { path, configuration: preset } = definition.path_source
    const configuration = inheritedParameters(
      definition.configuration,
      preset ?? {}
    )
    if (!parameterAtPath(configuration, path)) return []
    return [
      {
        nodeDefinition: {
          ...definition,
          configuration,
          configuration_exposures: {
            exposures: [{ path, type: 'string', input: false, output: true }],
          },
        },
        handleId: parameterHandle('output', path),
        argumentName: path[path.length - 1],
      },
    ]
  })
}

function connectionParameterPath(data: NodeDefinitions, handle: string) {
  const exposed = parameterHandlePath(handle)
  if (exposed) return exposed.path
  const direction = handle.startsWith('output-') ? 'outputs' : 'inputs'
  const index = data[direction]?.[handleIdToIndex(handle)]
  // A primitive's output, `-1` or its published `self` argument, carries its value.
  return index !== undefined &&
    direction === 'outputs' &&
    elementaryValueConfiguration(data)
    ? ['value']
    : index === undefined
      ? undefined
      : data.arguments[index]?.configuration_path
}

function connectionFilePath(
  data: NodeDefinitions,
  handle: string,
  template: StandardNodeDefinition | undefined
) {
  const direction = handle.startsWith('output-') ? 'outputs' : 'inputs'
  const index = data[direction]?.[handleIdToIndex(handle)]
  if (index === undefined) return
  const id = portId(data, direction, handle)
  const instance = instanceFilePort(data, direction, id)
  if (instance !== undefined)
    return typeof instance === 'string' ? instance : instance.path
  const argument = data.arguments[index]
  const configuredPath =
    argument && 'path_source' in data && data.path_source && data.configuration
      ? parameterAtPath(data.configuration, data.path_source.path)?.value
      : undefined
  const registeredPort = template?.[direction].find((argumentIndex) => {
    const port = template.arguments[argumentIndex]
    return port && (port.port_id ?? port.name) === id
  })
  return (
    configuredPath ??
    argument?.file_path ??
    (registeredPort === undefined
      ? undefined
      : template?.arguments[registeredPort]?.file_path)
  )
}

function setConnectedValue(
  tree: ParameterTree,
  [key, ...nested]: string[],
  value: string
): ParameterTree {
  const entry = tree[key]
  if (nested.length && isParameterTree(entry)) {
    const updated = setConnectedValue(entry, nested, value)
    return updated === entry ? tree : { ...tree, [key]: updated }
  }
  if (
    nested.length ||
    !isParameterLeaf(entry) ||
    entry.value === value ||
    (isSelectionParameter(entry) &&
      !parameterSelectionOptions(tree, entry).includes(value))
  )
    return tree
  return { ...tree, [key]: { ...entry, value } }
}

function seedConnectedNode(
  option: CompatibleNodeOption,
  origin: ConnectStartParams,
  filePath: string | undefined,
  parameterPath: string[] | undefined,
  parameterValue: string | undefined
): CompatibleNodeOption {
  const node = option.nodeDefinition
  const configuration =
    elementaryValueConfiguration(node)?.configuration ??
    ('configuration' in node ? node.configuration : undefined)
  if (!configuration) return option
  let next = configuration
  if (filePath) {
    const file = 'path_source' in node ? node.path_source : undefined
    next = setConnectedValue(next, file?.path ?? ['path'], filePath)
    // The new File node represents the role indicated by the edge being created.
    if (file) {
      next = setConnectedValue(
        next,
        ['input_file'],
        String(origin.handleType === 'target')
      )
      next = setConnectedValue(
        next,
        ['output_file'],
        String(origin.handleType === 'source')
      )
    }
  } else if (parameterValue !== undefined) {
    const path = connectionParameterPath(node, option.handleId) ?? parameterPath
    if (path) next = setConnectedValue(next, path, parameterValue)
  }
  if (
    next === configuration ||
    ('configuration_schema' in node &&
      node.configuration_schema !== undefined &&
      !preservesConfiguration(node.configuration_schema, configuration, next))
  )
    return option
  return { ...option, nodeDefinition: { ...node, configuration: next } }
}

/**
 * Resolves handle metadata and compatible node definitions for a drag-to-connect drop.
 * @param connectStartParams - The handle that initiated the connection drag.
 * @param node - The node that owns the originating handle.
 * @param availableNodes - All available node definitions to search for compatible matches.
 * @returns The resolved connection, compatible options, and an optional
 * default name for a forwarded workflow input, or `null` for an invalid handle.
 */
export const resolveConnectionAndCompatibleNodes = (
  connectStartParams: ConnectStartParams,
  node: Node,
  availableNodes: NodeDefinitions[]
): {
  connectionType: string
  connectionName: string
  suggestedName?: string
  compatibleOptions: CompatibleNodeOption[]
} | null => {
  const connectionInfo =
    connectStartParams.handleType === 'source'
      ? getOutputTypeAndName(node, connectStartParams.handleId) // 'source'
      : getInputTypeAndName(node, connectStartParams.handleId) // 'target'
  if (!connectionInfo) return null

  const { connectionType, connectionName } = connectionInfo
  const connectionTypes = connectionInfo.connectionTypes ?? [connectionType]
  const data = node.data as StandardNodeDefinition
  const path = connectionParameterPath(data, connectStartParams.handleId)
  const template = availableNodes.find(
    (definition) => definition.type === data.type
  ) as StandardNodeDefinition | undefined
  const sourceEntry =
    path &&
    (parameterAtPath(data.configuration ?? {}, path) ??
      parameterAtPath(template?.configuration ?? {}, path))
  const filePath = connectionFilePath(
    data,
    connectStartParams.handleId,
    template
  )
  const domain = selectionDomain(data, connectStartParams.handleId)
  const parameterValue =
    sourceEntry?.value ??
    (data.selection_source &&
    typeof data.value === 'string' &&
    domain?.includes(data.value)
      ? data.value
      : undefined)
  if (domain && connectStartParams.handleType === 'target') {
    const compatibleOptions = availableNodes.flatMap((definition) => {
      if (
        !('selection_source' in definition) ||
        !definition.selection_source ||
        !domain.length
      )
        return []
      return [
        {
          nodeDefinition: {
            ...definition,
            choices: [...domain],
            value:
              parameterValue !== undefined && domain.includes(parameterValue)
                ? parameterValue
                : domain[0],
          },
          handleId: 'output-0',
          argumentName: connectionName,
        },
      ]
    })
    return {
      connectionType: 'selection',
      connectionName,
      compatibleOptions,
      suggestedName: connectionName,
    }
  }
  const nodeType = data.type
  const parameter = parameterHandlePath(connectStartParams.handleId)
  const targetIsParameterInput =
    connectStartParams.handleType === 'target' &&
    parameter?.direction === 'input'
  const targetIsConfigurationInput =
    connectStartParams.handleType === 'target' &&
    configurationInputPath(data, connectStartParams.handleId) !== undefined
  const suggestedName =
    targetIsParameterInput &&
    data.workflow_inputs &&
    parameter.path[0] === '$workflow'
      ? formatSuggestedNodeName(parameter.path.at(-1) ?? '')
      : undefined
  const compatibleOptions =
    connectStartParams.handleType === 'source'
      ? findCompatibleTargetNodesAsOptions(
          availableNodes,
          connectionTypes,
          nodeType
        ).filter((option) =>
          acceptsConnectionSource(
            { data, handle: connectStartParams.handleId },
            { data: option.nodeDefinition, handle: option.handleId }
          )
        )
      : findCompatibleSourceNodesAsOptions(
          availableNodes,
          connectionTypes,
          targetIsConfigurationInput ? undefined : nodeType,
          targetIsConfigurationInput,
          isConfigurationInput(data, connectStartParams.handleId)
        ) // 'target'

  if (
    targetIsParameterInput &&
    data.workflow_inputs &&
    parameter.path[0] === '$workflow' &&
    connectionTypes.includes('std::string')
  ) {
    compatibleOptions.push(...compatibleFilePaths(availableNodes))
  }

  return {
    connectionType,
    connectionName,
    compatibleOptions: compatibleOptions
      .filter((option) => {
        if (connectStartParams.handleType !== 'source') return true
        const accepted = selectionDomain(option.nodeDefinition, option.handleId)
        return accepted === undefined || acceptsSelection(domain, accepted)
      })
      .map((option) =>
        seedConnectedNode(
          option,
          connectStartParams,
          filePath,
          path,
          parameterValue
        )
      ),
    ...(suggestedName && { suggestedName }),
  }
}

/**
 * Builds the edge that wires a newly created node back to the originating handle.
 * Source/target order is swapped depending on which direction the drag started.
 * @param connectStartParams - Params from the XYFlow OnConnectStart callback function.
 * @param newNodeId - ID of the newly created canvas node.
 * @param newNodeHandleId - Handle ID on the new node to connect to.
 * @returns An `Edge` connecting the originating handle to the new node.
 */
export const buildEdgeForNewNode = (
  connectStartParams: ConnectStartParams,
  newNodeId: string,
  newNodeHandleId: string
): Edge => {
  if (connectStartParams.handleType === 'source') {
    return createCustomEdge({
      source: connectStartParams.nodeId,
      sourceHandle: connectStartParams.handleId,
      target: newNodeId,
      targetHandle: newNodeHandleId,
    })
  } else {
    return createCustomEdge({
      source: newNodeId,
      sourceHandle: newNodeHandleId,
      target: connectStartParams.nodeId,
      targetHandle: connectStartParams.handleId,
    })
  }
}

/**
 * Resolves the argument corresponding to an input handle index on a node.
 * Follows the indirection: `inputs[handleIndex]` → `arguments[argumentIndex]`.
 * @param {NodeDefinitions} data - The node data containing `inputs` and `arguments` arrays.
 * @param {number} handleIndex - Zero-based index into the node's `inputs` array,
 *   typically obtained by parsing a handle ID with {@link handleIdToIndex}.
 * @returns The argument, or null if the index is out of range.
 */
export const resolveInputArgument = (
  data: NodeDefinitions,
  handleIndex: number
): Argument | null => {
  const argumentIndex = data.inputs?.[handleIndex]
  if (argumentIndex == null) return null
  return data.arguments?.[argumentIndex] ?? null
}

/**
 * Resolves every type that may be observed at an output handle.
 *
 * A self-output is usable as its type and every registered base, except a
 * function's `output_type`, which is its only type. A pass-through output
 * additionally preserves the concrete types resolved from its upstream input.
 *
 * @param data - The node definition containing the output metadata.
 * @param handleIndex - Zero-based index into the node's `outputs` array.
 * @param upstreamTypes - Concrete types propagated through a pass-through input.
 * @returns Unique output types, or an empty array for an invalid handle.
 */
export const resolveOutputTypeCandidates = (
  data: NodeDefinitions,
  handleIndex: number,
  upstreamTypes: string[] = []
): string[] => {
  if (isOverloadNodeDefinition(data)) {
    return overloadOutputTypes(data, handleIndex, upstreamTypes)
  }
  const outputIndex = data.outputs?.[handleIndex]
  if (outputIndex == null) return []

  const candidates: string[] = []
  if (outputIndex === SELF) {
    const standardData = data as StandardNodeDefinition
    if (standardData.output_type) {
      candidates.push(standardData.output_type)
    } else {
      candidates.push(...getBaseTypes(standardData), data.type)
    }
  } else {
    const argument = data.arguments?.[outputIndex]
    if (!argument) return []
    candidates.push(...getBaseTypes(argument), argument.type)
    if (argument.connection_type === ConnectionType.PASSTHROUGH) {
      candidates.push(...upstreamTypes)
    }
  }

  return [...new Set(candidates)]
}

/**
 * Resolves the display name for an output handle index on a node.
 * For the SELF case (`outputs[-1]`) no real argument exists, so the name is built
 * from `node.name` falling back to `node.type`.
 * @param {NodeDefinitions} data - The node data containing `outputs`, `arguments`, `type`, and optional `name`.
 * @param {number} handleIndex - Zero-based index into the node's `outputs` array,
 *   typically obtained by parsing a handle ID with {@link handleIdToIndex}.
 * @returns The display name, or null if the index is out of range.
 */
export const resolveOutputName = (
  data: NodeDefinitions,
  handleIndex: number
): string | null => {
  const outputIndex = data.outputs?.[handleIndex]
  if (outputIndex == null) return null
  if (outputIndex === SELF) {
    if (data.name?.trim()) return data.name.trim()
    return returnNodeName(data)
  }
  return data.arguments?.[outputIndex]?.name ?? null
}
