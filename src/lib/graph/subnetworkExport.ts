import type {
  LinkedDocument,
  LinkedWorkflowFile,
  WorkflowGraph,
} from '../../../protocol/linkedWorkflows'

/**
 * Isolate one group from an expanded snapshot, keeping its public interface.
 * @param parent Saved root with profile paths relative to the export target.
 * @param path Stable group IDs from the root through the current selection.
 * @returns The standalone document, its wrapper key and nearest owning file.
 * @throws If the selection is no longer an embedded group.
 */
export function subnetworkExport(parent: LinkedDocument, path: string[]) {
  let graph = parent.workflow
  let scope = parent.registry
  let owner: LinkedWorkflowFile | undefined
  let profile = parent.backend_configuration
  for (const [depth, id] of path.entries()) {
    const entry = Object.entries(graph.nodes).find(
      ([key, node]) => (node.id ?? key) === id
    )
    if (!entry) break
    const [key, node] = entry
    if (!node.workflow) break
    const file = node.metadata?.linked_workflow
    if (depth + 1 === path.length) {
      if (node.kind !== 'group' || file) break
      // A single group exports its own bindings. Parent edges, sibling types
      // and the parent's interface selector belong to the parent document.
      const document: LinkedDocument = {
        version: 1,
        registry: parent.registry,
        registries: groupRegistries(parent, scope, node.workflow),
        workflow: { nodes: { [key]: node }, edges: {} },
        ...(profile && { backend_configuration: profile }),
        ...(parent.required_features && {
          required_features: parent.required_features,
        }),
      }
      return { document, key, owner }
    }
    graph = node.workflow
    scope = node.registry ?? scope
    if (file) owner = file
    if (file?.backend_profile) profile = file.backend_profile.document
  }
  throw new Error('Select one embedded subnetwork to export.')
}

// ── Private helpers ──

function groupRegistries(
  parent: LinkedDocument,
  scope: string,
  graph: WorkflowGraph
) {
  const registries: Record<string, Record<string, unknown>> = Object.create(
    null
  )
  function collect(graph: WorkflowGraph, source: string, target: string) {
    const types = parent.registries[source] as Record<string, unknown>
    const table = (registries[target] ??= Object.create(null))
    for (const node of Object.values(graph.nodes)) {
      if (node.kind !== 'group' && node.type)
        table[node.type] = types[node.type]
      if (node.workflow)
        collect(node.workflow, node.registry ?? source, node.registry ?? target)
    }
  }
  collect(graph, scope, parent.registry)
  return registries
}
