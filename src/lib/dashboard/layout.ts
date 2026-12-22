import type {
  DashboardDocument,
  DashboardInputDestination,
  DashboardInputControl,
  DashboardItem,
  DashboardPanel,
  DashboardView,
  GridPosition,
} from './model'

export const dashboardKey = 'dealiix.dashboard.v1'
export const dashboardColumns = 12

/** Apply dashboard edits to the version currently on disk. */
export function mergeDashboardLayout(
  base: DashboardDocument,
  edited: DashboardDocument,
  current: DashboardDocument,
  overwrite = false
): DashboardDocument {
  const same = (left: unknown, right: unknown) =>
    JSON.stringify(left) === JSON.stringify(right)
  const merged = structuredClone(current)
  for (const id of new Set([
    ...Object.keys(base.views),
    ...Object.keys(edited.views),
  ])) {
    const before = Object.hasOwn(base.views, id) ? base.views[id] : undefined
    const after = Object.hasOwn(edited.views, id) ? edited.views[id] : undefined
    const saved = Object.hasOwn(current.views, id)
      ? current.views[id]
      : undefined
    if (same(before, after)) continue
    if (!overwrite && !same(saved, before) && !same(saved, after))
      throw new Error(
        `Dashboard “${before?.name ?? after?.name ?? id}” changed on disk. Your edits are still open.`
      )
    if (after)
      Object.defineProperty(merged.views, id, {
        value: after,
        writable: true,
        enumerable: true,
        configurable: true,
      })
    else delete merged.views[id]
  }
  if (base.default_view !== edited.default_view) {
    if (
      !overwrite &&
      current.default_view !== base.default_view &&
      current.default_view !== edited.default_view
    )
      throw new Error(
        'The default dashboard changed on disk. Your edits are still open.'
      )
    merged.default_view = edited.default_view
  }
  return merged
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
    x + w <= dashboardColumns &&
    y + h <= 200
  )
}

export function dashboardInputKey({
  node_path,
  configuration_path,
}: DashboardInputDestination) {
  return JSON.stringify([node_path, configuration_path])
}

export function isDashboardInputControl(
  item: DashboardItem
): item is DashboardInputControl {
  return item.kind === 'slider' || item.kind === 'toggle'
}

export function dashboardInputControls(document: DashboardDocument) {
  return Object.values(document.views).flatMap(({ panels }) =>
    panels.flatMap(({ items }) => items.filter(isDashboardInputControl))
  )
}

export function dashboardInputControlsError(document: DashboardDocument) {
  const destinations = new Set<string>()
  for (const control of dashboardInputControls(document)) {
    const key = dashboardInputKey(control.destination)
    if (destinations.has(key))
      return 'An input can be assigned to only one slider or switch'
    destinations.add(key)
    if (
      control.kind === 'slider' &&
      (!Number.isFinite(control.start) ||
        !Number.isFinite(control.end) ||
        control.start >= control.end)
    )
      return 'Slider start must be less than slider end'
  }
}

export function dashboardLayoutError(
  document: DashboardDocument
): string | undefined {
  if (!Object.hasOwn(document.views, document.default_view))
    return 'The default dashboard does not exist'
  const controlsError = dashboardInputControlsError(document)
  if (controlsError) return controlsError
  for (const [viewId, view] of Object.entries(document.views)) {
    const ids = new Set<string>()
    for (const [index, panel] of view.panels.entries()) {
      if (ids.has(panel.id)) return `Duplicate panel ${panel.id} in ${viewId}`
      ids.add(panel.id)
      if (panel.grid) {
        const { x, y, w, h } = panel.grid
        if (!validGridPosition(panel.grid))
          return `Panel ${panel.id} is outside the dashboard grid`
        for (const other of view.panels.slice(0, index)) {
          const g = other.grid
          if (g && x < g.x + g.w && g.x < x + w && y < g.y + g.h && g.y < y + h)
            return `Panels ${other.id} and ${panel.id} overlap in ${viewId}`
        }
      }
      const items = new Set<string>()
      for (const item of panel.items) {
        if (items.has(item.id))
          return `Duplicate item ${item.id} in panel ${panel.id}`
        items.add(item.id)
        if (
          item.kind === 'dashboard_link' &&
          !canLinkDashboard(document.views, viewId, item.view_id)
        )
          return `Link from ${viewId} to ${item.view_id} points to a missing page or creates a cycle`
      }
    }
  }
}

export const dashboardTemplates = {
  blank: 'Empty dashboard',
  execution_left: 'Execution on the left',
  execution_top: 'Execution on top',
} as const

export type DashboardTemplate = keyof typeof dashboardTemplates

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
