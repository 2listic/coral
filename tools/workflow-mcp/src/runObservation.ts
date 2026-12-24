import type { ExecutionResults } from '../../../src/lib/types/executionService.js'
import type { JsonObject } from './backend.ts'

/** Project the backend's page without modifying its cursor or any node payload. */
export function filterRunNodes(
  operation: 'status' | 'logs' | 'outputs',
  result: JsonObject,
  path: string[]
): JsonObject {
  const matches = (nodePath: string[]) =>
    path.every((id, index) => id === nodePath[index])

  if (operation === 'status') {
    const { nodes } = result as ExecutionResults['status']
    return {
      ...result,
      nodes: Object.fromEntries(
        Object.entries(nodes).filter(([id, node]) =>
          matches(node.node_path ?? [id])
        )
      ),
    }
  }

  const paths = result.node_paths as Record<string, string[]> | undefined
  const records = result[operation] as Record<string, unknown>
  const filtered = Object.entries(records).filter(([id]) =>
    matches(paths?.[id] ?? [id])
  )
  return {
    ...result,
    [operation]: Object.fromEntries(filtered),
    ...(paths && {
      node_paths: Object.fromEntries(
        filtered
          .filter(([id]) => Object.hasOwn(paths, id))
          .map(([id]) => [id, paths[id]])
      ),
    }),
  }
}
