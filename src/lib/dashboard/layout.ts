import type { DashboardDocument, GridPosition } from './model'

export const dashboardKey = 'dealiix.dashboard.v1'
export const dashboardColumns = 12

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

export function dashboardLayoutError(
  document: DashboardDocument
): string | undefined {
  if (!Object.hasOwn(document.views, document.default_view))
    return 'The default dashboard does not exist'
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
