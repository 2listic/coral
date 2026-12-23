import type {
  Endpoint,
  Ports,
  WorkflowGraph,
  WorkflowNode,
} from './linkedWorkflows.ts'
import { groupPortId } from './workflow.mjs'

export class WorkflowGroupingError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message)
  }
}

export function unusedWorkflowKey(
  entries: Record<string, unknown>,
  preferred?: string
) {
  if (preferred !== undefined && !Object.hasOwn(entries, preferred))
    return preferred
  let index = 0
  while (Object.hasOwn(entries, String(index))) index++
  return String(index)
}

const idOf = (key: string, node: WorkflowNode) => node.id ?? key

function rewritePorts(
  ports: Ports | undefined,
  rewrite: (endpoint: Endpoint) => Endpoint
) {
  if (!ports) return
  for (const [name, endpoint] of Object.entries(ports))
    ports[name] = rewrite(endpoint)
}

export function groupWorkflowNodes(
  graph: WorkflowGraph,
  owner: WorkflowNode | undefined,
  id: string,
  selection: readonly string[],
  options: { name?: string; position?: { x: number; y: number } }
) {
  const selected = new Set(selection)
  const members = Object.entries(graph.nodes).filter(([key, node]) =>
    selected.has(idOf(key, node))
  )
  if (members.length !== selected.size)
    throw new WorkflowGroupingError(
      'unknown_node',
      'A selected node no longer exists'
    )
  if (!selected.size || selected.size !== selection.length)
    throw new WorkflowGroupingError(
      'invalid_group',
      'Choose a nonempty list of distinct nodes'
    )
  if (Object.entries(graph.nodes).some(([key, node]) => idOf(key, node) === id))
    throw new WorkflowGroupingError(
      'duplicate_node',
      `Node ID ${id} already exists`
    )

  if (
    owner?.kind === 'delegated' &&
    Object.values(owner.inputs ?? {}).some(({ node }) => selected.has(node))
  )
    throw new WorkflowGroupingError(
      'delegated_stage_input',
      'A delegated stage input must remain bound to an immediate configuration input'
    )

  const child: WorkflowGraph = { nodes: Object.fromEntries(members), edges: {} }
  const group: WorkflowNode = {
    kind: 'group',
    id,
    ...options,
    inputs: {},
    outputs: {},
    workflow: child,
  }
  function expose(endpoint: Endpoint, direction: 'inputs' | 'outputs') {
    if (!selected.has(endpoint.node)) return endpoint
    const port = groupPortId(endpoint)
    group[direction]![port] = endpoint
    return { node: id, port }
  }

  for (const [key, edge] of Object.entries(graph.edges)) {
    if (selected.has(edge.source.node) && selected.has(edge.target.node)) {
      child.edges[key] = edge
      delete graph.edges[key]
    } else {
      graph.edges[key] = {
        source: expose(edge.source, 'outputs'),
        target: expose(edge.target, 'inputs'),
      }
    }
  }
  rewritePorts(owner?.inputs, (endpoint) => expose(endpoint, 'inputs'))
  rewritePorts(owner?.outputs, (endpoint) => expose(endpoint, 'outputs'))
  // Keep the group's key out of the siblings' former key space.
  const key = unusedWorkflowKey(graph.nodes)
  for (const [member] of members) delete graph.nodes[member]
  graph.nodes[key] = group
}

export function ungroupWorkflowNode(
  graph: WorkflowGraph,
  owner: WorkflowNode | undefined,
  id: string
) {
  const entry = Object.entries(graph.nodes).find(
    ([key, node]) => idOf(key, node) === id
  )
  if (!entry)
    throw new WorkflowGroupingError(
      'unknown_node',
      `The graph has no node ${id}`
    )
  const [key, group] = entry
  if (group.kind !== 'group' || !group.workflow || group.link)
    throw new WorkflowGroupingError(
      'unsupported_node',
      'Select a transparent group'
    )
  if (group.metadata?.linked_workflow)
    throw new WorkflowGroupingError(
      'unsupported_node',
      'Embed the linked workflow before dissolving its own boundary'
    )
  if (group.metadata && Object.keys(group.metadata).length)
    throw new WorkflowGroupingError(
      'unsupported_node',
      'This group has metadata attached to its own identity'
    )

  const siblings = new Set(
    Object.entries(graph.nodes)
      .filter(([sibling]) => sibling !== key)
      .map(([sibling, node]) => idOf(sibling, node))
  )
  for (const [member, node] of Object.entries(group.workflow.nodes)) {
    const childId = idOf(member, node)
    if (siblings.has(childId))
      throw new WorkflowGroupingError(
        'duplicate_node',
        `Node ID ${childId} would collide after ungrouping`
      )
  }
  function unwrap(endpoint: Endpoint, direction: 'inputs' | 'outputs') {
    if (endpoint.node !== id) return endpoint
    const bindings = group[direction]
    if (!bindings || !Object.hasOwn(bindings, endpoint.port))
      throw new WorkflowGroupingError(
        'incompatible_port',
        `Unknown group port ${endpoint.port}`
      )
    return bindings[endpoint.port]
  }

  for (const [edgeKey, edge] of Object.entries(graph.edges))
    graph.edges[edgeKey] = {
      source: unwrap(edge.source, 'outputs'),
      target: unwrap(edge.target, 'inputs'),
    }
  rewritePorts(owner?.inputs, (endpoint) => unwrap(endpoint, 'inputs'))
  rewritePorts(owner?.outputs, (endpoint) => unwrap(endpoint, 'outputs'))
  delete graph.nodes[key]
  for (const [member, node] of Object.entries(group.workflow.nodes)) {
    const newKey = unusedWorkflowKey(graph.nodes, member)
    graph.nodes[newKey] =
      newKey === member ? node : { ...node, id: idOf(member, node) }
  }
  for (const [edgeKey, edge] of Object.entries(group.workflow.edges))
    graph.edges[unusedWorkflowKey(graph.edges, edgeKey)] = edge
}
