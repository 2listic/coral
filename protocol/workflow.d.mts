import type {
  SavedWorkflow,
  WorkflowDocument,
} from '../src/lib/types/executionService'
import type {
  LeanStandardNode,
  ParameterExposure,
  StandardNodeDefinition,
} from '../src/lib/types/nodeTypes'

type EditorRegistry = Record<string, unknown> & { __backend: { id: string } }

export const stageInputBindings: unique symbol
export const editorScopes: unique symbol
export const editorSource: unique symbol
export type ConfigurationInstancePort = {
  port_id: string
  name: string
  type: ParameterExposure['type']
  configuration_path: string[]
  choices?: string[]
}
type ReservedIds = { inputs?: Iterable<string>; outputs?: Iterable<string> }
type InstancePorts<T> = { inputs?: T[]; outputs?: T[] }
export function assertCurrentPortFormat(
  document: Pick<SavedWorkflow | WorkflowDocument, 'workflow'>
): void
export function configurationPortId(
  path: readonly string[],
  usedIds: Iterable<string>
): string
export function configurationInstancePorts(
  exposures: readonly ParameterExposure[],
  reserved?: ReservedIds
): InstancePorts<ConfigurationInstancePort>
export function configurationExposures(
  ports?: InstancePorts<{
    port_id: string
    name: string
    type: string
    configuration_path?: string[]
    choices?: string[]
  }>,
  reserved?: ReservedIds
): ParameterExposure[]
export function groupPortId(endpoint: { node: string; port: string }): string
export function flattenGroups(
  workflow: WorkflowDocument['workflow'],
  registry: EditorRegistry
): WorkflowDocument['workflow']
export function editorDefinitions(
  document: SavedWorkflow,
  registry: EditorRegistry
): EditorRegistry
export function withInstanceFilePorts(
  definition: StandardNodeDefinition,
  node: Pick<LeanStandardNode, 'file_inputs' | 'file_outputs'>
): StandardNodeDefinition

export function saveWorkflow(
  network: WorkflowDocument,
  registry: EditorRegistry
): SavedWorkflow
export function openWorkflow(
  document: SavedWorkflow,
  registry: EditorRegistry,
  editor?: boolean
): {
  network: WorkflowDocument
  paths: Record<string, string[]>
}
