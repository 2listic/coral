import { saveWorkflow } from '../../../protocol/workflow.mjs'
import type {
  SavedWorkflow,
  WorkflowDocument,
} from '../../../src/lib/types/executionService.js'
import { checkWorkflow, definitionFor, fail, registryAt } from './backend.ts'
import type { Discovery, JsonObject } from './backend.ts'

type Graph = {
  nodes: Record<string, WorkflowNode>
  edges: Record<string, unknown>
}
type WorkflowNode = JsonObject & {
  id?: string
  type?: string
  registry?: string
  workflow?: Graph
}

export function locateNode(graph: Graph, id: string) {
  const match = Object.entries(graph.nodes).find(
    ([key, node]) => (node.id ?? key) === id
  )
  if (!match) fail('unknown_node', `The graph has no node ${id}`)
  return match[1]
}

export function graphAt(document: SavedWorkflow, path: string[]) {
  let graph = document.workflow as Graph
  let scope = document.registry
  const delegated: string[] = []
  for (const id of path) {
    const node = locateNode(graph, id)
    if (!node.workflow) fail('unknown_scope', `${id} has no child workflow`)
    graph = node.workflow
    scope = node.registry ?? scope
    if (node.kind === 'delegated' && node.type) delegated.push(node.type)
  }
  return { graph, scope, delegated }
}

export function unusedKey(entries: Record<string, unknown>) {
  let index = 0
  while (Object.hasOwn(entries, String(index))) index++
  return String(index)
}

export function addNode(
  discovery: Discovery,
  input: JsonObject | undefined,
  path: string[],
  type: string,
  id: string,
  settings?: JsonObject
) {
  const document = input
    ? (structuredClone(checkWorkflow(input)) as SavedWorkflow)
    : {
        version: 1 as const,
        registry: discovery.header.id,
        registries: { [discovery.header.id]: {} },
        workflow: { nodes: {}, edges: {} },
      }
  const { graph, scope, delegated: registryPath } = graphAt(document, path)
  if (
    Object.entries(graph.nodes).some(([key, node]) => (node.id ?? key) === id)
  )
    fail('duplicate_node', `Node ID ${id} already exists`)
  const definition = definitionFor(
    registryAt(discovery.registry, registryPath),
    type
  )
  const delegated = definition.node_type === 'network'
  const child =
    typeof definition.value === 'object' ? definition.value.registry : undefined
  if (delegated && !child)
    fail('unsupported_node', `${type} has no published child registry`)
  const instance = {
    type,
    stable_id: id,
    ...(delegated && {
      node_type: 'network',
      value: { workflow: { nodes: {}, edges: {} } },
    }),
  } as WorkflowDocument['workflow']['nodes'][string]
  const entry = saveWorkflow(
    { version: 1, workflow: { nodes: { '0': instance }, edges: {} } },
    { __backend: { id: scope }, [type]: definition }
  )
  const signatures = document.registries[scope] as JsonObject
  if (!Object.hasOwn(document.registries, scope))
    fail(
      'invalid_workflow',
      'The document is missing the selected registry scope'
    )
  // An existing signature remains the reference for the saved workflow.
  if (!Object.hasOwn(signatures, type)) {
    const signature = (entry.registries[scope] as JsonObject)[type]
    Object.defineProperty(signatures, type, {
      value: signature,
      enumerable: true,
      writable: true,
    })
  }
  const node: WorkflowNode = {
    ...(entry.workflow.nodes['0'] as WorkflowNode),
    ...settings,
    id,
    type,
    kind: delegated ? 'delegated' : 'registered',
  }
  if (delegated) {
    const childScope = (entry.workflow.nodes['0'] as WorkflowNode).registry!
    node.registry = childScope
    if (!Object.hasOwn(document.registries, childScope))
      document.registries[childScope] = entry.registries[childScope]
    node.workflow = { nodes: {}, edges: {} }
  }
  if (
    definition.scalar &&
    settings &&
    Object.hasOwn(settings, 'value') &&
    !Object.hasOwn(settings, 'configuration')
  )
    delete node.configuration
  graph.nodes[unusedKey(graph.nodes)] = node
  return checkWorkflow(document)
}
