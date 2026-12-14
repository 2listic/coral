import type { DashboardInputSource } from '../dashboard/model'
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
export type DashboardField = InputGroup['fields'][number]

/** Collect unwired configuration inputs for the dashboard's private graph copy. */
export function dashboardFields(
  network: WorkflowDocument,
  selected?: DashboardInputSource[]
): InputGroup[] {
  return collectFields(network.workflow, [], selected)
}

function collectFields(
  graph: Graph,
  parents: { key: string; name: string }[],
  selected?: DashboardInputSource[],
  boundary?: {
    exposed?: GroupBindings['inputs']
    blocked?: GroupBindings['inputs']
  }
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
    const permitted = boundary?.exposed?.filter(
      (binding) => binding.node === id
    )
    if (permitted?.length === 0) return []

    const requested = selected?.filter(
      (field) => field.node_path[parents.length] === id
    )
    if (requested?.length === 0) return []

    const connected = incoming.get(key)
    const blocked = boundary?.blocked?.filter((binding) => binding.node === id)
    const connectedTo = (port: string | undefined, handle?: string) =>
      (handle !== undefined && connected?.has(handle)) ||
      blocked?.some((binding) => binding.port === port)
    const visible = (port: string | undefined) =>
      !permitted || permitted.some((binding) => binding.port === port)
    const path = [
      ...parents,
      { key: id, name: node.name || node.stable_id || node.type },
    ]

    if (isSubGraphNodeDefinition(node)) {
      const inputs = node.group_bindings?.inputs ?? []
      const portAt = (index: number) => node.group_ports?.inputs[index]
      if (requested) {
        const descendants = requested.filter(
          (field) => field.node_path.length > path.length
        )
        if (!descendants.length) return []
        return collectFields(node.value.workflow, path, descendants, {
          blocked: inputs.filter((_binding, index) =>
            connectedTo(portAt(index), `input-${index}`)
          ),
        })
      }
      const open = inputs.filter(
        (_binding, index) =>
          visible(portAt(index)) &&
          !connectedTo(portAt(index), `input-${index}`)
      )
      return open.length
        ? collectFields(node.value.workflow, path, undefined, { exposed: open })
        : []
    }

    const nodePath = path.map((part) => part.key)
    const fields = editableFields(
      node,
      nodePath,
      (handle) => visible(handle) && !connectedTo(handle, handle),
      requested?.filter((field) => field.node_path.length === path.length)
    )
    return fields.length
      ? [
          {
            key: JSON.stringify(nodePath),
            name: path.map((part) => part.name).join(' / '),
            fields,
          },
        ]
      : []
  })
}

function editableFields(
  node: LeanStandardNode,
  nodePath: string[],
  isAvailable: (handle: string) => boolean,
  selected?: DashboardInputSource[]
) {
  const tree = node.configuration
  if (!tree) return []
  return (node.configuration_exposures?.exposures ?? []).flatMap((exposure) => {
    if (!exposure.input) return []
    const handle = parameterHandle('input', exposure.path)
    if (!isAvailable(handle)) return []
    const match = selected?.find(
      (field) => parameterHandle('input', field.configuration_path) === handle
    )
    if (selected && !match) return []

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
        source: { node_path: nodePath, configuration_path: exposure.path },
        label: match?.label ?? parameterPathLabel(exposure.path),
        leaf,
        minimum:
          leaf.editor?.minimum ??
          (exposure.type === 'unsigned int' ? 0 : undefined),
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
  if (
    exposedType === 'unsigned int' ||
    exposedType === 'int' ||
    leaf.pattern_description?.startsWith('[Integer')
  )
    return 'integer'
  if (
    ['double', 'float', 'number'].includes(exposedType) ||
    leaf.pattern_description?.startsWith('[Double')
  )
    return 'number'
  return 'text'
}

export function validSliderRange(
  field: DashboardField,
  start: number,
  end: number
) {
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start < end &&
    (field.kind === 'number' ||
      (field.kind === 'integer' &&
        Number.isInteger(start) &&
        Number.isInteger(end))) &&
    (field.minimum === undefined || start >= field.minimum) &&
    (field.leaf.editor?.maximum === undefined ||
      end <= field.leaf.editor.maximum)
  )
}
