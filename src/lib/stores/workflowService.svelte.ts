import { pendingSubmit } from './pendingSubmit'
import { downloadBrowserFile } from '../utils/downloadBrowserFile'
import { assertConfiguration } from '../parameters/configurationSchema'
import { inheritedParameters } from '../parameters/configurationPreview'
import { canvasRegistry } from '../../../protocol/registry.mjs'
import {
  editorDefinitions,
  editorSource,
  openWorkflow,
  saveWorkflow,
} from '../../../protocol/workflow.mjs'
import {
  bundledEditorRegistry,
  editorRegistry,
  setServiceRegistry,
} from './registryStore.svelte'
import { toastState } from './toastsStore.svelte'
import { currentProjectState } from './currentProjectStore.svelte'
import { graphHistoryState, graphStackState } from './graphStack.svelte'
import { setEdges, setNodes, updateLastNodeId } from './nodes.svelte'
import { parameterNodeEditorState } from './parameterNodeEditor.svelte'
import { canvasActivityState } from './canvasActivity.svelte'
import { canvasRunState } from './canvasRun.svelte'
import {
  edgesFromProtocolToFlow,
  nodesFromProtocolToFlow,
  rememberWorkflowMetadata,
} from '../graph/graphParser'
import type { ParameterTree } from '../types/parameterTypes'
import {
  isSubGraphNodeDefinition,
  type Network,
  type StandardNodeDefinition,
  type LeanNodes,
} from '../types/nodeTypes'
import type {
  BackendSettingsDocument,
  SettingsTarget,
} from '../types/settingsFile'
import type { BrowserExchange } from '../demo/browserTransport'
import {
  copyRunArtifactSource,
  executionVersion,
  WorkflowRequestError,
  type FileConnections,
  type ResolvedFiles,
  type ParameterSource,
  type ParameterRevision,
  type ExecutionReply,
  type ExecutionRequest,
  type LocalWorkflowSource,
  type RegistryDocument,
  type RunArtifactSource,
  type RunStatus,
  type ValidationResult,
  type WorkflowDocument,
  type WireWorkflow,
  type SavedWorkflow,
  type WorkflowSource,
} from '../types/executionService'

type RequestWithoutVersion<T> = T extends unknown ? Omit<T, 'version'> : never
type Request = RequestWithoutVersion<ExecutionRequest>

const activityLabels: Partial<Record<Request['operation'], string>> = {
  validate: 'Validating workflow',
  submit: 'Submitting workflow',
  pause: 'Pausing run',
  resume: 'Resuming run',
  cancel: 'Cancelling run',
  replay: 'Replaying run',
  logs: 'Loading run logs',
  outputs: 'Loading run outputs',
  list_workflows: 'Loading workflow list',
  write_workflow: 'Saving workflow',
  read_parameters: 'Loading parameter file',
  write_parameters: 'Saving parameters',
}

// eslint-disable-next-line svelte/prefer-svelte-reactivity -- in-flight request cache, never read reactively
const pendingFileRequests = new Map<string, Promise<ResolvedFiles>>()

let enabled = $state(false)
let openSource: Extract<WireWorkflow, { registries: unknown }> | undefined
let paletteLoading = $state(false)
let registry = $state<RegistryDocument>()
let runs = $state<Record<string, RunStatus>>({})
let unavailableStatus = $state<Record<string, true>>({})
let browserExchange: BrowserExchange | undefined

let browserProfile = $state<BackendSettingsDocument>()

function workflowProfile(
  { id, version, plugin, plugins }: RegistryDocument['__backend'],
  configuration: ParameterTree
): BackendSettingsDocument {
  return {
    backend: {
      id,
      ...(version && { version }),
      ...(plugin && { plugin }),
      ...(plugins && { plugins }),
    },
    configuration,
  }
}

