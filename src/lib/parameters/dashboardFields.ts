import type { DashboardInputSource } from '../dashboard/model'
import type { ParameterLeaf } from '../types/parameterTypes'
import type { WorkflowDocument } from '../types/executionService'
import {
  ConnectionType,
  isSubGraphNodeDefinition,
  type GroupBindings,
  type LeanStandardNode,
  type StandardNodeDefinition,
} from '../types/nodeTypes'
import { parameterHandle, portName } from '../graph/handleIds'
import { parameterAtPath, parameterPathLabel } from './parameterPorts'
import { embeddedRegistry } from '../registry/registryValidator'
import { elementaryValueConfiguration } from './primitiveConfiguration'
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
export type DashboardInputSection = {
  path: { key: string; name: string }[]
  groups: InputGroup[]
}
export type FindInputDefinition = (
  type: string
) => StandardNodeDefinition | undefined

// Transparent groups share their parent's registry. A delegated stage owns
// its child types, even when a type with the same name exists at the root.
function childLookup(
  definition: StandardNodeDefinition | undefined,
  parent?: FindInputDefinition
): FindInputDefinition | undefined {
  const registry = definition && embeddedRegistry(definition)
  if (!registry) return parent
  return (type) =>
    Object.hasOwn(registry, type)
      ? (registry[type] as StandardNodeDefinition)
      : undefined
}

/**
 * Collect unwired configuration inputs for the dashboard's private graph copy.
 * @param network - Workflow whose nodes offer the fields.
 * @param selected - Fields already placed on the dashboard; when given, only those are returned.
 * @param findDefinition - Registry lookup; with it, every unconnected input argument with a `configuration_path` (such as a primitive's `value`) is offered too.
 * @returns One group per node with at least one field, named by its path through the groups.
 */
export function dashboardFields(
  network: WorkflowDocument,
  selected?: DashboardInputSource[],
  findDefinition?: FindInputDefinition,
  options?: { includeOccupied: boolean }
): InputGroup[] {
  return collectFields(
    network.workflow,
    [],
    findDefinition,
    selected,
    options?.includeOccupied ? { includeOccupied: true } : undefined
  )
}

/** Find exposed inputs on individual nested nodes, even when their parent has no public port for them. */
export function subnetworkInputFields(
  network: WorkflowDocument,
  findDefinition?: FindInputDefinition
) {
  return collectFields(
    network.workflow,
    [],
    findDefinition,
    undefined,
    undefined,
    true
  ).filter(({ fields }) => fields[0].source.node_path.length > 1)
}

/** List a free input at the outermost level where it is visible. */
export function dashboardInputSections(
  network: WorkflowDocument,
  findDefinition?: FindInputDefinition
): DashboardInputSection[] {
  const sections: DashboardInputSection[] = []
  function visit(
    graph: Graph,
    path: DashboardInputSection['path'],
    lookup: FindInputDefinition | undefined,
    blocked?: GroupBindings['inputs']
  ) {
    const groups = collectFields(graph, path, lookup, undefined, {
      blocked,
    })
    if (groups.length) sections.push({ path, groups })
    for (const [key, node] of Object.entries(graph.nodes)) {
      if (!isSubGraphNodeDefinition(node)) continue
      visit(
        node.value.workflow,
        [...path, { key: node.stable_id ?? key, name: node.name || node.type }],
        childLookup(lookup?.(node.type), lookup),
        node.group_bindings?.inputs
      )
    }
  }
  visit(network.workflow, [], findDefinition)
  return sections
}

