import type { editorSource } from '../../../protocol/workflow.mjs'
import type { SavedWorkflow } from './executionService'
// export enum InOutTypes {
//   STR = 'string',
//   BOOL = 'boolean',
//   INT = 'integer'
// }

// export type TextNodeData = { value: string, inputsTypes: InOutTypes[], outputsTypes: InOutTypes[] }
// export type BoolNodeData = { value: boolean, inputsTypes: InOutTypes[], outputsTypes: InOutTypes[] }
// export type ConcatNodeData = { value: string, inputsTypes: InOutTypes[], outputsTypes: InOutTypes[] }

import { canonicalTypeKey } from '../registry/canonicalTypeKey'
import type { ParameterTree } from './parameterTypes'

export enum ConnectionType {
  INPUT = 'input',
  OUTPUT = 'output',
  PASSTHROUGH = 'pass_through',
}

export type InheritanceMetadata = {
  /** All registered direct and indirect ancestors. */
  bases?: string[]
  /** Compatibility with older registries. */
  base?: string
}

export type Argument = {
  runtime_value?: true
  runtime_input?: true
  choices?: string[]
  port_id?: string
  connection_type: ConnectionType
  name: string
  type: Type
  min_connections?: number
  max_connections?: number | null
  configuration_path?: string[]
  file_path?: string
} & InheritanceMetadata

/** Parameter types include native elementary types advertised by a registry. */
export type ParameterPortType = string

/** Frontend-only exposure metadata for one parameter-file leaf. */
export type ParameterExposure = {
  choices?: string[]
  path: string[]
  type: ParameterPortType
  input: boolean
  output: boolean
}

export type ParameterResource = { target_type: string; resource_id: string }

/** Metadata persisted in the frontend graph, never written into the parameter file. */
export type ParameterFileMetadata = {
  exposures: ParameterExposure[]
}

/** Syntax offered by the adapter for file references in child workflows. */
export type FileReferenceTemplates = {
  file_type: string
  inputs: string
  outputs: string
  input_directory?: string
}
/** An instance file port with a fixed path or a path supplied by a File node. */
export type InstanceFilePort =
  | string
  | { id: string; path?: never; port_id?: string }
  | { path: string; id?: never; port_id: string }
export type DynamicPortFamily = {
  type: string
  label: string
  binding: 'path' | 'alias' | 'name'
  actions?: ('add' | 'remove' | 'reorder')[]
  replace?: string[]
  choices?: string[]
  min_connections?: number
  max_connections?: number | null
}
export type DynamicPorts = Partial<
  Record<GroupPortDirection, DynamicPortFamily>
>
export type InstanceFilePorts = {
  file_inputs?: InstanceFilePort[]
  file_outputs?: InstanceFilePort[]
}

export type InputIndex = number
export const SELF = -1 as const
export type OutputIndex = typeof SELF | number

export enum NodeType {
  ELEMENTARY_CONSTRUCTOR = 'elementary_constructor',
  PRIMITIVE = 'primitive',
  EMPTY_CONSTRUCTOR = 'empty_constructor',
  CONSTRUCTOR = 'constructor',
  ABSTRACT = 'abstract',
  OUTPUT_ONLY = 'output_only',
  VOID_METHOD = 'void_method',
  VOID_CONST_METHOD = 'void_const_method',
  METHOD = 'method',
  CONST_METHOD = 'const_method',
  VOID_FUNCTION = 'void_function',
  FUNCTION = 'function',
  NETWORK = 'network',
  /** Frontend-only node that is lowered to one concrete registry definition. */
  OVERLOAD = 'overload',
}

export enum TypeField {
  CORAL_NETWORK = 'coral::Network',
  CORAL_BACKEND_NETWORK = 'network::coral',
  ORCHESTRATOR_GENERIC_FILE = 'orchestrator::GenericFile',
  ORCHESTRATOR_LOCAL_FILE = 'orchestrator::LocalFile',
  ORCHESTRATOR_REMOTE_FILE = 'orchestrator::RemoteFile',
  ORCHESTRATOR_TRANSFER = 'orchestrator::Transfer',
}

/** File declarations, including the original on-disk name. */
export const ORCHESTRATOR_FILE_NODES: ReadonlySet<string> = new Set([
  TypeField.ORCHESTRATOR_GENERIC_FILE,
  TypeField.ORCHESTRATOR_LOCAL_FILE,
  TypeField.ORCHESTRATOR_REMOTE_FILE,
])

/**
 * Node types that should not appear in the sidebar's available nodes list.
 * Abstract nodes only provide type information for their derived nodes.
 * Network nodes have their concrete implementations in a different section.
 */
export const HIDDEN_SIDEBAR_NODE_TYPES: NodeType[] = [
  NodeType.ABSTRACT,
  NodeType.OUTPUT_ONLY,
  NodeType.NETWORK,
]

