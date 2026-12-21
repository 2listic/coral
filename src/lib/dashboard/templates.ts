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
import type { LocalWorkflowSource } from '../types/executionService'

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
  source?: LocalWorkflowSource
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
    return [
      {
        path,
        label,
        wrapper: template?.wrapper,
        document,
        source: node.value.linked_workflow?.source,
      },
      ...children,
    ]
  })
}

const pathKey = (path: string[]) => JSON.stringify(path)

function remapView(
  view: DashboardView,
  mapView: (id: string) => string,
  mapPath: (path: string[]) => string[],
  fallbackFields?: DashboardInputSource[]
): DashboardView {
  const remap = <T extends { node_path: string[] }>(value: T): T => ({
    ...value,
    node_path: mapPath(value.node_path),
  })
  function remapItem(item: DashboardItem): DashboardItem {
    if (item.kind === 'dashboard_link')
      return { ...item, view_id: mapView(item.view_id) }
    if (item.kind === 'inputs')
      return { ...item, fields: item.fields?.map(remap) ?? fallbackFields }
    if ('destination' in item)
      return { ...item, destination: remap(item.destination) }
    if ('source' in item) {
      const copy = { ...item }
      copy.source = remap(item.source)
      return copy
    }
    return item
  }
  return {
    ...view,
    panels: view.panels.map((panel) => ({
      ...panel,
      items: panel.items.map(remapItem),
    })),
  }
}

function rootView(
  view: DashboardView,
  template: SubnetworkDashboardTemplate,
  ids: ReadonlyMap<string, string>,
  scopedFields?: DashboardInputSource[]
) {
  return remapView(
    view,
    (id) => ids.get(id) ?? id,
    (path) => [
      ...template.path,
      ...(path[0] === template.wrapper ? path.slice(1) : path),
    ],
    scopedFields
  )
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
  const views = Object.fromEntries(
    Object.entries(structuredClone(source.views)).map(([id, view]) => [
      ids.get(id)!,
      {
        ...rootView(view, template, ids, scopedFields),
        name:
          !template.source && id === source.default_view
            ? template.label
            : view.name,
        ...(template.source && {
          linked_source: { node_path: template.path, view_id: id },
        }),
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

export function mountLinkedDashboardViews(
  document: DashboardDocument,
  templates: SubnetworkDashboardTemplate[],
  scopeFields: (path: string[]) => DashboardInputSource[]
) {
  const views = { ...document.views }
  for (const template of templates) {
    const ids = new Map(
      Object.entries(views).flatMap(([id, view]) =>
        view.linked_source &&
        pathKey(view.linked_source.node_path) === pathKey(template.path)
          ? [[view.linked_source.view_id, id] as const]
          : []
      )
    )
    if (!ids.size) continue
    for (const childId of Object.keys(template.document.views)) {
      if (ids.has(childId)) continue
      let id = `linked:${JSON.stringify([template.path, childId])}`
      while (Object.hasOwn(views, id)) id += ':'
      ids.set(childId, id)
    }
    for (const [childId, id] of ids) {
      const original = Object.hasOwn(template.document.views, childId)
        ? template.document.views[childId]
        : undefined
      if (original)
        views[id] = {
          ...rootView(original, template, ids, scopeFields(template.path)),
          linked_source: { node_path: template.path, view_id: childId },
        }
    }
  }
  return { ...document, views }
}

export function linkedDashboardEdits(
  base: DashboardDocument,
  edited: DashboardDocument,
  templates: SubnetworkDashboardTemplate[]
) {
  const files = []
  for (const template of templates) {
    if (!template.source) continue
    const sourcePath = pathKey(template.path)
    const pages = Object.entries(edited.views).filter(
      ([, view]) =>
        view.linked_source &&
        pathKey(view.linked_source.node_path) === sourcePath
    )
    const ids = new Map(
      pages.map(([id, view]) => [id, view.linked_source!.view_id])
    )
    const document = structuredClone(template.document)
    let changed = false
    for (const [id, view] of pages) {
      const childId = ids.get(id)!
      const original = document.views[childId]
      if (JSON.stringify(base.views[id]) === JSON.stringify(view)) continue
      if (!original && base.views[id])
        throw new Error(
          `The linked dashboard ${view.name} was removed from its workflow.`
        )
      const plain = { ...view }
      delete plain.linked_source
      const relative = remapView(
        plain,
        (target) => {
          const pageId = ids.get(target)
          if (!pageId)
            throw new Error(
              'A dashboard in a linked file can only link to pages in that file.'
            )
          return pageId
        },
        (path) => {
          if (!template.path.every((part, index) => path[index] === part))
            throw new Error(
              'A dashboard in a linked file can only use nodes in that workflow.'
            )
          return [
            ...(template.wrapper ? [template.wrapper] : []),
            ...path.slice(template.path.length),
          ]
        }
      )
      for (const panel of relative.panels) {
        const before = original?.panels.find(({ id }) => id === panel.id)
        for (const item of panel.items) {
          const previous = before?.items.find(({ id }) => id === item.id)
          if (
            item.kind === 'inputs' &&
            previous?.kind === 'inputs' &&
            previous.fields === undefined
          )
            delete item.fields
        }
      }
      if (JSON.stringify(original) === JSON.stringify(relative)) continue
      document.views[childId] = relative
      changed = true
    }
    if (changed)
      files.push({ source: template.source, base: template.document, document })
  }
  return files
}

export function dashboardReferences(
  document: DashboardDocument,
  base?: DashboardDocument
): DashboardDocument {
  return {
    ...document,
    views: Object.fromEntries(
      Object.entries(document.views).map(([id, view]) => [
        id,
        view.linked_source
          ? { ...view, name: base?.views[id]?.name ?? view.name, panels: [] }
          : view,
      ])
    ),
  }
}
