import {
  editorDefinitions,
  editorSource,
  openWorkflow,
  saveWorkflow,
  assertCurrentPortFormat,
} from '../workflow.mjs'
import type {
  SavedWorkflow,
  WorkflowDocument,
} from '../../src/lib/types/executionService'
import {
  isSubGraphNodeDefinition,
  type LeanNodes,
  type StandardNodeDefinition,
} from '../../src/lib/types/nodeTypes'
import { assertConfiguration } from '../../src/lib/parameters/configurationSchema'
import { inheritedParameters } from '../../src/lib/parameters/configurationPreview'

type Registry = Parameters<typeof editorDefinitions>[1]

/** Resolve the saved scopes once, including types unavailable while offline. */
export function openEditorWorkflow(
  document: SavedWorkflow,
  registry: Registry
) {
  assertCurrentPortFormat(document)
  const definitions = editorDefinitions(document, registry)
  const { network, paths } = openWorkflow(document, definitions, true)
  assertWorkflowConfigurations(network.workflow.nodes, definitions)
  return { network, paths, definitions }
}

/** Validate the effective configuration before encoding the named signatures. */
export function saveEditorWorkflow(network: WorkflowDocument, live: Registry) {
  const source = network[editorSource]
  const definitions = source ? editorDefinitions(source, live) : live
  assertWorkflowConfigurations(network.workflow.nodes, definitions)
  return saveWorkflow(network, definitions)
}

export function assertWorkflowConfigurations(
  nodes: LeanNodes,
  definitions: Record<string, unknown>,
  path: string[] = []
) {
  for (const [id, node] of Object.entries(nodes)) {
    const location = [...path, node.name ?? id]
    const definition = definitions[node.type] as
      | (Pick<
          StandardNodeDefinition,
          'configuration' | 'configuration_schema'
        > & {
          value?: { registry?: Record<string, unknown> }
        })
      | undefined
    if (definition?.configuration_schema !== undefined)
      try {
        assertConfiguration(
          inheritedParameters(
            definition.configuration ?? {},
            node.configuration ?? {}
          ),
          definition.configuration_schema
        )
      } catch (error) {
        throw new Error(
          `${location.join(' / ')}: ${error instanceof Error ? error.message : String(error)}`
        )
      }
    if (isSubGraphNodeDefinition(node))
      assertWorkflowConfigurations(
        node.value.workflow.nodes,
        definition?.value?.registry ?? definitions,
        location
      )
  }
}
