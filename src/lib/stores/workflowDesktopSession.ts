import { PRIMITIVE_NODE_TYPES } from '../../../protocol/registry.mjs'
import { describeDesktopActions } from './desktopActionCatalog'
import { configurationInstancePorts } from '../../../protocol/workflow.mjs'
import {
  asLinkedDocument,
  linkedInterfaceSelection,
  hasWorkflowLinks,
} from '../../../protocol/linkedWorkflows'
import { WorkflowLinkBindingError } from '../../../protocol/linkBindings'
import {
  InstanceConfigurationError,
  type InstanceConfigurationEdit,
} from '../../../protocol/instanceConfiguration'
import type { ParameterExposureEdit } from '../../../protocol/instanceConfigurationSchema'
import {
  prepareInstanceConfiguration,
  prepareParameterExposure,
} from '../parameters/instanceConfiguration'
import { checkParameterExposureChange } from '../parameters/parameterNodeCanvas'
import { ConfigurationValidationError } from '../parameters/configurationSchema'
import { linkedWorkflows } from './linkedWorkflows.svelte'
import {
  enterSubnetwork,
  inspectCanvasNode,
  loadParentGraph,
  snapshotRootWorkflow,
} from './graphNavigation.svelte'
import {
  desktopDashboardSession,
  currentDesktopDashboardSession,
} from '../dashboard/desktopSession'
import { getNodesSnapshot, setNodes } from './nodes.svelte'
import {
  snapshotCanvasWorkflow,
  type importGraphFromProtocol,
} from '../graph/graphParser'
import { summarizeWorkflowEdit } from '../graph/workflowEditSummary'
import { workflowExecutionKey } from '../graph/workflowExecutionKey'
import { isNetworkCanvasNode } from '../graph/networkNodeCanvas'
import { returnNodeName } from '../graph/canvasNodeUtils'
import type {
  ExecutionRequest,
  SavedWorkflow,
  SavedWorkflowOrigin,
} from '../types/executionService'
import { WorkflowRequestError } from '../types/executionService'
import type {
  NodeDefinitions,
  StandardNodeDefinition,
} from '../types/nodeTypes'
import type { ParameterTree } from '../types/parameterTypes'
import { edgeHandle, portName } from '../graph/handleIds'
import { groupPortLock } from '../graph/groupExposure'
import { definitionInRegistry } from '../registry/registryValidator'
import { configurationPreviewConnections } from '../graph/fileConnections'
import { delegatedFileReferences } from '../graph/delegatedFileReferences'
import {
  assignParameterPortIds,
  parameterPortId,
  configurationInputPath,
  findParameterExposure,
  legacyParameterResource,
  nodeParameterExposures,
} from '../parameters/parameterPorts'
import { inheritedParameters } from '../parameters/configurationPreview'
import { canvasRunState } from './canvasRun.svelte'
import { graphHistoryState, graphStackState } from './graphStack.svelte'
import { getRegistryBackend } from './registryStore.svelte'
import { parameterNodeEditorState } from './parameterNodeEditor.svelte'
import { toastState } from './toastsStore.svelte'
import { workflowService } from './workflowService.svelte'

export type WorkflowEditorAction =
  | 'new_link'
  | 'link'
  | 'embed'
  | 'reload_links'
  | 'layout_horizontal'
  | 'layout_vertical'
  | 'layout_elastic'
type RunEditorAction = (operation: WorkflowEditorAction) => Promise<void>
let runEditorAction: RunEditorAction | undefined

export function registerWorkflowEditorActions(run: RunEditorAction) {
  runEditorAction = run
  return () => {
    if (runEditorAction === run) runEditorAction = undefined
  }
}

type SaveOptions = {
  revision: string
  copy: boolean
  include_backend_configuration?: boolean
  interface_group?: string | null
}

