import Ajv2020 from 'ajv/dist/2020.js'
import schema from '../../../schemas/dashboard-v1.schema.json'
import { instancePortId } from '../../../protocol/dynamicPorts.mjs'
import {
  isSubGraphNodeDefinition,
  ORCHESTRATOR_FILE_NODES,
  type GroupBindings,
  type LeanNodes,
  type NetworkEdges,
  type StandardNodeDefinition,
} from '../types/nodeTypes'
import { parameterAtPath } from '../parameters/parameterPorts'

import { dashboardInputControlsError, validGridPosition } from './layout'
export { canLinkDashboard, dashboardKey, validGridPosition } from './layout'

export type ArtifactSource = { node_path: string[]; name: string }
export type DashboardValueSource = { node_path: string[]; port: string }
export type GridPosition = { x: number; y: number; w: number; h: number }
export type DashboardTextStyle = {
  font_size?: number
  color?: string
  alignment?: 'left' | 'center' | 'right'
  bold?: boolean
}
export type DashboardInputDestination = {
  node_path: string[]
  configuration_path: string[]
}
export type DashboardInputSource = DashboardInputDestination & {
  label?: string
}
type InputControl =
  | {
      kind: 'slider'
      destination: DashboardInputDestination
      start: number
      end: number
    }
  | { kind: 'toggle'; destination: DashboardInputDestination }
type SimpleKind = 'run_status' | 'run_controls' | 'stages' | 'ai_assistant'
export type DashboardItem = { id: string; label?: string } & (
  | { kind: SimpleKind }
  | { kind: 'inputs'; fields?: DashboardInputSource[] }
  | InputControl
  | { kind: 'text'; text: string; style?: DashboardTextStyle }
  | { kind: 'dashboard_link'; view_id: string }
  | { kind: 'value'; source: DashboardValueSource }
  | { kind: 'file_input'; source: { node_path: string[] } }
  | { kind: 'image' | 'video' | 'open_artifact'; source: ArtifactSource }
  | { kind: 'local_video'; path: string }
  | {
      kind: 'local_csv_plot'
      path: string
      x_column: string
      y_columns: string[]
    }
  | {
      kind: 'csv_plot'
      source: ArtifactSource
      x_column: string
      y_columns: string[]
    }
)
export type DashboardInputControl = Extract<DashboardItem, InputControl>
export type DashboardPanel = {
  id: string
  label?: string
  grid?: GridPosition
  items: DashboardItem[]
}
export type DashboardView = {
  name: string
  panels: DashboardPanel[]
  linked_source?: { node_path: string[]; view_id: string }
}
export type DashboardDocument = {
  version: 1
  default_view: string
  views: Record<string, DashboardView>
}

type WidgetKindRule = { const?: string; enum?: string[] }
const widgetDefinitions = schema.$defs as Record<string, {
  properties?: { kind?: WidgetKindRule }
}>
export const dashboardWidgetKinds = schema.$defs.item.oneOf.flatMap(({ $ref }) => {
  const rule = widgetDefinitions[$ref.slice('#/$defs/'.length)]?.properties?.kind
  return rule?.enum ?? (rule?.const ? [rule.const] : [])
})

const validates = new Ajv2020().compile<DashboardDocument>(schema)
const unique = (entries: { id: string }[]) =>
  new Set(entries.map(({ id }) => id)).size === entries.length

export function parseDashboards(value: unknown): DashboardDocument | undefined {
  if (
    validates(value) &&
    Object.hasOwn(value.views, value.default_view) &&
    !dashboardInputControlsError(value) &&
    Object.values(value.views).every(
      ({ panels }) =>
        unique(panels) && panels.every(({ items }) => unique(items))
    )
  )
    return structuredClone(value)
}

/** Read a versioned dashboard or restore the original player and any saved prototype positions. */
export function readDashboards(value: unknown): DashboardDocument {
  const parsed = parseDashboards(value)
  if (parsed) return parsed
  const panels: DashboardPanel[] = [
    {
      id: 'inputs',
      label: 'Run inputs',
      grid: { x: 0, y: 0, w: 7, h: 8 },
      items: [
        { id: 'inputs', kind: 'inputs' },
        { id: 'controls', kind: 'run_controls' },
      ],
    },
    {
      id: 'status',
      label: 'Last dashboard run',
      grid: { x: 7, y: 0, w: 5, h: 4 },
      items: [{ id: 'status', kind: 'run_status' }],
    },
    {
      id: 'stages',
      label: 'Run stages',
      grid: { x: 7, y: 4, w: 5, h: 4 },
      items: [{ id: 'stages', kind: 'stages' }],
    },
  ]
  if (Array.isArray(value)) {
    for (const panel of panels) {
      const match = value.find((entry) => entry?.id === panel.id)
      if (!match) continue
      const { x, y, w, h } = match
      if (validGridPosition({ x, y, w, h })) panel.grid = { x, y, w, h }
    }
  }
  return {
    version: 1,
    default_view: 'dashboard',
    views: { dashboard: { name: 'Dashboard', panels } },
  }
}