function portableProfile(
  document: BackendSettingsDocument
): BackendSettingsDocument {
  if (document.backend.id !== 'orchestrator') return document
  const configuration = JSON.parse(
    JSON.stringify(document.configuration)
  ) as ParameterTree
  delete configuration.runs_directory
  delete configuration.Hosts
  for (const [section, fields] of [
    ['Executables', ['binary', 'plugin', 'environment']],
    ['Parameters', ['template']],
  ] as const) {
    for (const entry of Object.values(configuration[section] ?? {})) {
      if (entry && typeof entry === 'object')
        for (const field of fields)
          delete (entry as Record<string, unknown>)[field]
    }
  }
  return { ...document, portable: true, configuration }
}

export const workflowService = {
  get workflowProfileAvailable() {
    return Boolean(
      browserExchange && registry?.__backend.workflow_configuration
    )
  },
  async openBrowserDocument(document: WireWorkflow) {
    const profile =
      'registries' in document ? document.backend_configuration : undefined
    if (profile && 'path' in profile)
      throw new Error(
        'Export the workflow with its embedded backend configuration before opening it in the browser.'
      )
    const previous = registry
    const next =
      profile || browserProfile
        ? await describeBrowserProfile(profile)
        : undefined
    if (next) acceptRegistry(next)
    try {
      const network = workflowService.openDocument(document)
      browserProfile = profile
      return network
    } catch (error) {
      if (previous && next) acceptRegistry(previous, previous)
      throw error
    }
  },
  async saveBrowserProfile(configuration: ParameterTree, digest: string) {
    const header = registry?.__backend
    if (!workflowService.workflowProfileAvailable || !header)
      throw new Error('Workflow profiles are unavailable.')
    if (digest !== header.configuration_digest)
      throw new Error('Backend settings changed. Reload them before saving.')
    assertConfiguration(configuration, header.configuration_schema)
    const profile = workflowProfile(header, configuration)
    const next = await describeBrowserProfile(profile)
    acceptRegistry(next)
    browserProfile = profile
  },
  saveBrowserDocument(network: WorkflowDocument, includeProfile: boolean) {
    const saved = workflowService.saveDocument(network)
    const header = registry?.__backend
    if (!includeProfile) delete saved.backend_configuration
    else if (browserProfile)
      saved.backend_configuration = portableProfile(browserProfile)
    else if (header?.workflow_configuration && header.configuration)
      saved.backend_configuration = portableProfile(
        workflowProfile(header, $state.snapshot(header.configuration))
      )
    return saved
  },
  saveDocument(network: WorkflowDocument) {
    const source = network[editorSource]
    const live =
      registry ?? (source ? bundledEditorRegistry() : editorRegistry())
    const definitions = source ? editorDefinitions(source, live) : live
    assertWorkflowConfigurations(network.workflow.nodes, definitions)
    // Saved signatures can include nested metadata from the reactive registry.
    return JSON.parse(
      JSON.stringify({
        ...saveWorkflow(network, definitions),
        ...(browserProfile && { backend_configuration: browserProfile }),
      })
    ) as SavedWorkflow
  },
  openDocument(document: WireWorkflow) {
    if (!('registries' in document)) {
      assertWorkflowConfigurations(
        document.workflow.nodes,
        registry ?? editorRegistry()
      )
      if (openSource) setServiceRegistry(registry ?? bundledEditorRegistry())
      openSource = undefined
      return document
    }
    const definitions = editorDefinitions(
      document,
      registry ?? bundledEditorRegistry()
    )
    const { network } = openWorkflow(document, definitions, true)
    assertWorkflowConfigurations(network.workflow.nodes, definitions)
    setServiceRegistry(definitions)
    openSource = document
    return { ...network, [editorSource]: document }
  },
  applyDesktopDocument(document: SavedWorkflow) {
    const definitions = editorDefinitions(
      document,
      registry ?? bundledEditorRegistry()
    )
    const { network } = openWorkflow(document, definitions, true)
    assertWorkflowConfigurations(network.workflow.nodes, definitions)
    const nodes = nodesFromProtocolToFlow(
      network.workflow.nodes,
      (type) => definitions[type] as StandardNodeDefinition
    )
    const edges = edgesFromProtocolToFlow(network.workflow.edges)
    graphHistoryState.checkpoint()
    setServiceRegistry(definitions)
    openSource = document
    setNodes(nodes)
    setEdges(edges)
    updateLastNodeId()
    rememberWorkflowMetadata({
      ...network,
      [editorSource]: document,
    } as Network)
  },
  async desktopExchange(request: ExecutionRequest): Promise<ExecutionReply> {
    if (request.operation === 'configure')
      assertConfiguration(
        request.configuration,
        registry?.__backend.configuration_schema
      )
    const reply = await window.electron.workflow.exchange(request)
    if ('result' in reply) {
      if (reply.operation === 'describe' || reply.operation === 'configure')
        acceptRegistry(reply.result)
      switch (reply.operation) {
        case 'submit':
        case 'status':
        case 'cancel':
        case 'pause':
        case 'resume':
        case 'replay':
          record(reply.result)
          break
      }
    }
    return reply
  },
  get paletteLoading() {
    return paletteLoading
  },
  get enabled() {
    return enabled
  },
  get runs() {
    return Object.values(runs).reverse()
  },
  getRun(runId: string) {
    return runs[runId]
  },
  isRunPending(runId: string) {
    const state = runs[runId]?.state
    return (
      !unavailableStatus[runId] &&
      workflowService.operations.includes('status') &&
      (state === 'queued' || state === 'running')
    )
  },
  get operations() {
    return registry?.__backend.operations ?? []
  },

  get archive() {
    const header = registry?.__backend
    return header?.workflow_locations?.length
      ? {
          configuration_digest: header.configuration_digest,
          locations: $state.snapshot(header.workflow_locations),
        }
      : undefined
  },

  async listWorkflows(location_id: string, configuration_digest: string) {
    const reply = await exchange({
      operation: 'list_workflows',
      location_id,
      configuration_digest,
    })
    if (reply.operation !== 'list_workflows')
      throw new Error('Expected the workflow list')
    return reply.result.entries
  },

  async readWorkflow(
    location_id: string,
    configuration_digest: string,
    workflow_name: string
  ) {
    const reply = await exchange({
      operation: 'read_workflow',
      location_id,
      configuration_digest,
      workflow_name,
    })
    if (reply.operation !== 'read_workflow')
      throw new Error('Expected the stored workflow')
    return {
      source: {
        location_id,
        configuration_digest,
        name: reply.result.name,
        revision: reply.result.revision,
      },
      network: await migrateGraph(reply.result.network),
    }
  },

  async writeWorkflow(
    location_id: string,
    configuration_digest: string,
    workflow_name: string,
    network: WorkflowDocument,
    expected_revision: string | null
  ): Promise<WorkflowSource> {
    const reply = await exchange({
      operation: 'write_workflow',
      location_id,
      configuration_digest,
      workflow_name,
      network: workflowService.saveDocument(network),
      expected_revision,
    })
    if (reply.operation !== 'write_workflow')
      throw new Error('Expected the saved workflow reference')
    return { ...reply.result, location_id, configuration_digest }
  },

  async resolveFiles(target_type: string, connections: FileConnections) {
    if (!registry?.__backend.operations?.includes('resolve_files')) return
    const request = {
      operation: 'resolve_files' as const,
      target_type,
      connections,
      configuration_digest: registry.__backend.configuration_digest,
    }
    const key = JSON.stringify([registry.__backend.id, request])
    const pending = pendingFileRequests.get(key)
    if (pending) return pending
    const response = exchange(request)
      .then((reply) => {
        if (reply.operation !== 'resolve_files')
          throw new Error('Expected connected file information')
        return reply.result
      })
      .finally(() => pendingFileRequests.delete(key))
    pendingFileRequests.set(key, response)
    return response
  },

  async readParameters(target_type: string, resource_id: string) {
    if (!registry)
      throw new Error('Sync a backend that supports parameters before editing')
    const source = {
      target_type,
      resource_id,
      configuration_digest: registry.__backend.configuration_digest,
    }
    const reply = await exchange({
      operation: 'read_parameters',
      ...source,
    })
    if (reply.operation !== 'read_parameters')
      throw new Error('Expected a parameter tree')
    return { source, ...reply.result }
  },

  async writeParameters(
    source: ParameterSource,
    reference: ParameterRevision,
    parameters: ParameterTree
  ) {
    const reply = await exchange({
      operation: 'write_parameters',
      ...source,
      parameters,
      expected_revision: reference.revision,
    })
    if (reply.operation !== 'write_parameters')
      throw new Error('Expected the saved parameter revision')
    return reply.result
  },

  async initialize(): Promise<() => void> {
    const bridge = window.electron?.workflow
    if (!bridge) return watchBrowserRuns()
    enabled = await bridge.enabled()
    if (enabled) setServiceRegistry({})
    const unsubscribe = bridge.subscribe((reply, runId) => {
      if ('error' in reply) {
        unavailableStatus[runId] = true
        showError(new WorkflowRequestError(reply.error))
      } else if (reply.operation === 'status') {
        record(reply.result)
      }
    })
    if (enabled) {
      paletteLoading = true
      const nodes: Record<string, unknown> = {}
      const stopProgress = bridge.subscribeRegistryProgress?.((batch) => {
        if (!paletteLoading || registry) return
        Object.assign(nodes, batch.nodes)
        setServiceRegistry(
          canvasRegistry({ ...nodes, __backend: batch.backend })
        )
      })
      try {
        await workflowService.refreshRegistry()
      } catch (error) {
        if (!registry) setServiceRegistry({})
        showError(error)
      } finally {
        paletteLoading = false
        stopProgress?.()
      }
    }
    return unsubscribe
  },

  async useBrowserBackend(transport: BrowserExchange) {
    const reply = await transport({
      version: executionVersion,
      operation: 'describe',
    })
    if ('error' in reply) throw new WorkflowRequestError(reply.error)
    if (reply.operation !== 'describe')
      throw new Error('Expected the backend registry')
    const header = reply.result?.__backend
    if (
      typeof header?.id !== 'string' ||
      typeof header.configuration_digest !== 'string' ||
      typeof header.registry_digest !== 'string' ||
      !Array.isArray(header.operations)
    )
      throw new Error('Expected a Coral v1 registry.')
    workflowService.adoptBackend(reply.result, true)
    browserExchange = transport
  },

  adoptBackend(document: RegistryDocument | null, backendChanged: boolean) {
    const canvas = document ? canvasRegistry(document) : undefined
    if (backendChanged) {
      openSource = undefined
      browserProfile = undefined
      paletteLoading = false
      runs = {}
      unavailableStatus = {}
      canvasRunState.clear()
      parameterNodeEditorState.close()
      currentProjectState.clear()
      setNodes([])
      setEdges([])
      updateLastNodeId()
      graphStackState.reset()
    }
    enabled = document !== null
    if (document) acceptRegistry(document, canvas)
    else if (backendChanged) {
      registry = undefined
      setServiceRegistry({})
    }
  },

  async refreshRegistry() {
    const reply = await exchange({ operation: 'describe' })
    if (reply.operation !== 'describe')
      throw new Error('Expected the backend registry')
    acceptRegistry(reply.result)
  },

  getConfiguration() {
    const backend = registry?.__backend
    if (
      !backend?.configuration_digest ||
      !backend.configuration ||
      !backend.operations?.includes('configure')
    )
      return
    return {
      parameters: $state.snapshot(backend.configuration),
      schema: $state.snapshot(backend.configuration_schema),
      digest: backend.configuration_digest,
    }
  },

  getConfigurationSectionRenames() {
    const rules = registry?.__backend.configuration_section_renames
    return rules ? $state.snapshot(rules) : []
  },

  async configure(
    configuration: ParameterTree,
    configuration_digest: string,
    target?: SettingsTarget
  ) {
    assertConfiguration(configuration, registry?.__backend.configuration_schema)
    const reply = await exchange(
      {
        operation: 'configure',
        configuration,
        configuration_digest,
      },
      target
    )
    if (reply.operation !== 'configure')
      throw new Error('Expected the updated backend registry')
    acceptRegistry(reply.result)
  },

  async openGraph(): Promise<{
    network: WorkflowDocument
    source: LocalWorkflowSource
  } | null> {
    const opened = await window.electron.workflow.openWorkflow()
    if (opened === null) return null
    return {
      network: await migrateGraph(JSON.parse(opened.content)),
      source: opened.source,
    }
  },

  async validate(network: WorkflowDocument): Promise<ValidationResult> {
    const reply = await graphRequest('validate', network)
    if (reply.operation !== 'validate')
      throw new Error('Expected the validation result')
    return reply.result
  },

  async submit(
    network: WorkflowDocument,
    consent?: string
  ): Promise<RunStatus> {
    const transport = browserExchange
    const reply = await graphRequest('submit', network, consent)
    if (transport !== browserExchange)
      throw new Error('The browser backend changed.')
    if (reply.operation !== 'submit')
      throw new Error('Expected the submitted run')
    return record(reply.result)
  },

  async reconnect(
    run_id: string,
    network: WorkflowDocument
  ): Promise<RunStatus> {
    const reply = await exchange({
      operation: 'status',
      run_id,
      network: workflowService.saveDocument(network),
    })
    if (reply.operation !== 'status') throw new Error('Expected the run status')
    return record(reply.result)
  },

  async updateRun(
    operation: 'cancel' | 'pause' | 'resume' | 'replay',
    run_id: string
  ): Promise<RunStatus> {
    const reply = await exchange({ operation, run_id })
    if (reply.operation !== operation)
      throw new Error('Expected the run status')
    return record(reply.result)
  },

  async outputs(run_id: string, quiet = false) {
    const reply = await exchange(
      { operation: 'outputs', run_id },
      undefined,
      quiet
    )
    if (reply.operation !== 'outputs')
      throw new Error('Expected the run outputs')
    return Object.entries(reply.result.outputs).map(([key, files]) => ({
      key,
      files,
      path: reply.result.node_paths?.[key],
    }))
  },

  async downloadArtifact(
    run_id: string,
    source: RunArtifactSource,
    artifact_revision?: string
  ) {
    const bridge = window.electron?.workflow
    if (bridge) {
      return bridge.downloadArtifact({
        version: executionVersion,
        operation: 'artifact',
        run_id,
        ...copyRunArtifactSource(source),
        offset: 0,
        artifact_revision,
      })
    }
    const { chunks } = await workflowService.artifactBytes(
      run_id,
      source,
      artifact_revision,
      new AbortController().signal
    )
    downloadBrowserFile(
      new Blob(chunks, { type: 'application/octet-stream' }),
      source.name
    )
  },

  async artifactBytes(
    run_id: string,
    source: RunArtifactSource,
    initialRevision: string | undefined,
    signal: AbortSignal,
    prefixBytes?: number
  ) {
    const selector = copyRunArtifactSource(source)
    const chunks: ArrayBuffer[] = []
    let offset: number | null = 0
    let revision = initialRevision
    while (offset !== null) {
      signal.throwIfAborted()
      const reply = await exchange({
        operation: 'artifact',
        run_id,
        ...selector,
        offset,
        artifact_revision: revision,
      })
      signal.throwIfAborted()
      if (reply.operation !== 'artifact')
        throw new Error('Expected artifact bytes')
      const chunk = reply.result
      if (revision && chunk.artifact_revision !== revision)
        throw new Error('Artifact revision changed')
      revision = chunk.artifact_revision
      const bytes = Uint8Array.from(atob(chunk.data), (character) =>
        character.charCodeAt(0)
      )
      if (
        chunk.next_offset !== null &&
        (chunk.next_offset !== offset + bytes.length || !bytes.length)
      )
        throw new Error('Invalid artifact continuation')
      if (prefixBytes !== undefined && offset + bytes.length >= prefixBytes) {
        const remaining = prefixBytes - offset
        chunks.push(bytes.slice(0, remaining).buffer)
        const truncated = bytes.length > remaining || chunk.next_offset !== null
        return { revision, chunks, truncated }
      }
      if (offset + bytes.length > 32 * 1024 * 1024)
        throw new Error('Preview exceeds 32 MiB')
      chunks.push(bytes.buffer)
      offset = chunk.next_offset
    }
    if (!revision) throw new Error('Missing artifact revision')
    return { revision, chunks, truncated: false }
  },

  async followRun(run_id: string) {
    const transport = browserExchange
    const reply = await exchange({ operation: 'status', run_id })
    if (transport !== browserExchange)
      throw new Error('The browser backend changed.')
    if (reply.operation !== 'status') throw new Error('Expected the run status')
    return record(reply.result)
  },

  async refreshRuns(): Promise<void> {
    await canvasActivityState.track('Refreshing runs', async () => {
      await Promise.all(Object.keys(runs).map(workflowService.followRun))
    })
  },

  async logs(run_id: string, cursor?: string) {
    const reply = await exchange({
      operation: 'logs',
      run_id,
      ...(cursor && { cursor }),
    })
    if (reply.operation !== 'logs') throw new Error('Expected the run logs')
    const { logs, node_paths, next_cursor } = reply.result
    return {
      text: Object.entries(logs)
        .map(([key, log]) => `${node_paths?.[key]?.join(' → ') ?? key}\n${log}`)
        .join('\n'),
      cursor: next_cursor,
    }
  },
}

