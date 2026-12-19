import { isSubGraphNodeDefinition, type LeanNodes } from '../types/nodeTypes'
import {
  parseDashboards,
  type DashboardDocument,
  type DashboardInputSource,
  type DashboardItem,
  type DashboardPanel,
  type DashboardView,
} from './model'
import { dashboardLayoutError } from './layout'

export const dashboardTemplates = {
  blank: 'Empty dashboard',
  execution_left: 'Execution on the left',
  execution_top: 'Execution on top',
} as const

export type DashboardTemplate = keyof typeof dashboardTemplates

export type SubnetworkDashboardTemplate = {
  path: string[]
  label: string
  wrapper?: string
  document: DashboardDocument
}

export function subnetworkDashboardTemplates(
  nodes: LeanNodes,
  parentPath: string[] = [],
  parentLabels: string[] = []
): SubnetworkDashboardTemplate[] {
  return Object.entries(nodes).flatMap(([key, node]) => {
    if (!isSubGraphNodeDefinition(node)) return []
    const path = [...parentPath, node.stable_id ?? key]
    const labels = [...parentLabels, node.name || node.type]
    const template =
      node.value.linked_workflow?.dashboard_template ??
      node.value.dashboard_template
    const document = parseDashboards(template?.document)
    const children = subnetworkDashboardTemplates(
      node.value.workflow.nodes,
      path,
      labels
    )
    if (!document || dashboardLayoutError(document)) return children
    const label = [...labels, document.views[document.default_view].name].join(
      ' / '
    )
    return [{ path, label, wrapper: template?.wrapper, document }, ...children]
  })
}

/** Copy the selected subnetwork pages into the root document with root-relative references. */
export function importSubnetworkDashboard(
  root: DashboardDocument,
  template: SubnetworkDashboardTemplate,
  scopedFields: DashboardInputSource[]
) {
  const source = template.document
  const ids = new Map(
    Object.keys(source.views).map((id) => [id, crypto.randomUUID()])
  )
  const remap = <T extends { node_path: string[] }>(value: T): T => ({
    ...value,
    node_path: [
      ...template.path,
      ...(value.node_path[0] === template.wrapper
        ? value.node_path.slice(1)
        : value.node_path),
    ],
  })
  const itemForRoot = (item: DashboardItem): DashboardItem => {
    if (item.kind === 'dashboard_link')
      return { ...item, view_id: ids.get(item.view_id)! }
    if (item.kind === 'inputs')
      return { ...item, fields: item.fields?.map(remap) ?? scopedFields }
    if ('destination' in item)
      return { ...item, destination: remap(item.destination) }
    if (item.kind === 'file_input')
      return { ...item, source: remap(item.source) }
    if (item.kind === 'value')
      return { ...item, source: remap(item.source) }
    if ('source' in item) return { ...item, source: remap(item.source) }
    return item
  }
  const views = Object.fromEntries(
    Object.entries(structuredClone(source.views)).map(([id, view]) => [
      ids.get(id)!,
      {
        ...view,
        name: id === source.default_view ? template.label : view.name,
        panels: view.panels.map((panel) => ({
          ...panel,
          items: panel.items.map(itemForRoot),
        })),
      },
    ])
  )
  const merged = { ...root, views: { ...root.views, ...views } }
  const error = dashboardLayoutError(merged)
  if (error) throw new Error(error)
  return { views, entry: ids.get(source.default_view)! }
}

export function templateDashboard(template: DashboardTemplate): DashboardView {
  const name = dashboardTemplates[template]
  if (template === 'blank') return { name, panels: [] }

  const left = template === 'execution_left'
  const controls: DashboardPanel = {
    id: 'execution',
    label: 'Execution',
    grid: left ? { x: 0, y: 0, w: 4, h: 8 } : { x: 0, y: 0, w: 12, h: 4 },
    items: [
      { id: 'controls', kind: 'run_controls' },
      { id: 'status', kind: 'run_status' },
    ],
  }
  const stages: DashboardPanel = {
    id: 'stages',
    label: 'Run stages',
    grid: left ? { x: 4, y: 0, w: 8, h: 4 } : { x: 6, y: 4, w: 6, h: 6 },
    items: [{ id: 'stages', kind: 'stages' }],
  }
  const inputs: DashboardPanel = {
    id: 'inputs',
    label: 'Run inputs',
    grid: left ? { x: 8, y: 4, w: 4, h: 6 } : { x: 0, y: 4, w: 6, h: 6 },
    items: [{ id: 'inputs', kind: 'inputs' }],
  }

  return {
    name,
    panels: left ? [controls, stages, inputs] : [controls, inputs, stages],
  }
}
