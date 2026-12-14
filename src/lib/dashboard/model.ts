import Ajv2020 from 'ajv/dist/2020'
import schema from '../../../schemas/dashboard-v1.schema.json'
import { instancePortId } from '../../../protocol/dynamicPorts.mjs'
import {
  isSubGraphNodeDefinition,
  ORCHESTRATOR_FILE_NODES,
  type GroupBindings,
  type LeanNodes,
  type NetworkEdges,
} from '../types/nodeTypes'
import { parameterAtPath } from '../parameters/parameterPorts'

export const dashboardKey = 'dealiix.dashboard.v1'

export type ArtifactSource = { node_path: string[]; name: string }
export type GridPosition = { x: number; y: number; w: number; h: number }
export type DashboardTextStyle = {
  font_size?: number
  color?: string
  alignment?: 'left' | 'center' | 'right'
  bold?: boolean
}
type SimpleKind = 'inputs' | 'run_status' | 'run_controls' | 'stages'
export type DashboardItem = { id: string; label?: string } & (
  | { kind: SimpleKind }
  | { kind: 'text'; text: string; style?: DashboardTextStyle }
  | { kind: 'dashboard_link'; view_id: string }
  | { kind: 'image' | 'open_artifact'; source: ArtifactSource }
  | {
      kind: 'csv_plot'
      source: ArtifactSource
      x_column: string
      y_columns: string[]
    }
)
export type DashboardPanel = {
  id: string
  label?: string
  grid?: GridPosition
  items: DashboardItem[]
}
export type DashboardView = { name: string; panels: DashboardPanel[] }
export type DashboardDocument = {
  version: 1
  default_view: string
  views: Record<string, DashboardView>
}

const validates = new Ajv2020().compile<DashboardDocument>(schema)
const unique = (entries: { id: string }[]) =>
  new Set(entries.map(({ id }) => id)).size === entries.length

/** Read a versioned dashboard or restore the original player and any saved prototype positions. */
export function readDashboards(value: unknown): DashboardDocument {
  if (
    validates(value) &&
    Object.hasOwn(value.views, value.default_view) &&
    Object.values(value.views).every(
      ({ panels }) =>
        unique(panels) && panels.every(({ items }) => unique(items))
    )
  )
    return structuredClone(value)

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

/** A link can reuse a named view, provided it cannot lead back to its parent. */
export function canLinkDashboard(
  views: DashboardDocument['views'],
  from: string,
  to: string
) {
  if (!Object.hasOwn(views, to)) return false
  const pending = [to]
  const seen = new Set<string>()
  while (pending.length) {
    const id = pending.pop()!
    if (id === from) return false
    if (seen.has(id) || !Object.hasOwn(views, id)) continue
    seen.add(id)
    for (const { items } of views[id].panels) {
      for (const item of items) {
        if (item.kind === 'dashboard_link') pending.push(item.view_id)
      }
    }
  }
  return true
}

/** Return whether the current GridStack viewport can use this stored position. */
export function validGridPosition(
  position: Partial<GridPosition>
): position is GridPosition {
  const { x, y, w, h } = position
  return (
    x !== undefined &&
    y !== undefined &&
    w !== undefined &&
    h !== undefined &&
    [x, y, w, h].every(Number.isInteger) &&
    x >= 0 &&
    y >= 0 &&
    w > 0 &&
    h > 0 &&
    x + w <= 12 &&
    y + h <= 200
  )
}

type ArtifactGraph = { nodes: LeanNodes; edges: NetworkEdges }
type ArtifactOption = {
  source: ArtifactSource
  label: string
  nodeName: string
}
type OutputEndpoint = GroupBindings['outputs'][number]

/** Find declared artifacts at the root and follow exported subnetwork outputs. */
export function declaredArtifacts(graph: ArtifactGraph): ArtifactOption[] {
  const options = new Map(
    collectArtifacts(graph, [], []).map((entry) => [
      JSON.stringify(entry.source),
      entry,
    ])
  )
  return Array.from(options.values())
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