type Command =
  | { action: 'action_catalog'; endpoint?: 'assistant' | 'administration' }
  | { action: 'snapshot' }
  | {
      action: 'graph_nodes'
      revision?: string
      ids?: string[]
      offset: number
      limit: number
    }
  | { action: 'graph_view'; revision: string; operation: 'up' }
  | { action: 'graph_view'; revision: string; operation: 'enter'; id: string }
  | {
      action: 'graph_view'
      revision: string
      operation: 'select'
      ids: string[]
    }
  | { action: 'prepare_workflow'; document: SavedWorkflow }
  | ({ action: 'save' } & SaveOptions)
  | ({ action: 'plan_save' } & SaveOptions)
  | {
      action: 'editor_operation'
      revision: string
      operation: WorkflowEditorAction
    }
  | { action: 'dashboard_state' }
  | { action: 'choose_dashboard_input'; revision: string; node_path: string[] }
  | { action: 'prepare_dashboard_run'; revision: string }
  | { action: 'submit_dashboard_run'; draft_id: string; consent?: string }
  | { action: 'instance'; revision?: string; node_path: string[] }
  | {
      action: 'edit_instance_configuration'
      revision: string
      node_path: string[]
      edits: InstanceConfigurationEdit[]
      apply: boolean
    }
  | {
      action: 'edit_parameter_exposure'
      revision: string
      node_path: string[]
      edit: ParameterExposureEdit
      disconnect?: boolean
      apply: boolean
    }
  | {
      action: 'read_instance_parameters'
      revision?: string
      node_path: string[]
    }
  | {
      action: 'write_instance_parameters'
      revision: string
      node_path: string[]
      expected_revision: string
      parameters: ParameterTree
    }
  | {
      action: 'history'
      revision: string
      scope: 'graph' | 'dashboard'
      direction: 'undo' | 'redo'
    }
  | { action: 'open_dashboard'; view?: string; run_id?: string }
  | { action: 'known_runs'; limit: number }
  | { action: 'follow_run'; run_id: string; revision: string }
  | { action: 'follow_run'; run_id: string; document: SavedWorkflow }
  | {
      action: 'open_artifact'
      run_id: string
      node_path: string[]
      name: string
    }
  | {
      action: 'apply'
      document: SavedWorkflow
      revision: string
      summary?: string
    }
  | {
      action: 'open_saved'
      document: SavedWorkflow
      revision: string
      origin: SavedWorkflowOrigin
    }
  | { action: 'configuration_context' }
  | {
      action: 'exchange'
      request: ExecutionRequest
      configuration_revision?: string
    }

let fingerprint: string | undefined
let revision: string
type OpenSaved = (
  document: SavedWorkflow,
  origin: SavedWorkflowOrigin
) => Promise<
  Awaited<ReturnType<typeof importGraphFromProtocol>>['invalidEdges']
>
let openSaved: OpenSaved | undefined

export function registerSavedWorkflowOpener(open: OpenSaved) {
  openSaved = open
  return () => {
    if (openSaved === open) openSaved = undefined
  }
}

type ActiveWorkflowSaver = {
  write(
    copy: boolean,
    includeProfile: boolean | 'preserve',
    interfaceGroup?: string | null
  ): Promise<boolean>
  preview(copy: boolean): {
    target: SavedWorkflowOrigin | { kind: 'choose_local_file' }
    linked_sources: ReturnType<typeof linkedWorkflows.sourcesToSave>
  }
}
let saveActive: ActiveWorkflowSaver | undefined

export function registerActiveWorkflowSaver(save: ActiveWorkflowSaver) {
  saveActive = save
  return () => {
    if (saveActive === save) saveActive = undefined
  }
}

function snapshot() {
  const document = workflowService.saveDocument(snapshotRootWorkflow())
  const backend = getRegistryBackend()
  const current = JSON.stringify([
    graphStackState.generation,
    graphStackState.path,
    graphHistoryState.revision,
    backend?.id,
    backend?.registry_digest,
    workflowService.configurationDigest,
    document,
  ])
  if (current !== fingerprint) {
    fingerprint = current
    revision = crypto.randomUUID()
  }
  return {
    document,
    revision,
    path: graphStackState.path,
    history: {
      can_undo: graphHistoryState.canUndo,
      can_redo: graphHistoryState.canRedo,
    },
  }
}

function currentGraphNodes() {
  return getNodesSnapshot().map((node) => ({
    id: String(node.data.stable_id ?? node.id),
    node,
  }))
}

