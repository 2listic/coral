import { isSubGraphNodeDefinition, type LeanNodes } from '../types/nodeTypes'
import {
  parseDashboards,
  type DashboardDocument,
  type DashboardInputSource,
  type DashboardItem,
  type DashboardView,
} from './model'
import { dashboardLayoutError } from './layout'
import type { LocalWorkflowSource } from '../types/executionService'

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
    if (item.kind === 'inputs') {
      const fields = item.fields?.map(remap) ?? fallbackFields
      return fields ? { ...item, fields } : item
    }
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

/** Rewrite saved widget and linked-view paths after nodes move between scopes. */
export function remapDashboardPaths(
  document: DashboardDocument,
  mapPath: (path: string[]) => string[]
): DashboardDocument {
  return {
    ...document,
    views: Object.fromEntries(
      Object.entries(document.views).map(([id, view]) => [
        id,
        {
          ...remapView(view, (id) => id, mapPath),
          ...(view.linked_source && {
            linked_source: {
              ...view.linked_source,
              node_path: mapPath(view.linked_source.node_path),
            },
          }),
        },
      ])
    ),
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

type EmbedCopy = {
  directory?: string
  templates: SubnetworkDashboardTemplate[]
}

/** Keep prepared media relative to its file when the copy moves to the parent. */
function rebaseMedia(view: DashboardView, child?: string, parent?: string) {
  if (!child || !parent || child === parent) return
  const root = parent.replaceAll('\\', '/').replace(/\/$/, '') + '/'
  const folder = child.replaceAll('\\', '/') + '/'
  for (const panel of view.panels) {
    for (const item of panel.items) {
      if (item.kind !== 'local_video' && item.kind !== 'local_csv_plot')
        continue
      if (!folder.startsWith(root))
        throw new Error(
          'To embed prepared media, keep the linked workflow inside the parent workflow directory.'
        )
      item.path = folder.slice(root.length) + item.path
    }
  }
}

/** Resolve referenced pages before detaching a copy from its source files. */
function copyViews(
  template: SubnetworkDashboardTemplate,
  copy: EmbedCopy,
  scopedFields: DashboardInputSource[]
): DashboardDocument['views'] {
  const relativePath = (path: string[]) => [
    ...(template.wrapper ? [template.wrapper] : []),
    ...path.slice(template.path.length),
  ]
  const referenced = new Set(
    Object.values(template.document.views).flatMap(({ linked_source }) =>
      linked_source ? [pathKey(linked_source.node_path)] : []
    )
  )
  const nested = copy.templates.flatMap((child) => {
    if (
      child.path.length <= template.path.length ||
      !template.path.every((part, i) => part === child.path[i])
    )
      return []
    const path = relativePath(child.path)
    if (!referenced.has(pathKey(path))) return []
    return [
      {
        ...child,
        path,
        document: {
          ...child.document,
          views: copyViews(child, copy, scopedFields),
        },
      },
    ]
  })
  const mounted = mountLinkedDashboardViews(template.document, nested, (path) =>
    scopedFields.flatMap((field) => {
      const node_path = relativePath(field.node_path)
      return path.every((part, i) => part === node_path[i])
        ? [{ ...field, node_path }]
        : []
    })
  )
  const views = structuredClone(mounted.views)
  for (const view of Object.values(views)) {
    const link = view.linked_source
    if (!link) {
      rebaseMedia(view, template.source?.directory, copy.directory)
      continue
    }
    const owner = nested.find(
      (child) => pathKey(child.path) === pathKey(link.node_path)
    )
    if (!owner || !Object.hasOwn(owner.document.views, link.view_id))
      throw new Error(`The linked dashboard ${view.name} is unavailable.`)
    delete view.linked_source
  }
  return views
}

/** Linked templates stay live by default. An explicit copy belongs to the parent. */
export function importSubnetworkDashboard(
  root: DashboardDocument,
  template: SubnetworkDashboardTemplate,
  scopedFields: DashboardInputSource[],
  copy?: EmbedCopy
) {
  const source = template.document
  const linked = Boolean(template.source && !copy)
  const pages = copy
    ? copyViews(template, copy, scopedFields)
    : structuredClone(source.views)
  const ids = new Map(Object.keys(pages).map((id) => [id, crypto.randomUUID()]))
  const views = Object.fromEntries(
    Object.entries(pages).map(([id, view]) => [
      ids.get(id)!,
      {
        ...rootView(view, template, ids, scopedFields),
        name:
          !linked && id === source.default_view ? template.label : view.name,
        ...(linked && {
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

export {
  dashboardTemplates,
  templateDashboard,
  type DashboardTemplate,
} from './layout'
