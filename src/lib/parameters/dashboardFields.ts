import type { ParameterLeaf } from '../types/parameterTypes'
import type { WorkflowDocument } from '../types/executionService'
import {
  isSubGraphNodeDefinition,
  type GroupBindings,
  type LeanStandardNode,
} from '../types/nodeTypes'
import { parameterHandle, protocolEdgeHandles } from '../graph/handleIds'
import { parameterAtPath, parameterPathLabel } from './parameterPorts'
import {
  isBooleanParameter,
  isSelectionParameter,
  parameterSelectionOptions,
  parameterTreeAtPath,
} from './parameterFileFormat'

type Graph = WorkflowDocument['workflow']
type InputGroup = {
  key: string
  name: string
  fields: ReturnType<typeof editableFields>
}

/** Collect unwired configuration inputs visible at the workflow boundary. */
export function dashboardFields(network: WorkflowDocument): InputGroup[] {
  return collectFields(network.workflow, [])
}

function collectFields(
  graph: Graph,
  parents: { key: string; name: string }[],
  exposed?: GroupBindings['inputs']
): InputGroup[] {
  const incoming = new Map<string, Set<string>>()
  for (const edge of Object.values(graph.edges)) {
    const key = String(edge.target)
    const handles = incoming.get(key) ?? new Set<string>()
    handles.add(protocolEdgeHandles(edge).targetHandle)
    incoming.set(key, handles)
  }

  return Object.entries(graph.nodes).flatMap(([key, node]) => {
    const id = node.stable_id ?? key
    const permitted = exposed?.filter((binding) => binding.node === id)
    if (permitted?.length === 0) return []

    const connected = incoming.get(key)
    const visible = (port: string | undefined) =>
      !permitted || permitted.some((binding) => binding.port === port)
    const path = [
      ...parents,
      { key, name: node.name || node.stable_id || node.type },
    ]

    if (isSubGraphNodeDefinition(node)) {
      const open = node.group_bindings?.inputs.filter(
        (_binding, index) =>
          !connected?.has(`input-${index}`) &&
          visible(node.group_ports?.inputs[index])
      )
      return open?.length ? collectFields(node.value.workflow, path, open) : []
    }

    const fields = editableFields(
      node,
      (handle) => visible(handle) && !connected?.has(handle)
    )
    return fields.length
      ? [
          {
            key: JSON.stringify(path.map((part) => part.key)),
            name: path.map((part) => part.name).join(' / '),
            fields,
          },
        ]
      : []
  })
}

function editableFields(
  node: LeanStandardNode,
  isAvailable: (handle: string) => boolean
) {
  const tree = node.configuration
  if (!tree) return []
  return (node.configuration_exposures?.exposures ?? []).flatMap((exposure) => {
    if (!exposure.input) return []
    const handle = parameterHandle('input', exposure.path)
    if (!isAvailable(handle)) return []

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
  })
}

function fieldKind(leaf: ParameterLeaf, exposedType: string) {
  if (exposedType === 'selection' || isSelectionParameter(leaf))
    return 'selection'
  if (exposedType === 'bool' || isBooleanParameter(leaf)) return 'boolean'
  if (leaf.editor) return leaf.editor.kind
  if (leaf.pattern_description?.startsWith('[Integer')) return 'integer'
  if (leaf.pattern_description?.startsWith('[Double')) return 'number'
  return 'text'
}
