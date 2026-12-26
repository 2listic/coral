import { isDeepStrictEqual } from 'node:util'
import { join, relative, resolve } from 'node:path'
import type {
  LocalWorkflowSource,
  LocalWorkflowTarget,
  SavedWorkflow,
} from '../../src/lib/types/executionService.js'
import type { BackendSettingsDocument } from '../../src/lib/types/settingsFile.js'
import {
  asLinkedDocument,
  compactWorkflow,
  linkInstances,
  linkedInterfaceKey,
  relativeWorkflowPath,
  type LinkedDocument,
  type LinkedWorkflowFile,
  type WorkflowGraph,
  type WorkflowNode,
} from '../../protocol/linkedWorkflows.js'
import { dashboardKey } from '../../src/lib/dashboard/layout.js'
import { readLocalWorkflow, saveLocalWorkflow } from './localWorkflowFiles.js'

type CheckDocument = (_document: unknown) => SavedWorkflow
const filePath = ({ directory, fileName }: LocalWorkflowTarget) =>
  join(directory, fileName)
const directions = ['inputs', 'outputs'] as const
const same = isDeepStrictEqual

function interfaceFor(document: LinkedDocument) {
  const name = document.extensions?.[linkedInterfaceKey]
  if (name !== undefined) {
    const node = typeof name === 'string' && document.workflow.nodes[name]
    if (!node || node.kind !== 'group' || !node.workflow)
      throw new Error(
        'The linked workflow interface must name a top-level group.'
      )
    return { wrapper: name as string, node }
  }
  const entries = Object.entries(document.workflow.nodes)
  const [key, node] = entries[0] ?? []
  const wrapper =
    entries.length === 1 &&
    !Object.keys(document.workflow.edges).length &&
    node?.kind === 'group'
      ? key
      : undefined
  return {
    wrapper,
    node:
      wrapper === undefined
        ? {
            kind: 'group',
            inputs: {},
            outputs: {},
            workflow: document.workflow,
          }
        : node,
  }
}

function mergeRegistry(
  registries: SavedWorkflow['registries'],
  root: string,
  incoming: LinkedDocument
) {
  const current = registries[root] as Record<string, unknown>
  const signatures = incoming.registries[incoming.registry] as Record<
    string,
    unknown
  >
  const merged = { ...current }
  for (const [type, raw] of Object.entries(signatures)) {
    if (!Object.hasOwn(merged, type)) {
      merged[type] = raw
      continue
    }
    type Port = { type: string }
    type Signature = {
      inputs: Record<string, Port>
      outputs: Record<string, Port>
    }
    const before = merged[type] as Signature
    const incoming = raw as Signature
    const ports = { ...before, ...incoming }
    for (const direction of directions) {
      for (const [port, definition] of Object.entries(incoming[direction])) {
        if (
          Object.hasOwn(before[direction], port) &&
          before[direction][port].type !== definition.type
        )
          throw new Error(
            `The linked workflow uses a different type for ${type} / ${port}.`
          )
      }
      ports[direction] = { ...incoming[direction], ...before[direction] }
    }
    merged[type] = ports
  }
  registries[root] = merged
  const names = new Map([[incoming.registry, root]])
  for (const [scope, table] of Object.entries(incoming.registries)) {
    if (scope === incoming.registry) continue
    let alias = scope
    let suffix = 0
    while (Object.hasOwn(registries, alias) && !same(registries[alias], table))
      alias = `${scope}-${++suffix}`
    names.set(scope, alias)
    if (!Object.hasOwn(registries, alias)) registries[alias] = table
  }
  const remap = (graph: WorkflowGraph) => {
    for (const node of Object.values(graph.nodes)) {
      if (node.registry && names.has(node.registry))
        node.registry = names.get(node.registry)
      if (node.workflow) remap(node.workflow)
    }
  }
  remap(incoming.workflow)
}