/** Show an operation that still belongs to the previous execution path.
 * @param message - The responsibility that needs a contract-backed implementation.
 */
export function obsolete(message: string): void {
  toastState.add({ message: `[TODO] ${message}`, type: 'warning' })
}

// ── Private helpers ──

async function describeBrowserProfile(profile?: BackendSettingsDocument) {
  const transport = browserExchange
  if (!transport || (profile && !workflowService.workflowProfileAvailable))
    throw new Error('The active backend does not support workflow profiles.')
  const reply = await transport(
    { version: executionVersion, operation: 'describe' },
    profile
  )
  if (transport !== browserExchange)
    throw new Error('The browser backend changed.')
  if ('error' in reply) throw new WorkflowRequestError(reply.error)
  if (reply.operation !== 'describe')
    throw new Error('Expected the backend registry')
  return reply.result
}

function acceptRegistry(
  document: RegistryDocument,
  canvas = canvasRegistry(document)
) {
  if (
    registry &&
    (registry.__backend.id !== document.__backend.id ||
      registry.__backend.configuration_digest !==
        document.__backend.configuration_digest)
  ) {
    runs = {}
    unavailableStatus = {}
    canvasRunState.clear()
  }
  registry = canvas
  const skipped = setServiceRegistry(
    openSource ? editorDefinitions(openSource, canvas) : canvas
  )
  showUnavailableTargets(canvas)
  if (skipped.length)
    toastState.add({
      message: `Skipped ${skipped.length} invalid registry entries`,
      type: 'warning',
    })
}

