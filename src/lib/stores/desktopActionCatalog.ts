import type { ActionCatalog } from '../../../protocol/actionCatalog'
import {
  configurationActions,
  workflowActions,
} from '../../../protocol/serviceActions'
import type { DashboardState } from '../dashboard/desktopSession'

type Session = {
  endpoint?: 'assistant' | 'administration'
  operations?: readonly string[]
  parameterOperations?: readonly string[]
  dashboard?: DashboardState
  canNavigate: boolean
  canEdit: boolean
  canStepGraph: boolean
  canSave: boolean
  canOpen: boolean
  canRunEditorAction: boolean
  configurable?: boolean
  canConfigure?: boolean
}

/**
 * Describe the tools usable in this editor snapshot.
 * @param session Live editor guards and advertised backend capabilities.
 * @returns The catalog for the requested desktop endpoint.
 */
export function describeDesktopActions(session: Session): ActionCatalog {
  const { dashboard, operations, endpoint } = session
  const context: ActionCatalog['context'] = dashboard?.shown
    ? {
        surface: dashboard.editing ? 'dashboard_editor' : 'dashboard',
        view_path: dashboard.view_path,
      }
    : { surface: 'graph' }
  const actions =
    endpoint === 'administration' ? [] : workflowActions(operations)
  const catalog: ActionCatalog = {
    version: 1,
    coverage: operations?.length === 0 ? 'partial' : 'complete',
    context,
    actions,
  }
  if (endpoint)
    actions.push(
      ...configurationActions(
        endpoint,
        Boolean(operations?.includes('configure') && session.configurable),
        true,
        session.canConfigure
      )
    )
  if (endpoint === 'administration') return catalog

  type Requirement = ActionCatalog['actions'][number]['prerequisites'][number]
  function add(tool: string, ...prerequisites: Requirement[]) {
    actions.push({ tool, prerequisites })
  }
  add('read_saved_workflow')
  if (!operations) return catalog
  add('search_saved_workflows')
  const canvas = {
    argument: 'revision',
    from: { tool: 'get_active_workflow', path: ['revision'] },
  }
  const page = {
    argument: 'revision',
    from: { tool: 'get_active_dashboard', path: ['revision'] },
  }
  add('get_active_workflow')
  add('get_active_graph_nodes')
  add('get_known_workflow_runs')
  add('inspect_active_instance')
  add('preview_active_workflow_graph', canvas)
  add('prepare_active_instance_configuration', canvas)
  add('prepare_active_parameter_exposure', canvas)
  if (session.canNavigate) add('navigate_active_graph', canvas)
  if (operations.includes('status')) add('follow_workflow_run')
  const parameters = session.parameterOperations ?? operations
  if (parameters.includes('read_parameters')) {
    add('read_active_parameter_resource')
    if (parameters.includes('write_parameters'))
      add(
        'write_active_parameter_resource',
        {
          argument: 'revision',
          from: { tool: 'read_active_parameter_resource', path: ['revision'] },
        },
        {
          argument: 'expected_revision',
          from: {
            tool: 'read_active_parameter_resource',
            path: ['resource_revision'],
          },
        }
      )
  }
  if (!dashboard) return catalog
  add('get_active_dashboard')
  if (operations.includes('outputs')) add('open_workflow_artifact')
  if (session.canEdit) {
    add('apply_active_workflow', canvas)
    add('apply_active_instance_configuration', canvas)
    add('apply_active_parameter_exposure', canvas)
    add('open_active_dashboard')
    if (session.canOpen) add('open_saved_workflow')
    if (session.canRunEditorAction) add('run_workflow_editor_action', canvas)
    if (session.canSave) {
      add('preview_active_workflow_save', canvas)
      add('save_active_workflow', canvas)
    }
  }
  const history: Requirement[] = []
  if (session.canStepGraph)
    history.push({ ...canvas, when: { scope: 'graph' } })
  if (dashboard.shown && dashboard.revision) {
    if (dashboard.can_undo || dashboard.can_redo)
      history.push({ ...page, when: { scope: 'dashboard' } })
    if (dashboard.files?.length) add('choose_active_dashboard_input', page)
    if (!dashboard.editing && operations.includes('validate')) {
      add('prepare_active_dashboard_run', page)
      if (operations.includes('submit'))
        add('submit_active_dashboard_run', {
          argument: 'draft_id',
          from: { tool: 'prepare_active_dashboard_run', path: ['draft_id'] },
        })
    }
  }
  if (history.length) add('step_active_history', ...history)
  return catalog
}