export async function resolveWorkflowLinks(
  saved: SavedWorkflow,
  origin: LocalWorkflowTarget | undefined,
  check: CheckDocument
): Promise<LinkedDocument> {
  const document = asLinkedDocument(structuredClone(check(saved)))
  const files = new Map<string, Awaited<ReturnType<typeof readLocalWorkflow>>>()
  const resolveGraph = async (
    graph: WorkflowGraph,
    owner: LocalWorkflowTarget | undefined,
    scope: string,
    ancestors: Set<string>
  ) => {
    for (const [key, node] of Object.entries(graph.nodes)) {
      if (node.metadata) delete node.metadata.linked_workflow
      if (node.link) {
        const { path } = node.link
        if (!owner || !relativeWorkflowPath(path))
          throw new Error(`Choose a local parent file to resolve ${path}.`)
        const file = resolve(owner.directory, path)
        try {
          const loaded = files.get(file) ?? (await readLocalWorkflow(file))
          files.set(file, loaded)
          const canonical = filePath(loaded.source)
          if (ancestors.has(canonical))
            throw new Error('Circular workflow link.')
          const referenced = asLinkedDocument(check(JSON.parse(loaded.content)))
          if (referenced.registry !== document.registry)
            throw new Error(
              `Expected registry ${document.registry}, found ${referenced.registry}.`
            )
          mergeRegistry(document.registries, scope, referenced)
          await resolveGraph(
            referenced.workflow,
            loaded.source,
            scope,
            new Set([...ancestors, canonical])
          )
          const { node: exported, wrapper } = interfaceFor(referenced)
          const association = referenced.backend_configuration
          if (
            association &&
            'path' in association &&
            !relativeWorkflowPath(association.path)
          )
            throw new Error('Invalid backend profile path.')
          const backend_profile =
            association &&
            ('path' in association
              ? {
                  document: JSON.parse(
                    (
                      await readLocalWorkflow(
                        resolve(loaded.source.directory, association.path)
                      )
                    ).content
                  ) as BackendSettingsDocument,
                  digest: association.digest,
                }
              : { document: association })
          const unwrap = !exported.metadata?.linked_workflow
          const body = unwrap ? exported.workflow! : referenced.workflow
          const boundary = (direction: (typeof directions)[number]) =>
            unwrap
              ? (exported[direction] ?? {})
              : Object.fromEntries(
                  Object.keys(exported[direction] ?? {}).map((port) => [
                    port,
                    { node: exported.id ?? wrapper!, port },
                  ])
                )
          for (const direction of directions) {
            const ports = boundary(direction)
            for (const [id, endpoint] of Object.entries(
              node[direction] ?? {}
            )) {
              if (Object.hasOwn(ports, id)) continue
              const nodeId = node.id ?? key
              const used = Object.entries(graph.edges)
                .filter(([, edge]) => {
                  const end = direction === 'inputs' ? edge.target : edge.source
                  return end.node === nodeId && end.port === id
                })
                .map(
                  ([edge, { source, target }]) =>
                    `${edge} (${source.node}/${source.port} → ${target.node}/${target.port})`
                )
              if (used.length)
                throw new Error(
                  `The connected port ${id} was removed from the linked workflow. Repair connections ${used.join(', ')}.`
                )
              if (Object.values(ports).some((port) => same(port, endpoint)))
                throw new Error(
                  `The public port ID ${id} changed in the linked workflow.`
                )
            }
            node[direction] = ports
          }
          document.required_features = [
            ...new Set([
              ...(document.required_features ?? []),
              ...(referenced.required_features ?? []),
            ]),
          ]
          if (!document.required_features.length)
            delete document.required_features
          node.workflow = body
          const dashboard = referenced.extensions?.[dashboardKey]
          node.metadata = {
            ...node.metadata,
            linked_workflow: {
              path,
              source: loaded.source,
              wrapper: unwrap ? wrapper : undefined,
              ...(backend_profile && { backend_profile }),
              ...(dashboard !== undefined && {
                dashboard_template: {
                  document: dashboard,
                  ...(unwrap &&
                    wrapper !== undefined && {
                      wrapper: exported.id ?? wrapper,
                    }),
                },
              }),
            },
          }
          delete node.link
        } catch (error) {
          throw new Error(
            `${path}: ${error instanceof Error ? error.message : String(error)}`
          )
        }
      } else if (node.workflow) {
        await resolveGraph(
          node.workflow,
          owner,
          node.registry ?? scope,
          ancestors
        )
      }
    }
  }
  await resolveGraph(
    document.workflow,
    origin,
    document.registry,
    new Set(origin ? [filePath(origin)] : [])
  )
  return document
}