function showUnavailableTargets(
  document: RegistryDocument,
  path: string[] = []
) {
  for (const [target, reason] of Object.entries(
    document.__backend?.unavailable_targets ?? {}
  ))
    toastState.add({
      message: `Discovery skipped ${[...path, target].join(' / ')}: ${reason}`,
      type: 'warning',
    })
  for (const [type, definition] of Object.entries(document)) {
    const child = (definition as { value?: { registry?: RegistryDocument } })
      .value?.registry
    if (child) showUnavailableTargets(child, [...path, type])
  }
}

function assertWorkflowConfigurations(
  nodes: LeanNodes,
  definitions: Record<string, unknown>,
  path: string[] = []
) {
  for (const [id, node] of Object.entries(nodes)) {
    const location = [...path, node.name ?? id]
    const definition = definitions[node.type] as
      | (Pick<
          StandardNodeDefinition,
          'configuration' | 'configuration_schema'
        > & {
          value?: { registry?: Record<string, unknown> }
        })
      | undefined
    if (definition?.configuration_schema !== undefined)
      try {
        assertConfiguration(
          inheritedParameters(
            definition.configuration ?? {},
            node.configuration ?? {}
          ),
          definition.configuration_schema
        )
      } catch (error) {
        throw new Error(
          `${location.join(' / ')}: ${error instanceof Error ? error.message : String(error)}`
        )
      }
    if (isSubGraphNodeDefinition(node))
      assertWorkflowConfigurations(
        node.value.workflow.nodes,
        definition?.value?.registry ?? definitions,
        location
      )
  }
}

