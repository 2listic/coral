import type { ParameterLeaf } from '../types/parameterTypes'
import type { WorkflowDocument } from '../types/executionService'
import { parameterHandle } from '../graph/handleIds'
import { parameterAtPath, parameterPathLabel } from './parameterPorts'
import {
  isBooleanParameter,
  isSelectionParameter,
  parameterSelectionOptions,
  parameterTreeAtPath,
} from './parameterFileFormat'

/**
 * Collect editable configuration inputs from a private root workflow snapshot.
 * @param network - The prepared workflow in the editor representation.
 * @returns Fields grouped by node, each referencing its draft configuration leaf.
 */
export function dashboardFields(network: WorkflowDocument) {
  const edges = Object.values(network.workflow.edges)
  return Object.entries(network.workflow.nodes).flatMap(([key, node]) => {
    if (!('configuration_exposures' in node) || !node.configuration) return []
    const tree = node.configuration
    const fields = (node.configuration_exposures?.exposures ?? []).flatMap(
      (exposure) => {
        if (!exposure.input) return []
        const handle = parameterHandle('input', exposure.path)
        if (
          edges.some(
            (edge) =>
              String(edge.target) === key && edge.target_handle === handle
          )
        )
          return []
        const leaf = parameterAtPath(tree, exposure.path)
        if (!leaf) return []
        const kind = fieldKind(leaf, exposure.type)
        const choices =
          kind === 'selection'
            ? (exposure.choices ??
              parameterSelectionOptions(
                parameterTreeAtPath(tree, exposure.path.slice(0, -1)) ?? {},
                leaf
              ))
            : []
        return [
          {
            key: handle,
            label: parameterPathLabel(exposure.path),
            leaf,
            kind,
            choices,
          },
        ]
      }
    )
    return fields.length
      ? [{ key, name: node.name || node.stable_id || node.type, fields }]
      : []
  })
}

// ── Private helpers ──

function fieldKind(leaf: ParameterLeaf, exposedType: string) {
  if (exposedType === 'selection' || isSelectionParameter(leaf))
    return 'selection'
  if (exposedType === 'bool' || isBooleanParameter(leaf)) return 'boolean'
  if (leaf.editor) return leaf.editor.kind
  if (leaf.pattern_description?.startsWith('[Integer')) return 'integer'
  if (leaf.pattern_description?.startsWith('[Double')) return 'number'
  return 'text'
}