export const nodeColors = {
  [NodeType.ELEMENTARY_CONSTRUCTOR]: 'yellowgreen',
  [NodeType.EMPTY_CONSTRUCTOR]: 'gray',
  [NodeType.CONSTRUCTOR]: 'gray',
  [NodeType.ABSTRACT]: 'gray',
  [NodeType.VOID_METHOD]: 'skyblue',
  [NodeType.VOID_CONST_METHOD]: 'skyblue',
  [NodeType.METHOD]: 'skyblue',
  [NodeType.CONST_METHOD]: 'skyblue',
  [NodeType.VOID_FUNCTION]: 'skyblue',
  [NodeType.FUNCTION]: 'skyblue',
  [NodeType.NETWORK]: 'darkorchid',
  [NodeType.OVERLOAD]: 'skyblue',
  [NodeType.PRIMITIVE]: 'yellowgreen',
}

/** Border colours of the dashboard palette's tiles, by kind of tile. */
export const dashboardTileColors = {
  layout: 'darkorchid',
  widget: '#c2410c',
  port: 'skyblue',
}

/** Border colour of a string literal marked as a parameter file. */

export enum Type {
  SELECTION = 'selection',
  ORCHESTRATOR_FILE = 'orchestrator::file',
  INT = 'int',
  UNSIGNED = 'unsigned',
  UNSIGNED_INT = 'unsigned int',
  DOUBLE = 'double',
  FLOAT = 'float',
  BOOLEAN = 'bool',
  STRING = 'std::string',
  STR = 'str',
  ANY = 'any',
}

/**
 * Array of all numeric types that require validation
 */
export const NUMERIC_TYPES: Type[] = [
  Type.UNSIGNED,
  Type.UNSIGNED_INT,
  Type.INT,
  Type.DOUBLE,
  Type.FLOAT,
]

/**
 * Check if a type is a numeric type that requires validation
 * @param type - The type to check
 * @returns True if the type is numeric (int, unsigned, double, float)
 */
export const isNumericType = (type: string): boolean => {
  return NUMERIC_TYPES.includes(type as Type)
}

/**
 * Checks whether a source output type may be wired into a target input type.
 * `"any"` is a wildcard on either side, and `bool → int → float` is accepted as numeric widening.
 * Every other pair requires an exact match.
 * @param sourceType - The output type of the source socket.
 * @param targetType - The input type of the target socket.
 * @returns True if a source of `sourceType` may be wired into a target of `targetType`.
 */
export const isTypeCompatible = (
  sourceType: string | null | undefined,
  targetType: string | null | undefined,
  matching?: TypeMatching
): boolean => {
  if (matching === 'exact')
    return typeof sourceType === 'string' && sourceType === targetType
  if (matching === 'coral-cpp')
    return (
      typeof sourceType === 'string' &&
      typeof targetType === 'string' &&
      canonicalTypeKey(sourceType) === canonicalTypeKey(targetType)
    )
  if (sourceType === Type.ANY || targetType === Type.ANY) return true
  if (sourceType === targetType) return true
  if (
    sourceType &&
    targetType &&
    canonicalTypeKey(sourceType) === canonicalTypeKey(targetType)
  )
    return true
  if (
    [Type.STRING, Type.STR].includes(sourceType as Type) &&
    [Type.STRING, Type.STR].includes(targetType as Type)
  ) {
    return true
  }

  const sourceRank = NUMERIC_WIDENING_RANK[sourceType as Type]
  const targetRank = NUMERIC_WIDENING_RANK[targetType as Type]
  if (sourceRank === undefined || targetRank === undefined) return false

  return sourceRank <= targetRank
}

/**
 * Full definition of a standard (non-subgraph) node from the CORAL registry.
 * Contains complete metadata for rendering and wiring the node on the canvas.
 * Stored in {@link RegisteredNodes}, keyed by node type identifier.
 */
export type RunCondition = { path: string[]; equals: string }