async function desktopGraphView(
  command: Extract<Command, { action: 'graph_nodes' | 'graph_view' }>
) {
  const { revision, path, history } = snapshot()
  if (command.revision !== undefined && command.revision !== revision)
    throw new WorkflowRequestError({
      code: 'workflow_conflict',
      message: 'Read the current graph before continuing.',
    })
  const nodes = currentGraphNodes()
  if (command.action === 'graph_nodes') {
    const ids = command.ids && new Set(command.ids)
    const matching = ids ? nodes.filter(({ id }) => ids.has(id)) : nodes
    const end = command.offset + command.limit
    return {
      revision,
      path,
      history,
      total: matching.length,
      next_offset: end < matching.length ? end : null,
      nodes: matching.slice(command.offset, end).map(({ id, node }) => ({
        id,
        label: returnNodeName(node.data as NodeDefinitions, {
          showFilePath: false,
        }),
        type: node.data.type,
        subnetwork: isNetworkCanvasNode(node),
        selected: node.selected === true,
        position: node.position,
      })),
    }
  }
  if (navigationBlocked(desktopDashboardSession().state().shown))
    throw new WorkflowRequestError({
      code: 'canvas_busy',
      message: 'Open the graph editor and close the parameter editor first.',
    })
  switch (command.operation) {
    case 'enter': {
      const owner = nodes.find(({ id }) => id === command.id)?.node
      if (!isNetworkCanvasNode(owner))
        throw new WorkflowRequestError({
          code: 'unknown_scope',
          message: 'No subnetwork with this ID exists in the current graph.',
        })
      await enterSubnetwork(owner.id)
      if (
        graphStackState.path.at(-1) !== command.id ||
        graphStackState.path.length !== path.length + 1
      )
        throw new WorkflowRequestError({
          code: 'navigation_failed',
          message:
            'The current graph changed or the child could not be opened.',
        })
      break
    }
    case 'up':
      await loadParentGraph()
      if (path.length > 0 && graphStackState.path.length !== path.length - 1)
        throw new WorkflowRequestError({
          code: 'navigation_failed',
          message: 'The parent graph could not be opened.',
        })
      break
    case 'select': {
      const ids = new Set(command.ids)
      if (command.ids.some((id) => !nodes.some((entry) => entry.id === id)))
        throw new WorkflowRequestError({
          code: 'unknown_node',
          message:
            'At least one selected node is absent from the current graph.',
        })
      setNodes(
        nodes.map(({ id, node }) => ({ ...node, selected: ids.has(id) }))
      )
      break
    }
  }
  const after = snapshot()
  return {
    revision: after.revision,
    path: after.path,
    history: after.history,
    selected: currentGraphNodes()
      .filter(({ node }) => node.selected)
      .map(({ id }) => id),
  }
}