async function migrateGraph(document: WireWorkflow): Promise<WorkflowDocument> {
  if ('registries' in document) return workflowService.openDocument(document)
  if (!workflowService.operations.includes('migrate'))
    return workflowService.openDocument(document)
  const reply = await exchange({ operation: 'migrate', document })
  if (reply.operation !== 'migrate')
    throw new Error('Expected a workflow document')
  return workflowService.openDocument(reply.result.network)
}

async function graphRequest(
  operation: 'validate' | 'submit',
  network: WorkflowDocument,
  consent?: string
) {
  if (!registry)
    throw new Error(
      'Select a backend that supports workflow validation or execution'
    )
  const { configuration_digest, registry_digest } = registry.__backend
  const saved = workflowService.saveDocument(network)
  const args = { network: saved, configuration_digest, registry_digest }
  if (operation === 'validate') return exchange({ operation, ...args })
  const transport = browserExchange
  const attempt = await pendingSubmit(registry.__backend.id, args, consent)
  if (transport !== browserExchange)
    throw new Error('The browser backend changed.')
  try {
    const reply = await exchange({
      operation,
      ...args,
      ...(attempt.consent && { accept_partial: attempt.consent }),
      request_key: attempt.key,
    })
    attempt.acknowledge()
    return reply
  } catch (error) {
    if (
      error instanceof WorkflowRequestError &&
      error.diagnostic.code !== 'backend_unavailable'
    )
      attempt.acknowledge()
    throw error
  }
}