function collectFields(
  graph: Graph,
  parents: { key: string; name: string }[],
  findDefinition?: FindInputDefinition,
  selected?: DashboardInputSource[],
  boundary?: {
    exposed?: GroupBindings['inputs']
    blocked?: GroupBindings['inputs']
    includeOccupied?: boolean
  },
  includeNested = false
): InputGroup[] {
  const incoming = new Map<string, Set<string>>()
  for (const edge of Object.values(graph.edges)) {
    const key = String(edge.target)
    const handles = incoming.get(key) ?? new Set<string>()
    const node = graph.nodes[key]
    if (!node) continue
    const index = edge.target_input
    const id =
      edge.target_handle ??
      (index === undefined
        ? undefined
        : isSubGraphNodeDefinition(node)
          ? node.group_ports?.inputs[index]
          : undefined)
    if (id !== undefined) handles.add(id)
    else if (index !== undefined && !isSubGraphNodeDefinition(node)) {
      const definition = findDefinition?.(node.type)
      if (definition?.inputs?.[index] !== undefined)
        handles.add(portName(definition, 'inputs', index))
    }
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
    const connectedTo = (port: string | undefined) =>
      port !== undefined &&
      !boundary?.includeOccupied &&
      (connected?.has(port) ||
        blocked?.some((binding) => binding.port === port))
    const visible = (port: string | undefined) =>
      !permitted || permitted.some((binding) => binding.port === port)
    const path = [
      ...parents,
      { key: id, name: node.name || node.stable_id || node.type },
    ]

    if (isSubGraphNodeDefinition(node)) {
      const child = childLookup(findDefinition?.(node.type), findDefinition)
      const inputs = node.group_bindings?.inputs ?? []
      const portAt = (index: number) => node.group_ports?.inputs[index]
      if (requested || includeNested) {
        const descendants = requested?.filter(
          (field) => field.node_path.length > path.length
        )
        if (descendants?.length === 0) return []
        return collectFields(
          node.value.workflow,
          path,
          child,
          descendants,
          {
            includeOccupied: boundary?.includeOccupied,
            blocked: inputs.filter((_binding, index) =>
              connectedTo(portAt(index))
            ),
          },
          includeNested
        )
      }
      const open = inputs.filter(
        (_binding, index) =>
          visible(portAt(index)) && !connectedTo(portAt(index))
      )
      return open.length
        ? collectFields(node.value.workflow, path, child, undefined, {
            exposed: open,
          })
        : []
    }

    const nodePath = path.map((part) => part.key)
    const definition = findDefinition?.(node.type)
    const fields = editableFields(
      node,
      definition,
      nodePath,
      (port) => visible(port) && !connectedTo(port),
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
  definition: StandardNodeDefinition | undefined,
  nodePath: string[],
  isAvailable: (port: string) => boolean,
  selected?: DashboardInputSource[]
) {
  const literal =
    definition &&
    !isSubGraphNodeDefinition(node) &&
    !definition.selection_source &&
    !definition.parameter_resource
      ? elementaryValueConfiguration({ ...definition, ...node })
      : undefined
  const tree = node.configuration ?? literal?.configuration
  if (!tree) return []
  const candidates = new Map<string, InputCandidate>()
  if (literal)
    candidates.set(JSON.stringify(['value']), {
      port: 'value',
      path: ['value'],
      type: literal.type,
    })
  for (const exposure of node.configuration_exposures?.exposures ?? []) {
    if (!exposure.input) continue
    const handle = parameterHandle('input', exposure.path)
    candidates.set(JSON.stringify(exposure.path), {
      port: handle,
      path: exposure.path,
      type: exposure.type,
      choices: exposure.choices,
    })
  }
  definition?.inputs?.forEach((argumentIndex, index) => {
    const argument = definition.arguments?.[argumentIndex]
    if (
      !argument?.configuration_path ||
      argument.connection_type === ConnectionType.OUTPUT
    )
      return
    candidates.set(JSON.stringify(argument.configuration_path), {
      port: portName(definition, 'inputs', index),
      path: argument.configuration_path,
      type: argument.type,
    })
  })

  return [...candidates].flatMap(([pathKey, candidate]) => {
    if (!isAvailable(candidate.port)) return []
    const match = selected?.find(
      (field) => JSON.stringify(field.configuration_path) === pathKey
    )
    if (selected && !match) return []

    const parameter = parameterAtPath(tree, candidate.path)
    if (!parameter) return []
    // Some native constructors store only a scalar. Keep inspection read-only
    // and direct edits to the dashboard's private copy of that scalar.
    const leaf =
      literal && !node.configuration && !isSubGraphNodeDefinition(node)
        ? {
            ...parameter,
            get value() {
              return node.value ?? parameter.value
            },
            set value(text: string) {
              node.value = text
            },
          }
        : parameter
    const kind = fieldKind(leaf, candidate.type)
    const choices =
      kind === 'selection'
        ? (candidate.choices ??
          parameterSelectionOptions(
            parameterTreeAtPath(tree, candidate.path.slice(0, -1)) ?? {},
            leaf
          ))
        : []
    return [
      {
        key: candidate.port,
        source: { node_path: nodePath, configuration_path: candidate.path },
        label: match?.label ?? parameterPathLabel(candidate.path),
        leaf,
        minimum:
          leaf.editor?.minimum ??
          (candidate.type === 'unsigned int' ? 0 : undefined),
        type: candidate.type,
        kind,
        choices,
      },
    ]
  })
}

type InputCandidate = {
  port: string
  path: string[]
  type: string
  choices?: string[]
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