async function desktopInstance(
  command: Extract<
    Command,
    {
      action:
        | 'instance'
        | 'edit_instance_configuration'
        | 'edit_parameter_exposure'
        | 'read_instance_parameters'
        | 'write_instance_parameters'
    }
  >
) {
  const { node_path } = command
  const current = snapshot()
  const conflict = () => ({
    error: {
      code: 'workflow_conflict',
      message:
        'The canvas changed. Read the current instance before continuing.',
      node_path,
    },
  })
  if (command.revision !== undefined && command.revision !== current.revision)
    return conflict()
  const { node, contexts, registry } = await inspectCanvasNode(node_path)
  const context = contexts.at(-1)!
  const data = node.data as StandardNodeDefinition
  const backend = workflowService.parameterCapabilities(context)
  const resource = legacyParameterResource(
    data,
    graphStackState.getExecutionNodeType(contexts)
  )
  if (
    command.action === 'read_instance_parameters' ||
    command.action === 'write_instance_parameters'
  ) {
    if (!resource)
      return {
        error: {
          code: 'unknown_parameter_resource',
          message: 'This node does not bind an editable parameter resource.',
          node_path,
        },
      }
    const { source, profile, ...stored } = await workflowService.readParameters(
      resource.target_type,
      resource.resource_id,
      context
    )
    if (snapshot().revision !== current.revision) return conflict()
    if (command.action === 'read_instance_parameters')
      return {
        result: {
          revision: current.revision,
          node_path,
          source,
          resource_revision: stored.revision,
          writable: stored.writable,
          parameters: stored.parameters,
        },
      }
    if (!stored.writable)
      return {
        error: {
          code: 'unsupported_operation',
          message: 'The backend does not support writing parameter resources.',
          node_path,
        },
      }
    const result = await workflowService.writeParameters(
      source,
      { revision: command.expected_revision },
      command.parameters,
      profile
    )
    return { result: { node_path, source, resource_revision: result.revision } }
  }
  const definition = Object.hasOwn(registry.nodes, data.type)
    ? definitionInRegistry(registry.nodes, data.type)
    : data
  const exposed = nodeParameterExposures(data)
  const handles = new Set(
    context.current.edges
      .filter(({ target }) => target === node.id)
      .map((edge) => edgeHandle(edge, 'target'))
  )
  for (const handle of [
    ...data.inputs.map((_, index) => portName(data, 'inputs', index)),
    ...exposed
      .filter(({ input }) => input)
      .map((entry) => parameterPortId(entry, 'input')),
  ]) {
    if (groupPortLock(context.lockedGroupPorts, node, handle, 'inputs'))
      handles.add(handle)
  }
  const occupied = [...handles].flatMap((handle) => {
    const path = configurationInputPath(data, handle)
    return path ? [path] : []
  })
  const candidate =
    command.action === 'edit_instance_configuration' ||
    command.action === 'edit_parameter_exposure'
      ? (JSON.parse(JSON.stringify(current.document)) as SavedWorkflow)
      : current.document
  let graph = asLinkedDocument(candidate).workflow
  let match
  for (const [index, id] of node_path.entries()) {
    match = Object.entries(graph.nodes).find(
      ([key, candidate]) => (candidate.id ?? key) === id
    )
    if (!match?.[1].workflow || index === node_path.length - 1) break
    graph = match[1].workflow
  }
  const [entryKey, entry] = match ?? []
  const overrides = entry?.configuration as Record<string, unknown> | undefined
  const connections = definition.configuration_preview
    ? configurationPreviewConnections(node.id, data, contexts)
    : undefined
  const delegated = delegatedFileReferences(contexts)
  const [preview, references] = await Promise.all([
    connections &&
      workflowService.resolveFiles(data.type, connections, context),
    delegated &&
      workflowService.resolveFiles(
        delegated.type,
        delegated.connections,
        context
      ),
  ])
  if (snapshot().revision !== current.revision) return conflict()
  const defaults = definition.configuration ?? {}
  const template = inheritedParameters(
    preview?.inherited_configuration ?? {},
    defaults
  )
  const effective = inheritedParameters(template, data.configuration ?? {})
  if (command.action === 'edit_parameter_exposure') {
    const path = command.edit.configuration_path
    if (
      !resource &&
      path.length === 1 &&
      path[0] === 'value' &&
      PRIMITIVE_NODE_TYPES.includes(definition.node_type)
    )
      throw new InstanceConfigurationError(
        'declared_input',
        'This literal already has a value input. For a dashboard, use inspect_workflow_dashboard and bind its free value directly with edit_workflow_dashboard.',
        path
      )
    if (
      !entry ||
      !entryKey ||
      (!resource &&
        (!['registered', 'delegated'].includes(entry.kind) ||
          (!definition.configuration_exposable &&
            !findParameterExposure(exposed, path))))
    )
      throw new InstanceConfigurationError(
        'unsupported_node',
        'This node does not expose fields of its parameter configuration',
        path
      )

    const stored =
      resource &&
      (await workflowService.readParameters(
        resource.target_type,
        resource.resource_id,
        context
      ))
    if (snapshot().revision !== current.revision) return conflict()
    if (stored && !stored.writable)
      throw new InstanceConfigurationError(
        'unsupported_node',
        'This parameter resource is read-only',
        path
      )
    const next = assignParameterPortIds(
      data,
      prepareParameterExposure(
        stored ? stored.parameters : effective,
        exposed,
        command.edit
      )
    )
    try {
      checkParameterExposureChange(node, exposed, next, {
        ...context.current,
        lockedGroupPorts: context.lockedGroupPorts,
      })
    } catch (error) {
      throw new InstanceConfigurationError(
        'parameter_port_in_use',
        error instanceof Error ? error.message : String(error),
        path
      )
    }
    const previous = findParameterExposure(exposed, path)
    const removed = Object.entries(graph.edges).filter(([, edge]) =>
      (['input', 'output'] as const).some((direction) => {
        if (!previous?.[direction] || command.edit[direction]) return false
        const endpoint = direction === 'input' ? edge.target : edge.source
        return (
          (endpoint.node === entryKey || endpoint.node === entry.id) &&
          endpoint.port === parameterPortId(previous, direction)
        )
      })
    )
    if (command.apply && removed.length && !command.disconnect)
      throw new InstanceConfigurationError(
        'parameter_port_in_use',
        'Preview this change and set disconnect to remove the listed connections',
        path
      )
    const ports = configurationInstancePorts(next)
    const existing = entry.instance_ports as
      | Partial<Record<'inputs' | 'outputs', Record<string, unknown>[]>>
      | undefined
    const combined: Record<string, unknown[]> = {}
    for (const side of ['inputs', 'outputs'] as const) {
      const files =
        existing?.[side]?.filter((port) => !('configuration_path' in port)) ??
        []
      const updated = [...files, ...(ports[side] ?? [])]
      if (updated.length) combined[side] = updated
    }
    if (Object.keys(combined).length) entry.instance_ports = combined
    else delete entry.instance_ports
    if (!resource && next.length) entry.configuration ??= {}
    for (const [key] of removed) delete graph.edges[key]
    const change = {
      node_path,
      exposures: next,
      removed_connections: removed.map(([id, edge]) => ({ id, ...edge })),
    }
    if (command.apply)
      return applyDesktopEdit(
        candidate,
        current,
        desktopDashboardSession(),
        `Edited parameter ports of ${data.name || data.type}`,
        change
      )
    return {
      result: { ...change, document: candidate, revision: current.revision },
    }
  }
  if (command.action === 'edit_instance_configuration') {
    if (!entry || !['registered', 'delegated'].includes(entry.kind))
      throw new InstanceConfigurationError(
        'unsupported_node',
        'Select an instance that stores configuration overrides',
        command.edits[0].configuration_path
      )
    const patched = prepareInstanceConfiguration(
      overrides,
      template,
      effective,
      [
        ...occupied,
        ...exposed.filter(({ input }) => input).map(({ path }) => path),
      ],
      command.edits,
      [preview?.configuration_schema, definition.configuration_schema].filter(
        (schema) => schema !== undefined
      )
    )
    if (
      patched.overrides !== overrides &&
      (overrides || Object.keys(patched.overrides).length)
    ) {
      if (Object.keys(patched.overrides).length || exposed.length)
        entry.configuration = patched.overrides
      else delete entry.configuration
    }
    const change = {
      node_path,
      overrides: patched.overrides,
      effective: patched.effective,
    }
    if (command.apply) {
      const session = desktopDashboardSession()
      return applyDesktopEdit(
        candidate,
        current,
        session,
        `Edited configuration of ${data.name || data.type}`,
        change
      )
    }
    return {
      result: { ...change, document: candidate, revision: current.revision },
    }
  }
  return {
    result: {
      revision: current.revision,
      node_path,
      type: data.type,
      name: data.name,
      backend,
      editor_registry: registry.backend && {
        id: registry.backend.id,
        version: registry.backend.version,
        registry_digest: registry.backend.registry_digest,
      },
      scope: contexts.flatMap((level, index) => {
        if (!level.usesRegistryPorts || index === 0) return []
        const owner = contexts[index - 1].current.nodes.find(
          ({ id }) => id === level.parentNodeId
        )
        return typeof owner?.data.type === 'string' ? [owner.data.type] : []
      }),
      defaults,
      overrides: overrides ?? {},
      effective,
      occupied_configuration_paths: occupied,
      configuration_exposable:
        definition.configuration_exposable === true || exposed.length > 0,
      exposures: exposed,
      configuration_schema:
        preview?.configuration_schema ?? definition.configuration_schema,
      instance_file_ports: {
        inputs: data.file_inputs,
        outputs: data.file_outputs,
      },
      dynamic_ports: definition.dynamic_ports,
      run_when: data.run_when,
      file_connections: connections,
      file_preview: preview,
      delegated_file_references: delegated && {
        ...delegated,
        preview: references,
      },
      parameter_resource: resource,
    },
  }
}

