import { saveWorkflow } from '../../../protocol/workflow.mjs'
import { unusedWorkflowKey } from '../../../protocol/workflowGroups.ts'
import type {
  SavedWorkflow,
  WorkflowDocument,
} from '../../../src/lib/types/executionService.js'
import {
  DEFAULT_NODE_HEIGHT,
  DEFAULT_NODE_WIDTH,
  defaultNodePosition,
  nearestFreePosition,
} from '../../../src/lib/graph/nodePlacement.ts'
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
  position?: { x: number; y: number }
  inputs?: Record<string, unknown>
  outputs?: Record<string, unknown>
  file_inputs?: unknown[]
  file_outputs?: unknown[]
  instance_ports?: { inputs?: unknown[]; outputs?: unknown[] }
  configuration_exposures?: { exposures?: unknown[] }
  workflow?: Graph
}

type Signature = {
  inputs?: Record<string, { name?: string; type?: string }>
  outputs?: Record<string, { name?: string; type?: string }>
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
  let owner: WorkflowNode | undefined
  const delegated: string[] = []
  for (const id of path) {
    const node = locateNode(graph, id)
    if (!node.workflow) fail('unknown_scope', `${id} has no child workflow`)
    owner = node
    graph = node.workflow
    scope = node.registry ?? scope
    if (node.kind === 'delegated' && node.type) delegated.push(node.type)
  }
  return { graph, scope, delegated, owner }
}

export { unusedWorkflowKey as unusedKey }

function estimatedSize(node: WorkflowNode, signatures: JsonObject | undefined) {
  const signature = (node.type && signatures?.[node.type]) as
    | Signature
    | undefined
  const inputs = Object.values(signature?.inputs ?? node.inputs ?? {})
  const outputs = Object.values(signature?.outputs ?? node.outputs ?? {})
  const portWidth = (ports: unknown[]) =>
    ports.reduce<number>((width, entry) => {
      const { name, type } = (entry ?? {}) as { name?: string; type?: string }
      return Math.max(
        width,
        (Math.max(name?.length ?? 0, type?.length ?? 0) + 2) * 8
      )
    }, 0)
  const argumentRows = Math.max(
    inputs.length +
      (node.instance_ports?.inputs ?? node.file_inputs ?? []).length,
    outputs.length +
      (node.instance_ports?.outputs ?? node.file_outputs ?? []).length
  )
  const configurationRows = node.configuration_exposures?.exposures?.length ?? 0
  const title = typeof node.name === 'string' ? node.name : (node.type ?? '')
  return {
    width: Math.max(
      DEFAULT_NODE_WIDTH,
      100 + title.length * 8,
      64 + portWidth(inputs) + portWidth(outputs)
    ),
    height:
      DEFAULT_NODE_HEIGHT +
      48 * (Math.max(0, argumentRows - 1) + configurationRows),
  }
}

export function appendWorkflowNode(
  graph: Graph,
  signatures: JsonObject | undefined,
  node: WorkflowNode & { id: string }
) {
  if (
    Object.entries(graph.nodes).some(
      ([key, other]) => (other.id ?? key) === node.id
    )
  )
    fail('duplicate_node', `Node ID ${node.id} already exists`)

  graph.nodes[unusedWorkflowKey(graph.nodes)] = node
  // Leave malformed settings to the workflow schema instead of repairing them.
  if (
    node.position !== undefined &&
    (!Number.isFinite(node.position?.x) || !Number.isFinite(node.position?.y))
  )
    return

  const siblings = Object.values(graph.nodes)
  const occupied = siblings.flatMap((other, index) =>
    other === node
      ? []
      : [
          {
            ...estimatedSize(other, signatures),
            position: other.position ?? defaultNodePosition(index),
          },
        ]
  )
  node.position = nearestFreePosition(
    {
      ...estimatedSize(node, signatures),
      position: node.position ?? defaultNodePosition(siblings.indexOf(node)),
    },
    occupied
  )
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
  const { graph, signatures, node } = registeredNode(
    discovery,
    document,
    path,
    type,
    id,
    settings
  )
  appendWorkflowNode(graph, signatures, node)
  return checkWorkflow(document)
}

export function registeredNode(
  discovery: Discovery,
  document: SavedWorkflow,
  path: string[],
  type: string,
  id: string,
  settings?: JsonObject
) {
  const { graph, scope, delegated: registryPath } = graphAt(document, path)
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
  const node: WorkflowNode & { id: string } = {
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
  return { graph, signatures, node }
}
