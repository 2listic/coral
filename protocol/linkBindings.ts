import type {
  LinkedDocument,
  LinkedWorkflowFile,
  WorkflowGraph,
  WorkflowNode,
} from './linkedWorkflows.ts'

export class WorkflowLinkBindingError extends Error {
  constructor(
    message: string,
    readonly nodePath: string[]
  ) {
    super(message)
  }
}

type Link = {
  address: string
  identity: string
  file: LinkedWorkflowFile
}

function visit(
  graph: WorkflowGraph,
  step: (
    node: WorkflowNode,
    path: string[],
    scope: string[]
  ) => Link | undefined,
  parent: string[] = [],
  scope: string[] = []
) {
  for (const [key, node] of Object.entries(graph.nodes)) {
    const path = [...parent, node.id ?? key]
    const link = step(node, path, scope)
    if (!node.workflow) continue
    // A linked document owns its relative paths. Delegated stages also form
    // a separate scope. Inserting a transparent group changes neither.
    const nested = link
      ? [...scope, 'link:' + link.address]
      : node.kind === 'delegated'
        ? [
            ...scope,
            'stage:' + JSON.stringify([path, node.type, node.registry]),
          ]
        : scope
    visit(node.workflow, step, path, nested)
  }
}

/** Rebind only sources authorized by the current desktop workflow. */
export function bindWorkflowLinks(
  previous: LinkedDocument | undefined,
  proposed: LinkedDocument
) {
  const saved = structuredClone(proposed)
  const byAddress = new Map<string, Link>()
  const byIdentity = new Map<string, Link[]>()
  const identity = (path: string[], scope: string[]) =>
    JSON.stringify([...scope, path.at(-1)])
  if (previous)
    visit(previous.workflow, (node, path, scope) => {
      const file = node.metadata?.linked_workflow
      if (!file) return
      const address = JSON.stringify(path)
      const key = identity(path, scope)
      const link = { address, identity: key, file }
      byAddress.set(address, link)
      const instances = byIdentity.get(key) ?? []
      instances.push(link)
      byIdentity.set(key, instances)
      return link
    })

  const reserved = new Set<string>()
  visit(saved.workflow, (node, path) => {
    if (node.kind === 'group' && node.workflow)
      reserved.add(JSON.stringify(path))
    return undefined
  })

  const consumed = new Set<string>()
  visit(saved.workflow, (node, path, scope) => {
    if (node.link)
      throw new WorkflowLinkBindingError(
        'Use Link from file to attach a workflow on this canvas.',
        path
      )
    const claim = node.metadata?.linked_workflow
    if (node.metadata) delete node.metadata.linked_workflow
    if (node.kind !== 'group' || !node.workflow) return

    const key = identity(path, scope)
    let trusted = byAddress.get(JSON.stringify(path))
    if (trusted?.identity !== key) trusted = undefined
    if (!trusted && claim) {
      const matches = (byIdentity.get(key) ?? []).filter(
        ({ address, file }) =>
          !reserved.has(address) &&
          claim.path === file.path &&
          claim.source?.directory === file.source.directory &&
          claim.source?.fileName === file.source.fileName
      )
      if (matches.length !== 1 || consumed.has(matches[0].address))
        throw new WorkflowLinkBindingError(
          'Cannot uniquely identify this existing link in its original workflow scope.',
          path
        )
      trusted = matches[0]
    }
    if (!trusted) return

    consumed.add(trusted.address)
    node.metadata = {
      ...node.metadata,
      linked_workflow: structuredClone(trusted.file),
    }
    return trusted
  })
  return saved
}
