import type { SavedWorkflow } from '../types/executionService'

type Graph = SavedWorkflow['workflow']
type Node = Record<string, unknown> & {
  name?: string
  position?: { x: number; y: number }
  workflow?: Graph
}

/**
 * Describes a change to the canvas for a short desktop notification.
 * @param before - The saved workflow before the edit.
 * @param after - The saved workflow after the edit.
 * @returns A short description of the changes, including changes in subnetworks.
 */
export function summarizeWorkflowEdit(
  before: SavedWorkflow,
  after: SavedWorkflow
): string {
  const counts = { Added: 0, Removed: 0, Renamed: 0, Moved: 0, Updated: 0 }
  let connectionsChanged = false

  function compareGraphs(previous: Graph, next: Graph) {
    connectionsChanged ||=
      JSON.stringify(previous.edges) !== JSON.stringify(next.edges)
    counts.Removed += Object.keys(previous.nodes).filter(
      (key) => !Object.hasOwn(next.nodes, key)
    ).length
    for (const [key, value] of Object.entries(next.nodes)) {
      if (!Object.hasOwn(previous.nodes, key)) {
        counts.Added++
        continue
      }

      const { name, position, workflow, ...fields } = value as Node
      const {
        name: oldName,
        position: oldPosition,
        workflow: oldWorkflow,
        ...oldFields
      } = previous.nodes[key] as Node
      if (name !== oldName) counts.Renamed++
      if (position?.x !== oldPosition?.x || position?.y !== oldPosition?.y)
        counts.Moved++
      if (JSON.stringify(fields) !== JSON.stringify(oldFields)) counts.Updated++
      if (workflow && oldWorkflow) compareGraphs(oldWorkflow, workflow)
    }
  }

  compareGraphs(before.workflow, after.workflow)
  const changes = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(
      ([action, count]) =>
        `${action} ${count} ${count === 1 ? 'node' : 'nodes'}`
    )
  if (connectionsChanged) changes.push('Updated connections')
  if (changes.length > 2)
    return `${changes.slice(0, 2).join(' · ')} · +${changes.length - 2} more`
  return changes.join(' · ') || 'Updated workflow'
}
