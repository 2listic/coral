import type { ActionCatalog } from '../../../protocol/actionCatalog'
import type { DashboardState } from '../dashboard/desktopSession'

/**
 * Describe a subset of the actions relevant to the active desktop.
 * @param connected Whether a workflow service is enabled.
 * @param dashboard Current dashboard state, if mounted.
 * @param canSave Whether the editor is ready to preview and save.
 * @returns The partial catalog for the current surface.
 */
export function describeDesktopActions(
  connected: boolean,
  dashboard: DashboardState | undefined,
  canSave: boolean
): ActionCatalog {
  const context: ActionCatalog['context'] = dashboard?.shown
    ? {
        surface: dashboard.editing ? 'dashboard_editor' : 'dashboard',
        view_path: dashboard.view_path,
      }
    : { surface: 'graph' }
  const actions: ActionCatalog['actions'] = []
  if (connected) {
    actions.push({ tool: 'get_active_workflow', prerequisites: [] })
    if (dashboard?.shown)
      actions.push({ tool: 'get_active_dashboard', prerequisites: [] })
    if (canSave) {
      const revision = {
        argument: 'revision',
        from: { tool: 'get_active_workflow', path: ['revision'] },
      }
      actions.push(
        { tool: 'preview_active_workflow_save', prerequisites: [revision] },
        { tool: 'save_active_workflow', prerequisites: [revision] }
      )
    }
  }
  return { version: 1, coverage: 'partial', context, actions }
}