export type StandardNodeDefinition = {
  type_matching?: TypeMatching
  scalar?: 'string' | 'integer' | 'number' | 'boolean'
  dynamic_ports?: DynamicPorts
  path_source?: { path: string[]; configuration?: ParameterTree }
  configuration_preview?: true
  supports_run_when?: boolean
  file_inputs?: InstanceFilePort[]
  file_outputs?: InstanceFilePort[]
  run_when?: RunCondition
  selection_source?: true
  choices?: string[]
  stable_id?: string
  type: string
  arguments: Argument[]
  inputs: InputIndex[]
  outputs: OutputIndex[]
  node_type: NodeType
  /** Concrete value type produced by a function's SELF output. */
  output_type?: string
  /** Optional logical operation shared by concrete specializations. */
  operation?: string
  /** Stable explicit grouping key for frontend overload families. */
  overload_group?: string
  /** Optional user-facing label for the logical operation. */
  display_name?: string
  /** Optional palette section, independent of class and overload metadata. */
  palette_section?: string
  palette_subsection?: string
  /** Optional user-facing label for one concrete operation specialization. */
  variant_name?: string
  /** Stable owner class for method-like operations exposed by a plugin. */
  class_name?: string
  /** Stable logical member name for a method-like operation. */
  method_name?: string
  /** Optional description shown as supplementary UI information. */
  description?: string
  name?: string
  derived?: string[]
  value?: any
  is_valid?: boolean
  parameter_bindings?: ParameterFileMetadata
  /** Parameter document of the node: the registry's template, or the instance's own copy. */
  configuration?: ParameterTree
  configuration_schema?: import('./parameterTypes').ConfigurationSchema
  configuration_exposures?: ParameterFileMetadata
  parameter_resource?: ParameterResource
  configuration_exposable?: boolean
  file_references?: FileReferenceTemplates
  workflow_inputs?: boolean
  hidden?: boolean
} & InheritanceMetadata

/** Operations a backend lists in its registry header. */
export type BackendOperation =
  | 'describe'
  | 'configure'
  | 'validate'
  | 'submit'
  | 'status'
  | 'logs'
  | 'outputs'
  | 'cancel'
  | 'pause'
  | 'resume'
  | 'replay'
  | 'artifact'
  | 'migrate'
  | 'list_workflows'
  | 'read_workflow'
  | 'write_workflow'
  | 'resolve_files'
  | 'read_parameters'
  | 'write_parameters'

/**
 * Backend identity from a registry's `__backend` key. A network's `backend`
 * header carries the same fields except `operations`.
 */
export type TypeMatching = 'exact' | 'coral-cpp'

export type BackendIdentity = {
  type_matching?: TypeMatching
  id: string
  plugin?: string
  version?: string
  plugins?: { id: string; version?: string }[]
  /** `sha256:<hex>` of the registry's node definitions. */
  registry_digest?: string
  operations?: BackendOperation[]
}

/**
 * Returns all ancestors, including the legacy single-base field.
 * @param metadata - Node or argument inheritance metadata.
 * @returns Unique ancestor types in registry order.
 */
export const getBaseTypes = (metadata: InheritanceMetadata): string[] => [
  ...new Set([
    ...(metadata.bases ?? []).filter(Boolean),
    ...(metadata.base ? [metadata.base] : []),
  ]),
]

export type RegisteredNodes = {
  [key: string]: StandardNodeDefinition
}

/**
 * Frontend-only view of several concrete registry definitions.
 *
 * This type is intentionally not part of {@link LeanNodes}: it may exist while
 * editing, but it must be lowered to one of `candidates` before a graph is
 * serialized or executed.
 */
export type OverloadNodeDefinition = {
  type_matching?: TypeMatching
  stable_id?: string
  type: string
  arguments: Argument[]
  inputs: InputIndex[]
  outputs: OutputIndex[]
  node_type: NodeType.OVERLOAD
  overload_group: string
  display_name: string
  candidates: StandardNodeDefinition[]
  /** Whether the user explicitly locked the currently resolved candidate. */
  finalized?: boolean
  /** Concrete candidate type selected when the family was finalized. */
  finalized_candidate_type?: string
  name?: string
  is_valid?: boolean
}

/**
 * Dictionary of stored subgraph node definitions, keyed by node name.
 */
export type RegisteredSubGraphNodes = {
  [key: string]: SubGraphNodeDefinition
}

export type NetworkEdge = {
  source: number
  source_output?: number
  target: number
  target_input?: number
  /** Stable frontend handle, present for virtual parameter ports. */
  source_handle?: string
  /** Stable frontend handle, present for virtual parameter ports. */
  target_handle?: string
}

export type NetworkEdges = {
  [id: string]: NetworkEdge
}

/**
 * Lean (protocol-level) representation of a standard node as it appears
 * in the serialized {@link Network} JSON. Contains only the fields needed
 * for serialization, not the full registry metadata.
 * For subgraph nodes in the protocol, use {@link SubGraphNodeDefinition}.
 */
export type LeanStandardNode = {
  file_inputs?: InstanceFilePort[]
  file_outputs?: InstanceFilePort[]
  run_when?: RunCondition
  choices?: string[]
  stable_id?: string
  type: string
  derived?: string[]
  value?: string
  name?: string
  position?: { x: number; y: number }
  parameter_bindings?: ParameterFileMetadata
  configuration?: ParameterTree
  configuration_exposures?: ParameterFileMetadata
} & InheritanceMetadata

/**
 * Full definition of a subgraph node — an encapsulated computational graph
 * that can be reused as a single node on the canvas.
 * Carries the instance workflow in its `value` field.
 * Stored in {@link RegisteredSubGraphNodes}, keyed by node name.
 */