async function exchange(
  request: Request,
  target?: SettingsTarget,
  quiet = false
): Promise<Extract<ExecutionReply, { result: unknown }>> {
  const send = async () => {
    const transport = browserExchange
    const message = { ...request, version: executionVersion }
    const reply = transport
      ? await transport(message, browserProfile)
      : await window.electron.workflow.exchange(message, target)
    if (transport !== browserExchange)
      throw new Error('The browser backend changed.')
    if ('error' in reply) throw new WorkflowRequestError(reply.error)
    return reply
  }
  const label = activityLabels[request.operation]
  return label && !quiet ? canvasActivityState.track(label, send) : send()
}

function watchBrowserRuns() {
  let active = true
  let timer = setTimeout(poll, 1000)

  async function poll() {
    const transport = browserExchange
    if (transport) {
      const pending = Object.values(runs).filter(({ run_id }) =>
        workflowService.isRunPending(run_id)
      )
      await Promise.all(
        pending.map(async ({ run_id, revision }) => {
          try {
            await workflowService.followRun(run_id)
          } catch (error) {
            if (
              active &&
              transport === browserExchange &&
              runs[run_id]?.revision === revision &&
              workflowService.isRunPending(run_id)
            ) {
              unavailableStatus[run_id] = true
              showError(error)
            }
          }
        })
      )
    }
    if (active) timer = setTimeout(poll, 1000)
  }

  return () => {
    active = false
    clearTimeout(timer)
  }
}

function record(run: RunStatus): RunStatus {
  const previous = runs[run.run_id]
  delete unavailableStatus[run.run_id]
  if (
    previous &&
    (run.revision <= previous.revision ||
      (['succeeded', 'failed', 'cancelled'].includes(previous.state) &&
        run.state !== previous.state))
  ) {
    return previous
  }
  runs[run.run_id] = run
  return run
}

function showError(error: unknown) {
  toastState.add({
    message: error instanceof Error ? error.message : String(error),
    type: 'error',
  })
}