function navigationBlocked(shown?: boolean) {
  return shown !== false || parameterNodeEditorState.isOpen
}

function liveEditBlocker(
  action: Command['action'],
  session = currentDesktopDashboardSession()
) {
  if (
    (graphStackState.canGoBack && action !== 'history') ||
    parameterNodeEditorState.isOpen
  )
    return {
      code: 'canvas_busy',
      message: 'Return to the root canvas and close the parameter editor',
    }
  if (session?.draftOpen())
    return {
      code: 'dashboard_busy',
      message:
        'Save or close the dashboard editor before applying live changes',
    }
}

async function applyDesktopEdit(
  document: SavedWorkflow,
  current: ReturnType<typeof snapshot>,
  session: ReturnType<typeof desktopDashboardSession>,
  summary?: string,
  details?: Record<string, unknown>
) {
  const error = liveEditBlocker('apply', session)
  if (error) return { error }
  const updated = linkedWorkflows.bindActiveLinks(document)
  if (JSON.stringify(updated) === JSON.stringify(current.document))
    return { result: { ...current, ...details } }
  workflowService.applyDesktopDocument(updated)
  const applied = snapshot()
  if (JSON.stringify(applied.document) !== JSON.stringify(current.document)) {
    const supplied = summary?.replace(/\s+/gu, ' ').trim()
    const description =
      supplied || summarizeWorkflowEdit(current.document, applied.document)
    const shortDescription =
      description.length > 100 ? `${description.slice(0, 99)}…` : description
    toastState.add({
      message: `MCP: ${shortDescription}`,
      type: 'success',
      timeout: 2200,
    })
  }
  await session.refresh(snapshotCanvasWorkflow())
  return { result: { ...applied, ...details } }
}