export type SubGraphNodeDefinition = {
  type_matching?: TypeMatching
  scalar?: 'string' | 'integer' | 'number' | 'boolean'
  dynamic_ports?: DynamicPorts
  supports_run_when?: boolean
  run_when?: RunCondition
  file_inputs?: InstanceFilePort[]
  file_outputs?: InstanceFilePort[]
  group_ports?: { inputs: string[]; outputs: string[] }
  group_bindings?: GroupBindings
  stable_id?: string
  type: string
  node_type: NodeType.NETWORK
  configuration?: ParameterTree
  parameter_resource?: ParameterResource
  configuration_schema?: import('./parameterTypes').ConfigurationSchema
  configuration_exposable?: boolean
  file_references?: FileReferenceTemplates
  workflow_inputs?: boolean
  /** A CORAL stage's inputs bound to child inputs, by label; each label is also an input argument. */
  stage_inputs?: Record<string, GroupEndpoint>
  hidden?: boolean
  value: Network
  name: string
  arguments: Argument[]
  inputs: InputIndex[]
  outputs: OutputIndex[]
  position?: { x: number; y: number }
  is_valid?: boolean
}

export type GroupPortDirection = 'inputs' | 'outputs'

export type GroupEndpoint = { node: string; port: string }

export type GroupBindings = Record<GroupPortDirection, GroupEndpoint[]>

/**
 * Union of all node definition types that can be placed on the canvas —
 * either a registry node or a stored subgraph node.
 */
export type NodeDefinitions =
  | StandardNodeDefinition
  | OverloadNodeDefinition
  | SubGraphNodeDefinition

/**
 * Record of all lean protocol nodes in a serialized network.
 * Values are either {@link LeanStandardNode} (regular nodes) or
 * {@link SubGraphNodeDefinition} (subgraph nodes).
 */
export type LeanNodes = {
  [id: string]: LeanStandardNode | SubGraphNodeDefinition
}

/**
 * Network protocol JSON structure with graph structure and current values
 * for stafull nodes. It is used for evaluating/saving/loading CORAL
 * computational graphs together with the registry JSON protocol.
 */
export type Network = {
  [editorSource]?: SavedWorkflow
  /** Scope used to edit a delegated workflow from its saved signatures. */
  editor_scope?: string
  linked_workflow?: import('../../../protocol/linkedWorkflows').LinkedWorkflowFile
  dashboard_template?: import('../../../protocol/linkedWorkflows').ChildDashboardTemplate
  extensions?: Record<string, unknown>
  required_features?: string[]
  author: string
  date_time_utc: string
  version: number
  /** The registry header the network was built against. */
  backend?: Omit<BackendIdentity, 'operations'>
  workflow: {
    edges: NetworkEdges
    nodes: LeanNodes
  }
}

/** Protocol node with a `qualified_id` encoding its position in the nesting hierarchy (e.g. `"12_3"`). */
export type QualifiedLeanStandardNode = LeanStandardNode & {
  qualified_id: string
}

/** Subgraph definition with a `qualified_id` and a recursively qualified embedded network. */
export type QualifiedSubGraphNodeDefinition = Omit<
  SubGraphNodeDefinition,
  'value'
> & {
  qualified_id: string
  value: QualifiedNetwork
}

/** Record of qualified protocol nodes, used for export and execution. */
export type QualifiedLeanNodes = {
  [id: string]: QualifiedLeanStandardNode | QualifiedSubGraphNodeDefinition
}

export type QualifiedNetwork = Omit<Network, 'workflow'> & {
  workflow: { edges: NetworkEdges; nodes: QualifiedLeanNodes }
}

/**
 * Type guard to check if a protocol node is a {@link SubGraphNodeDefinition}.
 * @param node - The node to check
 * @returns True if the node declares a network workflow
 */
export const isSubGraphNodeDefinition = (
  node: LeanNodes[string]
): node is SubGraphNodeDefinition => {
  return 'node_type' in node && node.node_type === NodeType.NETWORK
}

/** Type guard for the frontend-only overload family node. */
export const isOverloadNodeDefinition = (
  node: NodeDefinitions
): node is OverloadNodeDefinition => node.node_type === NodeType.OVERLOAD

// ── Private helpers ──

/**
 * Widening rank for the `bool → int → float` numeric chain, used by {@link isTypeCompatible}. A
 * source may widen into a target only if its rank is lower or equal. Other numeric types
 * (`double`, `unsigned`, `unsigned int`) are not part of this chain and require an exact match.
 */
const NUMERIC_WIDENING_RANK: Partial<Record<Type, number>> = {
  [Type.BOOLEAN]: 0,
  [Type.INT]: 1,
  [Type.FLOAT]: 2,
}