export async function createWorkflowLink(
  document: SavedWorkflow,
  origin: LocalWorkflowTarget,
  source: LocalWorkflowSource,
  embed: boolean,
  check: CheckDocument
): Promise<LinkedDocument> {
  const parent = asLinkedDocument(structuredClone(check(document)))
  const path = relative(origin.directory, filePath(source))
    .split('\\')
    .join('/')
  if (!relativeWorkflowPath(path))
    throw new Error(
      'The linked workflow must be on the same filesystem volume.'
    )
  // Embedding rebases nested references through the selected document before detaching them.
  // A new wrapper has no explicit ID, so its key must be free both as
  // a storage key and as an endpoint ID (including IDs assigned by MCP).
  const occupied = new Set(Object.keys(parent.workflow.nodes))
  for (const node of Object.values(parent.workflow.nodes))
    if (node.id !== undefined) occupied.add(node.id)
  let index = 0
  while (occupied.has(String(index))) index++
  const key = String(index)
  parent.workflow.nodes[key] = {
    kind: 'group',
    name: source.fileName.replace(/(\.network)?\.json$/i, ''),
    position: {
      x: 0,
      y:
        Math.max(
          -180,
          ...Object.values(parent.workflow.nodes).map(
            (node) => (node.position as { y: number } | undefined)?.y ?? 0
          )
        ) + 180,
    },
    inputs: {},
    outputs: {},
    link: { path },
  }
  const resolved = await resolveWorkflowLinks(parent, origin, check)
  if (embed) {
    const node = resolved.workflow.nodes[key]
    for (const embedded of [node, ...linkInstances(node.workflow!)]) {
      const linked = embedded.metadata?.linked_workflow?.dashboard_template
      if (linked) embedded.metadata!.dashboard_template = linked
    }
    delete node.metadata?.linked_workflow
    node.workflow = compactWorkflow(node.workflow!, () => undefined)
  }
  return resolved
}

export async function saveLinkedWorkflow(
  link: LinkedWorkflowFile,
  group: WorkflowNode,
  registries: SavedWorkflow['registries'],
  scope: string,
  check: CheckDocument
): Promise<LocalWorkflowSource> {
  const current = await readLocalWorkflow(filePath(link.source))
  if (current.source.revision !== link.source.revision)
    throw new Error(
      'Linked workflow changed on disk. Reload its version or save your edits to a separate file.'
    )
  const document = asLinkedDocument(check(JSON.parse(current.content)))
  if (!group.workflow) throw new Error('Missing linked workflow contents.')
  const workflow = compactWorkflow(group.workflow, (child) => child.path)
  const { node } = interfaceFor(document)
  const { wrapper } = link
  const wrapperKey =
    wrapper ??
    String(
      Math.max(-1, ...Object.keys(document.workflow.nodes).map(Number)) + 1
    )
  const wrapped =
    wrapper !== undefined ||
    directions.some((direction) => Object.keys(group[direction] ?? {}).length)
  const payload: LinkedDocument = {
    ...document,
    registries: {
      ...document.registries,
      ...registries,
      [document.registry]: registries[scope],
    },
    workflow: wrapped
      ? {
          ...document.workflow,
          nodes: {
            ...(wrapper !== undefined && document.workflow.nodes),
            [wrapperKey]: {
              ...(wrapper === undefined
                ? { kind: 'group', name: group.name }
                : node),
              inputs: group.inputs ?? {},
              outputs: group.outputs ?? {},
              workflow,
            },
          },
        }
      : workflow,
  }
  check(payload)
  return saveLocalWorkflow(
    link.source,
    JSON.stringify(payload, null, 2),
    link.source.revision
  )
}