type ArtifactGraph = { nodes: LeanNodes; edges: NetworkEdges }
type ArtifactOption = {
  source: ArtifactSource
  label: string
  nodeName: string
}
type OutputEndpoint = GroupBindings['outputs'][number]

type OutputDefinition = Pick<StandardNodeDefinition, 'arguments' | 'outputs'>
type FindOutputDefinition = (type: string) => OutputDefinition | undefined

/** Find fixed stage outputs and files exposed by the graph. */
export function declaredArtifacts(
  graph: ArtifactGraph,
  findDefinition?: FindOutputDefinition
): ArtifactOption[] {
  const options = new Map(
    [
      ...collectArtifacts(graph, [], []),
      ...collectFixedOutputs(graph, findDefinition),
    ].map((entry) => [JSON.stringify(entry.source), entry])
  )
  return Array.from(options.values())
}

function collectFixedOutputs(
  graph: ArtifactGraph,
  findDefinition: FindOutputDefinition | undefined,
  parents: string[] = [],
  labels: string[] = []
): ArtifactOption[] {
  return Object.entries(graph.nodes).flatMap(([key, node]) => {
    const node_path = [...parents, node.stable_id ?? key]
    const nodeName = node.name || node.type
    const pathLabels = [...labels, nodeName]
    if (isSubGraphNodeDefinition(node) && node.group_bindings)
      return collectFixedOutputs(
        node.value.workflow,
        findDefinition,
        node_path,
        pathLabels
      )
    const definition =
      'arguments' in node && 'outputs' in node
        ? node
        : findDefinition?.(node.type)
    return (definition?.outputs ?? []).flatMap((port) => {
      const name = definition?.arguments?.[port]?.file_path
      return name
        ? [
            {
              source: { node_path, name },
              label: [...pathLabels, name].join(' / '),
              nodeName,
            },
          ]
        : []
    })
  })
}

function collectArtifacts(
  graph: ArtifactGraph,
  parents: string[],
  labels: string[],
  endpoint?: OutputEndpoint
): ArtifactOption[] {
  return Object.entries(graph.nodes).flatMap(([key, node]) => {
    const id = node.stable_id ?? key
    if (endpoint && endpoint.node !== id) return []
    const node_path = [...parents, id]
    const nodeName = node.name || node.type
    const pathLabels = [...labels, nodeName]
    const entries = (node.file_outputs ?? []).flatMap((port, index) => {
      if (endpoint && endpoint.port !== instancePortId(port, 'outputs', index))
        return []
      const name = typeof port === 'string' ? port : port.path
      return name
        ? [
            {
              source: { node_path, name },
              label: [...pathLabels, name].join(' / '),
              nodeName,
            },
          ]
        : []
    })
    if (isSubGraphNodeDefinition(node)) {
      const outputs = node.group_bindings?.outputs ?? []
      return entries.concat(
        outputs.flatMap((binding, index) =>
          !endpoint || node.group_ports?.outputs[index] === endpoint.port
            ? collectArtifacts(
                node.value.workflow,
                node_path,
                pathLabels,
                binding
              )
            : []
        )
      )
    }
    if (
      ORCHESTRATOR_FILE_NODES.has(node.type) ||
      /^mock::(?:Generic|Local|Remote)File$/.test(node.type)
    ) {
      const configuration = node.configuration
      const name =
        configuration && parameterAtPath(configuration, ['path'])?.value
      const input = Object.values(graph.edges).find(
        (edge) =>
          String(edge.target) === key &&
          (edge.target_input === undefined || edge.target_input === 0)
      )
      const producer = input && graph.nodes[input.source]
      const output =
        configuration &&
        parameterAtPath(configuration, ['output_file'])?.value === 'true'
      if (name && (producer || output)) {
        const path =
          producer && input
            ? [...parents, producer.stable_id ?? String(input.source)]
            : node_path
        entries.push({
          source: { node_path: path, name },
          label: [...labels, node.name || name, name].join(' / '),
          nodeName: node.name || name,
        })
      }
    }
    return entries
  })
}