export async function serveDesktopSession(value: unknown) {
  const command = value as Command
  try {
    if (command.action === 'exchange') {
      const expected = command.configuration_revision
      const checkCurrent =
        expected === undefined
          ? undefined
          : () => {
              if (snapshot().revision !== expected)
                throw new WorkflowRequestError({
                  code: 'stale_configuration',
                  message:
                    'The desktop workflow changed. Read the backend configuration again.',
                })
            }
      return {
        result: await workflowService.desktopExchange(
          command.request,
          checkCurrent
        ),
      }
    }
    if (command.action === 'action_catalog') {
      const { endpoint } = command
      const profileWrite =
        endpoint &&
        workflowService.workflowProfileAvailable &&
        workflowService.configurable &&
        (await workflowService.configurationDestination()).save_required
      const session = currentDesktopDashboardSession()
      const dashboard = session?.state()
      return {
        result: describeDesktopActions({
          endpoint,
          operations: workflowService.enabled
            ? workflowService.operations
            : undefined,
          parameterOperations: workflowService.parameterOperations,
          configurable: workflowService.configurable,
          canConfigure:
            !profileWrite || workflowService.canWriteWorkflowProfile,
          dashboard,
          canEdit: !liveEditBlocker('apply', session),
          canStepGraph:
            !liveEditBlocker('history', session) &&
            (graphHistoryState.canUndo || graphHistoryState.canRedo),
          canSave: Boolean(saveActive),
          canOpen: Boolean(openSaved),
          canRunEditorAction: Boolean(runEditorAction),
          canNavigate: !navigationBlocked(dashboard?.shown),
        }),
      }
    }
    if (!workflowService.enabled)
      return {
        error: {
          code: 'backend_unavailable',
          message: 'Select an execution service in the desktop first',
        },
      }
    if (command.action === 'snapshot') return { result: snapshot() }
    if (command.action === 'configuration_context') {
      const current = snapshot().revision
      const destination = await workflowService.configurationDestination()
      if (current !== snapshot().revision)
        throw new WorkflowRequestError({
          code: 'stale_configuration',
          message:
            'The desktop workflow changed. Read the backend configuration again.',
        })
      return {
        result: {
          ...destination,
          configuration_revision: current,
          configuration_digest: workflowService.configurationDigest,
          backend: getRegistryBackend()?.id,
        },
      }
    }
    if (command.action === 'graph_nodes' || command.action === 'graph_view')
      return JSON.parse(
        JSON.stringify({ result: await desktopGraphView(command) })
      )
    if (command.action === 'known_runs') {
      const runs = workflowService.runs
      return {
        result: {
          scope: 'desktop_session',
          total: runs.length,
          runs: runs
            .slice(0, command.limit)
            .map(({ run_id, state, revision, source_run_id }) => ({
              run_id,
              state,
              revision,
              ...(source_run_id && { source_run_id }),
            })),
        },
      }
    }
    if (command.action === 'follow_run') {
      if ('document' in command) {
        const run = await workflowService.followRun(
          command.run_id,
          command.document
        )
        return JSON.parse(
          JSON.stringify({ result: { run, scope: 'desktop_session' } })
        )
      }
      const checkCurrent = () => {
        if (snapshot().revision !== command.revision)
          throw new WorkflowRequestError({
            code: 'workflow_conflict',
            message: 'Read the current workflow before reconnecting its run.',
          })
      }
      checkCurrent()
      const network = snapshotRootWorkflow()
      const run = await canvasRunState.track(
        graphStackState.generation,
        workflowExecutionKey(network),
        'reconnect',
        () => workflowService.reconnect(command.run_id, network, checkCurrent)
      )
      return JSON.parse(
        JSON.stringify({ result: { run, scope: 'active_workflow' } })
      )
    }
    if (
      command.action === 'instance' ||
      command.action === 'edit_instance_configuration' ||
      command.action === 'edit_parameter_exposure' ||
      command.action === 'read_instance_parameters' ||
      command.action === 'write_instance_parameters'
    )
      // The active scope may include reactive registry and profile objects.
      return JSON.parse(JSON.stringify(await desktopInstance(command)))
    if (command.action === 'dashboard_state')
      return { result: desktopDashboardSession().state() }
    if (command.action === 'prepare_dashboard_run')
      return {
        result: await desktopDashboardSession().prepareRun(command.revision),
      }
    if (command.action === 'submit_dashboard_run')
      return {
        result: await desktopDashboardSession().submitRun(
          command.draft_id,
          command.consent
        ),
      }
    if (command.action === 'choose_dashboard_input') {
      const session = desktopDashboardSession()
      const current = session.state()
      if (!current.shown || current.revision !== command.revision)
        return {
          error: {
            code: 'dashboard_conflict',
            message:
              'Open and read the dashboard before choosing its input file.',
          },
        }
      const path = await session.chooseInput(command.node_path)
      return { result: { selected: path !== null, path } }
    }
    if (command.action === 'history' && command.scope === 'dashboard') {
      const session = desktopDashboardSession()
      const current = session.state()
      if (current.revision !== command.revision)
        return {
          error: {
            code: 'dashboard_conflict',
            message: 'Read the current dashboard before changing its history.',
          },
        }
      const changed = await session.step(command.direction)
      return { result: { changed, ...session.state() } }
    }
    if (command.action === 'prepare_workflow') {
      const document = asLinkedDocument(command.document)
      if (!hasWorkflowLinks(document.workflow)) return { result: document }
      const current = snapshot()
      const prepared = await linkedWorkflows.prepareExecution(document)
      if (current.revision !== snapshot().revision)
        return {
          error: {
            code: 'workflow_conflict',
            message:
              'A linked workflow changed. Reload the canvas and prepare the run again.',
          },
        }
      return { result: prepared }
    }
    if (command.action === 'open_artifact') {
      const outputs = await workflowService.outputs(command.run_id)
      const artifact = outputs
        .find(
          ({ key, path }) =>
            JSON.stringify(path ?? [key]) === JSON.stringify(command.node_path)
        )
        ?.files.find(({ name }) => name === command.name)
      if (!artifact)
        return {
          error: {
            code: 'artifact_unavailable',
            message: 'The service did not report this run artifact',
          },
        }
      await desktopDashboardSession().openArtifact(artifact, command.run_id, {
        node_path: command.node_path,
        name: artifact.name,
      })
      return { result: { opened: command.name } }
    }
    const error = liveEditBlocker(command.action)
    if (error) return { error }
    const current = snapshot()
    const session = desktopDashboardSession()
    if (command.action === 'open_dashboard') {
      if (command.run_id) await workflowService.followRun(command.run_id)
      await session.show(command.view, command.run_id)
      return {
        result: { opened: command.view ?? 'default', run_id: command.run_id },
      }
    }
    if (command.revision !== current.revision)
      return {
        error: {
          code: 'workflow_conflict',
          message:
            'The canvas changed. Read the current workflow before applying edits',
        },
      }
    if (command.action === 'history') {
      graphHistoryState[command.direction]()
      const after = snapshot()
      await session.refresh(snapshotRootWorkflow())
      return {
        result: { changed: after.revision !== current.revision, ...after },
      }
    }
    if (command.action === 'editor_operation') {
      if (!runEditorAction)
        throw new Error('The workflow editor is still loading')
      await runEditorAction(command.operation)
      const after = snapshot()
      if (
        ['link', 'embed', 'new_link'].includes(command.operation) &&
        Object.keys(after.document.workflow.nodes).length <=
          Object.keys(current.document.workflow.nodes).length
      )
        return {
          error: {
            code: 'editor_action_cancelled',
            message:
              'No workflow was inserted. Check the file selection and the active canvas.',
          },
        }
      return {
        result: { changed: after.revision !== current.revision, ...after },
      }
    }
    if (command.action === 'save' || command.action === 'plan_save') {
      if (!saveActive) throw new Error('The workflow editor is still loading')
      const plan = saveActive.preview(command.copy)
      if (
        plan.target.kind === 'archive' &&
        command.interface_group !== undefined
      )
        throw new Error('Choose a local file or a copy for a linked interface.')
      const selected = linkedInterfaceSelection(
        current.document,
        command.interface_group
      )
      const interface_group = selected?.id ?? null
      const backend_configuration = workflowService.backendSavePlan(
        command.copy,
        plan.target.kind === 'archive',
        command.include_backend_configuration
      )
      if (command.action === 'plan_save')
        return {
          result: {
            ...plan,
            interface_group,
            backend_configuration,
            revision: current.revision,
          },
        }
      if (
        ['choice_required', 'unresolved'].includes(
          backend_configuration.inclusion
        )
      )
        return {
          error: {
            code: 'backend_configuration_required',
            message:
              'Choose include_backend_configuration explicitly for a portable copy. Resolve any missing profile before including it.',
          },
        }
      const saved = await saveActive.write(
        command.copy,
        backend_configuration.preserve
          ? 'preserve'
          : backend_configuration.inclusion === 'embedded',
        command.interface_group
      )
      return {
        result: {
          saved,
          ...(saved && { backend_configuration, interface_group }),
          revision: snapshot().revision,
        },
      }
    }
    if (command.action === 'open_saved') {
      if (!openSaved) throw new Error('The workflow editor is still loading')
      const removed = await openSaved(command.document, command.origin)
      const name =
        command.origin.kind === 'local'
          ? command.origin.source.fileName
          : command.origin.source.name
      toastState.add({
        message: `MCP: Opened ${name.length > 92 ? name.slice(0, 91) + '…' : name}`,
        type: 'success',
        timeout: 2200,
      })
      return {
        result: {
          revision: snapshot().revision,
          removed_edges: removed.map(({ edgeId, edge, error }) => ({
            edge_id: edgeId,
            source: String(edge.source),
            target: String(edge.target),
            message: error,
          })),
        },
      }
    }
    return await applyDesktopEdit(
      command.document,
      current,
      session,
      command.summary
    )
  } catch (error) {
    const node_path = 'node_path' in command ? command.node_path : undefined
    if (error instanceof WorkflowRequestError)
      return { error: { node_path, ...error.diagnostic } }
    if (error instanceof WorkflowLinkBindingError)
      return {
        error: {
          code: 'invalid_link_binding',
          node_path: error.nodePath,
          message: error.message,
        },
      }
    if (error instanceof InstanceConfigurationError)
      return {
        error: {
          code: error.code,
          message: error.message,
          node_path,
          configuration_path: error.configurationPath,
        },
      }
    if (error instanceof ConfigurationValidationError)
      return {
        error: {
          code: 'invalid_parameters',
          message: error.message,
          node_path,
          documentation_url: error.documentationUrl,
        },
      }
    return {
      error: {
        code: 'desktop_workflow_error',
        message: error instanceof Error ? error.message : String(error),
        node_path,
      },
    }
  }
}
