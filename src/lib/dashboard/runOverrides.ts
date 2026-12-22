import {
  asLinkedDocument,
  type WorkflowGraph,
} from '../../../protocol/linkedWorkflows'
import type { SavedWorkflow } from '../types/executionService'

const sections = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value))
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b)

function applyOverride(
  before: unknown,
  draft: unknown,
  refreshed: unknown,
  path: string[]
): unknown {
  if (equal(before, draft)) return refreshed
  if (sections(draft) && (sections(before) || before === undefined)) {
    const original = before ?? {}
    const next = { ...(sections(refreshed) ? refreshed : {}) }
    for (const key of new Set([
      ...Object.keys(original),
      ...Object.keys(draft),
    ])) {
      if (equal(original[key], draft[key])) continue
      const value = applyOverride(original[key], draft[key], next[key], [
        ...path,
        key,
      ])
      if (value === undefined) delete next[key]
      else
        Object.defineProperty(next, key, {
          value,
          configurable: true,
          enumerable: true,
          writable: true,
        })
    }
    return next
  }
  if (!equal(refreshed, before) && !equal(refreshed, draft))
    throw new Error(
      `The run input changed while refreshing links: ${path.join(' / ')}.`
    )
  return draft
}

/** Preserve temporary dashboard values while the graph is refreshed from linked files. */
export function carryRunOverrides(
  before: SavedWorkflow,
  draft: SavedWorkflow,
  refreshed: SavedWorkflow
) {
  const result = asLinkedDocument(structuredClone(refreshed))
  function visit(
    base: WorkflowGraph,
    updated: WorkflowGraph,
    current: WorkflowGraph,
    path: string[]
  ) {
    for (const [key, request] of Object.entries(updated.nodes)) {
      const id = request.id ?? key
      const original = Object.entries(base.nodes).find(
        ([key, node]) => (node.id ?? key) === id
      )?.[1]
      const node = Object.entries(current.nodes).find(
        ([key, node]) => (node.id ?? key) === id
      )?.[1]
      const location = [...path, id]
      if (!original || original.type !== request.type) continue
      for (const field of ['configuration', 'value'] as const) {
        if (equal(original[field], request[field])) continue
        if (!node || node.type !== request.type)
          throw new Error(
            `Cannot find run input node ${location.join(' / ')} after refreshing links.`
          )
        const value = applyOverride(
          original[field],
          request[field],
          node[field],
          [...location, field]
        )
        if (value === undefined) delete node[field]
        else node[field] = value
      }
      if (original.workflow && request.workflow && node?.workflow) {
        visit(original.workflow, request.workflow, node.workflow, location)
      } else if (
        original.workflow &&
        request.workflow &&
        !equal(original.workflow, request.workflow)
      ) {
        throw new Error(
          `Cannot find run input group ${location.join(' / ')} after refreshing links.`
        )
      }
    }
  }
  visit(
    asLinkedDocument(before).workflow,
    asLinkedDocument(draft).workflow,
    result.workflow,
    []
  )
  return result
}
