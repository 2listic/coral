import type {
  LocalWorkflowSource,
  SavedWorkflow,
} from '../src/lib/types/executionService.js'
import type { BackendSettingsDocument } from '../src/lib/types/settingsFile.js'

export type Endpoint = { node: string; port: string }
export type Ports = Record<string, Endpoint>
export type ChildDashboardTemplate = {
  document: unknown
  wrapper?: string
}
export type LinkedWorkflowFile = {
  source: LocalWorkflowSource
  path: string
  wrapper?: string
  backend_profile?: { document: BackendSettingsDocument; digest?: string }
  dashboard_template?: ChildDashboardTemplate
}
export type WorkflowNode = Record<string, unknown> & {
  kind: string
  id?: string
  name?: string
  type?: string
  registry?: string
  workflow?: WorkflowGraph
  inputs?: Ports
  outputs?: Ports
  link?: { path: string }
  metadata?: Record<string, unknown> & {
    linked_workflow?: LinkedWorkflowFile
    dashboard_template?: ChildDashboardTemplate
  }
}
export type WorkflowGraph = {
  nodes: Record<string, WorkflowNode>
  edges: Record<string, { source: Endpoint; target: Endpoint }>
}
export type LinkedDocument = SavedWorkflow & {
  workflow: WorkflowGraph
  extensions?: Record<string, unknown>
  required_features?: string[]
}
export const asLinkedDocument = (document: SavedWorkflow) =>
  document as LinkedDocument

export const linkedInterfaceKey = 'dealiix.linked_interface.v1'

/** Resolve an editor ID to the storage key required by the linked file format. */
export function linkedInterfaceSelection(
  document: SavedWorkflow,
  id?: string | null
) {
  const stored = document.extensions?.[linkedInterfaceKey]
  if (id === null || (id === undefined && stored === undefined)) return null
  const entry = Object.entries(asLinkedDocument(document).workflow.nodes).find(
    ([key, node]) =>
      id === undefined ? key === stored : (node.id ?? key) === id
  )
  if (entry) {
    const [key, node] = entry
    if (
      node.kind === 'group' &&
      node.workflow &&
      !node.link &&
      !node.metadata?.linked_workflow
    )
      return { id: node.id ?? key, key }
  }
  throw new Error(
    'Choose an embedded top-level subnetwork or clear the linked interface before saving.'
  )
}

export const relativeWorkflowPath = (path: unknown): path is string =>
  typeof path === 'string' && /^(?![/\\]|[A-Za-z]:)[^\\\0]+$/.test(path)

export function hasWorkflowLinks(graph: WorkflowGraph): boolean {
  return Object.values(graph.nodes).some((node) =>
    Boolean(
      node.link ||
        node.metadata?.linked_workflow ||
        (node.workflow && hasWorkflowLinks(node.workflow))
    )
  )
}

export function linkInstances(graph: WorkflowGraph): WorkflowNode[] {
  return Object.values(graph.nodes).flatMap((node) => [
    ...(node.metadata?.linked_workflow ? [node] : []),
    ...(node.workflow ? linkInstances(node.workflow) : []),
  ])
}

export function linkSourceKey(source: LocalWorkflowSource) {
  return JSON.stringify([source.directory, source.fileName])
}

export function compactWorkflow(
  graph: WorkflowGraph,
  reference: (link: LinkedWorkflowFile) => string | undefined
): WorkflowGraph {
  return {
    ...graph,
    nodes: Object.fromEntries(
      Object.entries(graph.nodes).map(([id, node]) => {
        const { metadata, workflow, ...body } = node
        const { linked_workflow, ...rest } = metadata ?? {}
        const path = linked_workflow && reference(linked_workflow)
        return [
          id,
          {
            ...body,
            ...(Object.keys(rest).length && { metadata: rest }),
            ...(path
              ? { link: { path } }
              : workflow && {
                  workflow: compactWorkflow(workflow, reference),
                }),
          },
        ]
      })
    ),
  }
}

export function executionWorkflow(document: LinkedDocument): SavedWorkflow {
  const links: { node_path: string[]; path: string; revision: string }[] = []
  const profiles: Array<
    NonNullable<LinkedWorkflowFile['backend_profile']> & {
      node_path: string[]
    }
  > = []
  function collect(graph: WorkflowGraph, parent: string[]) {
    for (const [key, node] of Object.entries(graph.nodes)) {
      const node_path = [...parent, node.id ?? key]
      const file = node.metadata?.linked_workflow
      if (file)
        links.push({
          node_path,
          path: file.path,
          revision: file.source.revision,
        })
      if (file?.backend_profile)
        profiles.push({ node_path, ...file.backend_profile })
      if (node.workflow) collect(node.workflow, node_path)
    }
  }
  collect(document.workflow, [])
  return {
    ...document,
    workflow: compactWorkflow(document.workflow, () => undefined),
    ...(profiles.length && {
      required_features: [
        ...new Set([
          ...(document.required_features ?? []),
          'linked_workflow_profiles',
        ]),
      ],
    }),
    ...(links.length && {
      extensions: {
        ...document.extensions,
        linked_workflow_revisions: links,
        ...(profiles.length && { linked_workflow_profiles: profiles }),
      },
    }),
  }
}
