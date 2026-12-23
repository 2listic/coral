/** Public descriptors for desktop actions that only read the current session. */
export const desktopReadActions = {
  snapshot: {
    title: 'Active workflow',
    description:
      'Read the canonical document, graph path and revision of the desktop canvas.',
    tool: 'get_active_workflow',
  },
  dashboard_state: {
    title: 'Active dashboard',
    description:
      'Read the current dashboard page, run, draft and dashboard history revision without changing the open view.',
    tool: 'get_active_dashboard',
  },
} as const

export function describeDesktopActions() {
  const ids = Object.keys(
    desktopReadActions
  ) as (keyof typeof desktopReadActions)[]
  return ids.map((id) => ({
    id,
    ...desktopReadActions[id],
  }))
}
