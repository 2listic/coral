import type { ActionCatalog } from './actionCatalog'

type Action = ActionCatalog['actions'][number]

export const serviceQueries = [
  'resolve_files',
  'read_parameters',
  'artifact',
  'list_workflows',
  'read_workflow',
  'migrate',
] as const
export const serviceWrites = ['write_parameters', 'write_workflow'] as const
export const runQueries = ['status', 'logs', 'outputs'] as const
export const runControls = ['cancel', 'pause', 'resume', 'replay'] as const

/**
 * Select workflow tools from the operation names returned by discovery.
 * @param operations Advertised operations, or undefined when offline.
 * @param features Optional feature IDs returned by the same backend.
 * @returns Actions shared by the standalone and desktop servers.
 */
export function workflowActions(
  operations?: readonly string[],
  features?: readonly string[]
): Action[] {
  const actions = [
    'describe_service',
    'disconnect_workflow_ports',
    'add_workflow_group',
    'set_group_ports',
    'move_workflow_node',
    'inspect_workflow_dashboard',
    'set_workflow_dashboard',
    'edit_workflow_dashboard',
    'prepare_dashboard_run',
    'import_subnetwork_dashboard',
    'expose_dashboard_input',
  ].map(plain)
  if (!operations) return actions
  actions.push(
    ...[
      'search_nodes',
      'describe_node',
      'add_workflow_node',
      'connect_workflow_ports',
      'edit_workflow_graph',
    ].map(plain)
  )
  const supports = (op: string) => operations.includes(op)
  for (const name of ['discover_nodes', 'inspect_discovered_nodes'])
    if (supports(name))
      actions.push({
        tool: name,
        prerequisites: [
          {
            argument: 'configuration_digest',
            from: { tool: 'describe_service', path: ['configuration_digest'] },
          },
        ],
      })
  if (supports('export_run_bash')) actions.push(plain('export_run_bash'))
  if (features?.includes('import_workflow_bash'))
    actions.push(plain('import_workflow_bash'))
  if (supports('read_parameters')) actions.push(plain('read_node_parameters'))
  if (supports('validate')) actions.push(plain('validate_workflow'))
  if (supports('submit')) actions.push(plain('submit_workflow'))
  if (supports('outputs') && supports('artifact'))
    actions.push(plain('preview_workflow_artifact'))
  for (const [tool, choices] of [
    ['query_execution_service', serviceQueries],
    ['write_execution_service', serviceWrites],
    ['inspect_workflow_run', runQueries],
    ['control_workflow_run', runControls],
  ] as const) {
    const allowed = choices.filter(supports)
    if (allowed.length) actions.push({ ...plain(tool), operations: allowed })
  }
  return actions
}

/**
 * Describe configuration tools using the discovery tool of the current endpoint.
 * @param editable Whether discovery exposes an editable configuration.
 * @param desktop Whether writes require a desktop configuration revision.
 * @param writable Whether the active profile permits writes in this editor state.
 * @returns The available configuration and administration actions.
 */
export function configurationActions(
  editable: boolean,
  desktop: boolean,
  writable = true
): Action[] {
  const source = 'describe_backend_configuration'
  const actions = [plain(source)]
  if (!editable) return actions
  const requireField = (argument: string) => ({
    argument,
    from: { tool: source, path: [argument] },
  })
  const digest = requireField('configuration_digest')
  actions.push(plain('check_backend_configuration'), {
    tool: 'preview_backend_configuration',
    prerequisites: [digest],
  })
  if (writable) {
    const prerequisites = [digest]
    if (desktop) prerequisites.push(requireField('configuration_revision'))
    for (const tool of [
      'apply_backend_configuration',
      'add_configuration_entry',
      'replace_configuration_entry',
    ])
      actions.push({ tool, prerequisites })
  }
  return actions
}

// ── Private helpers ──

function plain(tool: string): Action {
  return { tool, prerequisites: [] }
}
