export function workflowSearchTerms(document: unknown) {
  const terms = new Set<string>()
  function visit(value: unknown) {
    if (!value || typeof value !== 'object' || terms.size >= 100) return
    const graph = value as Record<string, unknown>
    const nodes = graph.nodes
    if (!nodes || typeof nodes !== 'object') return
    for (const candidate of Object.values(nodes)) {
      if (!candidate || typeof candidate !== 'object') continue
      const { name, type, workflow, value } = candidate
      for (const label of [name, type]) {
        if (typeof label === 'string') terms.add(label.slice(0, 120))
      }
      visit(workflow ?? value?.workflow)
      if (terms.size >= 100) break
    }
  }
  if (document && typeof document === 'object' && 'workflow' in document)
    visit(document.workflow)
  return [...terms]
}
