import type {
  SavedWorkflow,
  WorkflowDocument,
} from '../src/lib/types/executionService'
import type {
  LeanStandardNode,
  StandardNodeDefinition,
} from '../src/lib/types/nodeTypes'

type EditorRegistry = Record<string, unknown> & { __backend: { id: string } }

export const editorScopes: unique symbol
export const editorSource: unique symbol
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
