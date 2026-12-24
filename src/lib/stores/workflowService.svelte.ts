import { workflowProgramsSchema } from '../demo/workflowPrograms'
import { carryRunOverrides } from '../dashboard/runOverrides'
import { requireSettingsTarget } from '../../../protocol/workflowResponse'
import { localPythonUrl } from '../../../protocol/workflowHttp'
import { pendingSubmit } from './pendingSubmit'
import { linkedWorkflows } from './linkedWorkflows.svelte'
import { snapshotRootWorkflow } from './graphNavigation.svelte'
import {
  asLinkedDocument,
  compactWorkflow,
  hasWorkflowLinks,
} from '../../../protocol/linkedWorkflows'
import { chooseAction, confirmAction } from './confirmation.svelte'
import {
  browserFileWriter,
  downloadBrowserFile,
} from '../utils/downloadBrowserFile'
import { assertConfiguration } from '../parameters/configurationSchema'
import { inheritedParameters } from '../parameters/configurationPreview'
import { canvasRegistry } from '../../../protocol/registry.mjs'
import {
  assertCurrentPortFormat,
  editorDefinitions,
  editorScopes,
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
import {
  graphHistoryState,
  graphStackState,
  type GraphContext,
} from './graphStack.svelte'
import { setEdges, setNodes, updateLastNodeId } from './nodes.svelte'
import { parameterNodeEditorState } from './parameterNodeEditor.svelte'
import { canvasActivityState } from './canvasActivity.svelte'
import { canvasRunState } from './canvasRun.svelte'
import {
  edgesFromProtocolToFlow,
  nodesFromProtocolToFlow,
  rememberWorkflowMetadata,
  validateGraphData,
} from '../graph/graphParser'
import { dashboardKey, parseDashboards } from '../dashboard/model'
import {
  dashboardReferenceDiagnostics,
  newDashboardReferenceError,
} from '../dashboard/references'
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
import {
  BrowserHttpError,
  type BrowserExchange,
} from '../demo/browserTransport'
import {
  copyRunArtifactSource,
  executionVersion,
  WorkflowRequestError,
  type BackendAssociation,
  type LocalWorkflowTarget,
  type SavedWorkflowOrigin,
  type WorkflowProfile,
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

type WorkflowRunArguments = Pick<
  Extract<Request, { operation: 'submit' }>,
  'network' | 'configuration_digest' | 'registry_digest'
>

export type PreparedDashboardRun = {
  session: number
  backend: string
  args: WorkflowRunArguments & { network: SavedWorkflow }
}

const activityLabels: Partial<Record<Request['operation'], string>> = {
  validate: 'Validating workflow',
  submit: 'Submitting workflow',
  pause: 'Pausing run',
  resume: 'Resuming run',
  cancel: 'Cancelling run',
  replay: 'Replaying run',
  export_run_bash: 'Exporting replay script',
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
let association = $state.raw<BackendAssociation>()
let attachedProfile: WorkflowProfile | undefined
let profileBlocked = $state(false)
let paletteLoading = $state(false)
let registry = $state<RegistryDocument>()
let runs = $state<Record<string, RunStatus>>({})
let unavailableStatus = $state<Record<string, true>>({})
let browserExchange = $state.raw<BrowserExchange>()
// A different endpoint may publish exactly the same identity and digests.
let backendSession = 0
let selectionAttempt = 0
let documentAttempt = 0

function requireDocument(attempt: number) {
  if (attempt !== documentAttempt)
    throw new Error('The active workflow changed.')
}

function requireSession(session: number) {
  if (session !== backendSession) throw new Error('The active backend changed.')
}

let browserProfile = $state<BackendSettingsDocument>()

function programDraftRevision() {
  // Local to the editor. Never sent as a backend configuration digest.
  return String(backendSession) + '/' + documentAttempt
}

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

function parameterBackend(context = graphStackState.getTopContext()) {
  if (browserExchange && profileBlocked)
    return { header: undefined, profile: undefined }
  const linked = context?.linkedBackend
  if (linked && 'error' in linked) throw new Error(linked.error)
  return {
    header: (linked?.registry ?? registry)?.__backend,
    profile: linked && $state.snapshot(linked.document),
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
  // Reserve the import before FileReader starts, so a slow file cannot win.
  beginBrowserImport() {
    return ++documentAttempt
  },
  async openBrowserDocument(
    document: WireWorkflow,
    attempt = ++documentAttempt,
    signal?: AbortSignal,
    mode: 'activate' | 'import' | 'inspect' = 'activate'
  ) {
    signal?.throwIfAborted()
    requireDocument(attempt)
    assertCurrentPortFormat(document)
    const profile =
      'registries' in document ? document.backend_configuration : undefined
    const revision = graphHistoryState.revision
    const generation = graphStackState.generation
    const inspect =
      mode === 'inspect' || (mode === 'import' && Boolean(profile))
    // Discovery can launch registration commands. Check the saved signatures
    // and graph locally before even asking the backend to describe a profile.
    if (inspect && !('registries' in document))
      throw new Error('Offline inspection requires a saved v1 workflow.')
    if ('registries' in document && (inspect || profile)) {
      const { checkBrowserDocument } = await import('../demo/browserResponse')
      signal?.throwIfAborted()
      requireDocument(attempt)
      checkBrowserDocument(document)
      const decoded = decodeDocument(document)
      if (inspect) {
        openSource = document
        browserProfile = undefined
        profileBlocked = true
        clearRunSession()
        setServiceRegistry(decoded.definitions ?? bundledEditorRegistry())
        return decoded.network
      }
    }
    if (profile && 'path' in profile)
      throw new Error(
        'Export the workflow with its embedded backend configuration before opening it in the browser.'
      )
    if (
      'registries' in document &&
      hasWorkflowLinks(asLinkedDocument(document).workflow)
    )
      throw new Error(
        'Embed linked workflows before opening them in the browser.'
      )
    if (!profile && !browserProfile && !profileBlocked)
      return workflowService.openDocument(document)

    const next = await describeBrowserProfile(profile)
    if (
      profileBlocked &&
      (revision !== graphHistoryState.revision ||
        generation !== graphStackState.generation)
    )
      throw new Error('The active workflow changed.')
    signal?.throwIfAborted()
    requireDocument(attempt)
    const canvas = canvasRegistry(next)
    // Decode before committing the new profile. Failed imports must keep the
    // old palette, run list and dashboard selection intact.
    const decoded = decodeDocument(document, canvas)
    openSource = 'registries' in document ? document : undefined
    // Bridges without configure must return an empty digest for every profile.
    acceptRegistry(
      next,
      canvas,
      JSON.stringify(profile) !== JSON.stringify(browserProfile)
    )
    browserProfile = profile
    profileBlocked = false
    return decoded.network
  },
  async saveBrowserProfile(
    network: WorkflowDocument,
    { configuration, digest }: { configuration: ParameterTree; digest: string },
    filename: string
  ) {
    const attempt = documentAttempt
    const generation = graphStackState.generation
    const revision = graphHistoryState.revision
    const session = backendSession
    const header = registry?.__backend
    if (profileBlocked || !workflowService.workflowProfileAvailable || !header)
      throw new Error('Workflow profiles are unavailable.')
    function checkCurrent() {
      requireSession(session)
      requireDocument(attempt)
      if (
        generation !== graphStackState.generation ||
        revision !== graphHistoryState.revision
      )
        throw new Error('The active workflow changed. Reopen backend settings.')
      if (
        digest !==
        (workflowService.workflowProgramsAvailable
          ? programDraftRevision()
          : registry?.__backend.configuration_digest)
      )
        throw new Error('Backend settings changed. Reload them before saving.')
    }
    checkCurrent()
    if (workflowService.workflowProgramsAvailable) {
      assertConfiguration(configuration, workflowProgramsSchema)
      const profile = workflowProfile(header, {
        ...$state.snapshot(browserProfile?.configuration),
        ...configuration,
      })
      const next = await describeBrowserProfile(profile)
      checkCurrent()
      const canvas = canvasRegistry(next)
      workflowService.saveDocument(network, canvas)
      acceptRegistry(next, canvas, true)
      browserProfile = profile
      return true
    }
    assertConfiguration(configuration, header.configuration_schema)
    const profile = workflowProfile(header, configuration)
    const writer = await browserFileWriter(filename)
    if (writer === null) return false
    try {
      checkCurrent()
      const next = await describeBrowserProfile(profile)
      checkCurrent()
      // Serialize against the proposed registry without invalidating the
      // current runs if validation, writing or committing the file fails.
      const canvas = canvasRegistry(next)
      const saved = workflowService.saveDocument(network, canvas)
      saved.backend_configuration = portableProfile(profile)
      const blob = new Blob([JSON.stringify(saved, null, 2)], {
        type: 'application/json',
      })
      if (writer) {
        await writer.write(blob)
        checkCurrent()
        await writer.close()
        checkCurrent()
      } else downloadBrowserFile(blob, filename)
      acceptRegistry(next, canvas)
      browserProfile = profile
      return true
    } catch (error) {
      await writer?.abort().catch(() => undefined)
      throw error
    }
  },
  saveBrowserDocument(network: WorkflowDocument, includeProfile: boolean) {
    const saved = workflowService.saveDocument(network)
    if (profileBlocked) {
      if (includeProfile && openSource?.backend_configuration)
        saved.backend_configuration = structuredClone(
          openSource.backend_configuration
        )
      else delete saved.backend_configuration
      return saved
    }
    const header = registry?.__backend
    if (!includeProfile) delete saved.backend_configuration
    else if (browserProfile) {
      // A permissions-only bridge has no installation catalog to reconstruct
      // the program paths. Keep only the profile the user supplied.
      saved.backend_configuration = header?.operations?.includes('configure')
        ? portableProfile(browserProfile)
        : $state.snapshot(browserProfile)
    } else if (header?.workflow_configuration && header.configuration)
      saved.backend_configuration = portableProfile(
        workflowProfile(header, $state.snapshot(header.configuration))
      )
    return saved
  },
  saveDocument(
    network: WorkflowDocument,
    selected = browserExchange && profileBlocked ? undefined : registry
  ) {
    const source = network[editorSource]
    const live =
      selected ?? (source ? bundledEditorRegistry() : editorRegistry())
    const definitions = source ? editorDefinitions(source, live) : live
    assertWorkflowConfigurations(network.workflow.nodes, definitions)
    // Saved signatures can include nested metadata from the reactive registry.
    return JSON.parse(
      JSON.stringify({
        ...saveWorkflow(network, definitions),
        ...((browserProfile ?? association) && {
          backend_configuration: browserProfile ?? association,
        }),
      })
    ) as SavedWorkflow
  },
  async openSavedDocument(
    document: WireWorkflow,
    origin?: SavedWorkflowOrigin
  ) {
    assertCurrentPortFormat(document)
    await linkedWorkflows.sync()
    const saved =
      'registries' in document ? document.backend_configuration : undefined
    const base = origin?.kind === 'local' ? origin.source : undefined
    let selected: WorkflowProfile | undefined
    let blocked = false
    let useDesktop = false
    if (saved) {
      let locate = false
      for (;;) {
        let diagnostic = ''
        try {
          const candidate = await window.electron.workflow.inspectProfile(
            saved,
            base && { directory: base.directory, fileName: base.fileName },
            locate
          )
          if (
            candidate &&
            (!('digest' in saved) ||
              candidate.registry.__backend.configuration_digest ===
                saved.digest ||
              (await confirmAction({
                title: 'Backend profile changed',
                message:
                  'The current profile differs from the configuration saved with this workflow.',
                confirmText: 'Use updated profile',
                cancelText: 'Other options',
              })))
          ) {
            selected = candidate
            break
          }
          diagnostic = 'The saved backend profile was not selected.'
        } catch (error) {
          diagnostic = error instanceof Error ? error.message : String(error)
        }
        const choice = await chooseAction({
          title: 'Resolve workflow backend profile',
          message: diagnostic,
          confirmText: 'Locate profile',
          alternativeText: 'Open for inspection',
          cancelText: 'Other options',
        })
        if (choice === 'confirm') {
          locate = true
          continue
        }
        if (choice === 'alternative') {
          blocked = true
          break
        }
        useDesktop = await confirmAction({
          title: 'Use the desktop backend?',
          message:
            'Coral will check the workflow against the desktop backend before execution.',
          confirmText: 'Use desktop backend',
          cancelText: 'Cancel opening',
        })
        if (!useDesktop) throw new Error('Opening workflow cancelled.')
        break
      }
    }
    const previous = attachedProfile
    const previousBlocked = profileBlocked
    let updated = false
    try {
      if (saved || previous || previousBlocked) {
        const next = await window.electron.workflow.activateProfile(
          selected?.document,
          blocked
        )
        updated = true
        if (next) acceptRegistry(next)
      }
      if (
        'registries' in document &&
        hasWorkflowLinks(asLinkedDocument(document).workflow)
      ) {
        document = await window.electron.workflow.resolveLinks(
          document,
          base && { directory: base.directory, fileName: base.fileName }
        )
        workflowService.validateLinkedDocument(document)
      }
      const network = await migrateGraph(document)
      if (useDesktop && saved) {
        const { id, plugin, version, plugins } = saved.backend
        const effective = registry?.__backend
        if (
          !effective ||
          id !== effective.id ||
          plugin !== effective.plugin ||
          (version !== undefined && version !== effective.version) ||
          plugins?.some(
            (required) =>
              !effective.plugins?.some(
                (candidate) =>
                  candidate.id === required.id &&
                  (required.version === undefined ||
                    candidate.version === required.version)
              )
          )
        )
          throw new Error(
            'The desktop backend does not match the workflow profile identity.'
          )
      }
      association = useDesktop
        ? undefined
        : selected && saved && 'path' in saved
          ? {
              ...saved,
              digest: selected.registry.__backend.configuration_digest,
            }
          : saved
      attachedProfile = selected
      profileBlocked = blocked
      return network
    } catch (error) {
      if (updated) {
        const next = await window.electron.workflow.activateProfile(
          previous?.document,
          previousBlocked
        )
        if (next) acceptRegistry(next)
      }
      throw error
    }
  },

  get unresolvedWorkflowProfile() {
    return profileBlocked
  },

  get canWriteWorkflowProfile() {
    return (
      !profileBlocked &&
      !graphStackState.canGoBack &&
      !parameterNodeEditorState.isOpen
    )
  },

  get configurable() {
    return Boolean(
      registry?.__backend.configuration && this.operations.includes('configure')
    )
  },

  get inspectingWorkflow() {
    return Boolean(browserExchange && profileBlocked)
  },

  get workflowProgramsAvailable() {
    const header = registry?.__backend
    return Boolean(
      browserExchange &&
        !profileBlocked &&
        !browserProfile?.portable &&
        header?.id === 'orchestrator' &&
        header.workflow_configuration &&
        !header.operations?.includes('configure')
    )
  },

  get workflowProfileAvailable() {
    return Boolean(registry?.__backend.workflow_configuration)
  },

  backendSavePlan(copy: boolean, archive: boolean, include?: boolean) {
    const reference =
      attachedProfile?.file || (association && 'path' in association)
    const source = reference ? 'file' : association ? 'workflow' : 'desktop'
    if (!copy) {
      if (!archive && reference) return { source, inclusion: 'reference' }
      return { source, inclusion: association ? 'embedded' : 'omitted' }
    }
    if (include === false) return { source, inclusion: 'omitted' }
    if (profileBlocked) return { source, inclusion: 'unresolved' }
    if (include === undefined && source === 'workflow')
      return { source, inclusion: 'embedded', preserve: true }
    const available =
      attachedProfile ||
      (registry?.__backend.workflow_configuration &&
        registry.__backend.configuration)
    if (!available && include)
      throw new Error('The active backend does not provide a workflow profile.')
    if (include) return { source, inclusion: 'embedded' }
    return { source, inclusion: available ? 'choice_required' : 'omitted' }
  },

  async saveLocalDocument(
    network: WorkflowDocument,
    target: LocalWorkflowTarget,
    retainLinks = true
  ) {
    const document = workflowService.saveDocument(network)
    if (attachedProfile?.file) {
      document.backend_configuration = {
        path: await window.electron.workflow.relativeFile(
          target,
          attachedProfile.file
        ),
        backend: attachedProfile.document.backend,
        digest: attachedProfile.registry.__backend.configuration_digest,
      }
    }
    return retainLinks ? linkedWorkflows.forSave(document, target) : document
  },

  savePortableDocument(
    network: WorkflowDocument,
    includeProfile: boolean | 'preserve'
  ) {
    const document = asLinkedDocument(workflowService.saveDocument(network))
    document.workflow = compactWorkflow(document.workflow, () => undefined)
    if (includeProfile === 'preserve') {
      if (
        !document.backend_configuration ||
        'path' in document.backend_configuration
      )
        throw new Error('The embedded profile changed. Preview the save again.')
      return document
    }
    if (!includeProfile) {
      delete document.backend_configuration
      return document
    }
    if (attachedProfile)
      document.backend_configuration = portableProfile(attachedProfile.document)
    else if (
      !profileBlocked &&
      registry?.__backend.workflow_configuration &&
      registry.__backend.configuration
    ) {
      const { id, plugin, version, plugins } = $state.snapshot(
        registry.__backend
      )
      const configuration = $state.snapshot(registry.__backend.configuration)
      document.backend_configuration = portableProfile({
        backend: {
          id,
          ...(plugin && { plugin }),
          ...(version && { version }),
          ...(plugins && { plugins }),
        },
        configuration,
      })
    } else if (profileBlocked)
      throw new Error(
        'Resolve the workflow profile before exporting a self-contained workflow.'
      )
    return document
  },

  openDocument(document: WireWorkflow) {
    assertCurrentPortFormat(document)
    const { network, definitions } = decodeDocument(document, registry)
    if (definitions || openSource)
      setServiceRegistry(definitions ?? registry ?? bundledEditorRegistry())
    openSource = 'registries' in document ? document : undefined
    return network
  },
  validateLinkedDocument(document: SavedWorkflow) {
    const definitions = editorDefinitions(
      document,
      registry ?? bundledEditorRegistry()
    )
    const { network } = openWorkflow(document, definitions, true)
    assertWorkflowConfigurations(network.workflow.nodes, definitions)
    // Parent wiring is checked against the new groups before replacing the canvas.
    validateLinkedNetwork(network, definitions)
    return network
  },

  applyDesktopDocument(document: SavedWorkflow, checkpoint = true) {
    const definitions = editorDefinitions(
      document,
      registry ?? bundledEditorRegistry()
    )
    const { network } = openWorkflow(document, definitions, true)
    assertWorkflowConfigurations(network.workflow.nodes, definitions)
    if (checkpoint) {
      const layout = parseDashboards(network.extensions?.[dashboardKey])
      if (layout) {
        const diagnostics = dashboardReferenceDiagnostics(
          layout,
          network,
          (type) => definitions[type] as StandardNodeDefinition | undefined
        )
        if (diagnostics.some(({ severity }) => severity === 'error')) {
          const before = snapshotRootWorkflow()
          const previous = parseDashboards(before.extensions?.[dashboardKey])
          const priorRegistry: Record<string, unknown> = editorRegistry()
          const issue = newDashboardReferenceError(
            diagnostics,
            previous
              ? dashboardReferenceDiagnostics(
                  previous,
                  before,
                  (type) =>
                    priorRegistry[type] as StandardNodeDefinition | undefined
                )
              : []
          )
          if (issue) throw new Error(issue.message)
        }
      }
    }
    const nodes = nodesFromProtocolToFlow(
      network.workflow.nodes,
      (type) => definitions[type] as StandardNodeDefinition
    )
    const edges = edgesFromProtocolToFlow(network.workflow.edges, nodes)
    if (checkpoint) graphHistoryState.checkpoint()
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
  async configurationDestination() {
    const file = await window.electron.workflow.backendProfileFile()
    const workflow =
      workflowService.workflowProfileAvailable &&
      (association !== undefined || !file)
    return {
      destination: workflow
        ? ('active_workflow' as const)
        : ('backend_profile' as const),
      save_required: workflow,
      using_configuration_file: !workflow && Boolean(file),
    }
  },

  async desktopExchange(
    request: ExecutionRequest,
    checkCurrent?: () => void
  ): Promise<ExecutionReply> {
    requireActiveWorkflow()
    checkCurrent?.()
    if (request.operation === 'configure' && request.validate_only) {
      // A check cannot activate a workflow profile or replace the live registry.
      return window.electron.workflow.exchange(request)
    }
    if (request.operation === 'configure')
      assertConfiguration(
        request.configuration,
        registry?.__backend.configuration_schema
      )
    if (
      request.operation === 'configure' &&
      workflowService.workflowProfileAvailable
    ) {
      const generation = graphStackState.generation
      const activeAssociation = association
      const { save_required: saveToWorkflow } =
        await workflowService.configurationDestination()
      checkCurrent?.()
      if (
        generation !== graphStackState.generation ||
        activeAssociation !== association ||
        request.configuration_digest !== workflowService.configurationDigest
      )
        return {
          version: executionVersion,
          operation: 'configure',
          error: {
            code: 'stale_configuration',
            message:
              'The active workflow or backend settings changed. Refresh the configuration before editing.',
          },
        }
      if (saveToWorkflow) {
        if (!workflowService.canWriteWorkflowProfile)
          return {
            version: executionVersion,
            operation: 'configure',
            error: {
              code: 'workflow_profile_unavailable',
              message:
                'Open the root canvas with a resolved backend profile before editing its configuration.',
            },
          }
        const result = await workflowService.configure(
          request.configuration,
          request.configuration_digest,
          undefined,
          'workflow'
        )
        toastState.add({
          message:
            'Backend configuration updated. Save the workflow to keep it.',
          type: 'success',
        })
        return { version: executionVersion, operation: 'configure', result }
      }
    }
    const session = backendSession
    const reply = browserExchange
      ? await browserExchange(request, browserProfile)
      : await window.electron.workflow.exchange(request)
    requireSession(session)
    checkCurrent?.()
    if ('result' in reply) {
      if (
        (reply.operation === 'describe' || reply.operation === 'configure') &&
        '__backend' in reply.result
      )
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
  get features() {
    return registry?.__backend.features ?? []
  },
  get operations() {
    if (this.inspectingWorkflow) return []
    return registry?.__backend.operations ?? []
  },
  get parameterOperations() {
    const linked = graphStackState.getTopContext()?.linkedBackend
    return linked
      ? 'registry' in linked
        ? (linked.registry.__backend.operations ?? [])
        : []
      : this.operations
  },

  get archive() {
    if (this.inspectingWorkflow) return undefined
    const header = registry?.__backend
    return header?.workflow_locations?.length
      ? {
          configuration_digest: header.configuration_digest,
          locations: $state.snapshot(header.workflow_locations),
        }
      : undefined
  },

  get configurationDigest() {
    return registry?.__backend.configuration_digest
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
    workflow_name: string,
    signal?: AbortSignal
  ) {
    const attempt = browserExchange
      ? workflowService.beginBrowserImport()
      : undefined
    const reply = await exchange({
      operation: 'read_workflow',
      location_id,
      configuration_digest,
      workflow_name,
    })
    if (reply.operation !== 'read_workflow')
      throw new Error('Expected the stored workflow')
    signal?.throwIfAborted()
    const source = {
      location_id,
      configuration_digest,
      name: reply.result.name,
      revision: reply.result.revision,
    }
    const network = browserExchange
      ? await workflowService.openBrowserDocument(
          reply.result.network,
          attempt,
          signal,
          'import'
        )
      : await workflowService.openSavedDocument(reply.result.network, {
          kind: 'archive',
          source,
        })
    return { source, network }
  },

  async writeWorkflow(
    location_id: string,
    configuration_digest: string,
    workflow_name: string,
    network: WorkflowDocument,
    expected_revision: string | null
  ): Promise<WorkflowSource> {
    if (linkedWorkflows.hasLinks) {
      await linkedWorkflows.sync()
      network = { ...snapshotRootWorkflow(), extensions: network.extensions }
    }
    const reply = await exchange({
      operation: 'write_workflow',
      location_id,
      configuration_digest,
      workflow_name,
      network: browserExchange
        ? workflowService.saveBrowserDocument(network, true)
        : association || linkedWorkflows.hasLinks
          ? workflowService.savePortableDocument(network, Boolean(association))
          : workflowService.saveDocument(network),
      expected_revision,
    })
    if (reply.operation !== 'write_workflow')
      throw new Error('Expected the saved workflow reference')
    return { ...reply.result, location_id, configuration_digest }
  },

  parameterCapabilities(context?: GraphContext) {
    const { header, profile } = parameterBackend(context)
    if (!header) return
    return {
      id: header.id,
      version: header.version,
      configuration_digest: header.configuration_digest,
      registry_digest: header.registry_digest,
      operations: header.operations ?? [],
      linked_profile: Boolean(profile),
    }
  },

  async resolveFiles(
    target_type: string,
    connections: FileConnections,
    context?: GraphContext
  ) {
    const { header, profile } = parameterBackend(context)
    if (!header?.operations?.includes('resolve_files')) return
    const request = {
      operation: 'resolve_files' as const,
      target_type,
      connections,
      configuration_digest: header.configuration_digest,
    }
    const key = JSON.stringify([backendSession, header.id, request])
    const pending = pendingFileRequests.get(key)
    if (pending) return pending
    const response = exchange(request, undefined, profile)
      .then((reply) => {
        if (reply.operation !== 'resolve_files')
          throw new Error('Expected connected file information')
        return reply.result
      })
      .finally(() => pendingFileRequests.delete(key))
    pendingFileRequests.set(key, response)
    return response
  },

  async readParameters(
    target_type: string,
    resource_id: string,
    context?: GraphContext
  ) {
    const { header, profile } = parameterBackend(context)
    if (!header)
      throw new Error('Sync a backend that supports parameters before editing')
    const source = {
      target_type,
      resource_id,
      configuration_digest: header.configuration_digest,
    }
    const reply = await exchange(
      { operation: 'read_parameters', ...source },
      undefined,
      profile
    )
    if (reply.operation !== 'read_parameters')
      throw new Error('Expected a parameter tree')
    return {
      source,
      profile,
      writable: header.operations?.includes('write_parameters') ?? false,
      ...reply.result,
    }
  },

  async writeParameters(
    source: ParameterSource,
    reference: ParameterRevision,
    parameters: ParameterTree,
    profile?: BackendSettingsDocument
  ) {
    const reply = await exchange(
      {
        operation: 'write_parameters',
        ...source,
        parameters,
        expected_revision: reference.revision,
      },
      undefined,
      profile
    )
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
      if (browserExchange) return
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
    const stopBrowserRuns = watchBrowserRuns()
    return () => {
      stopBrowserRuns()
      unsubscribe()
    }
  },

  async useBrowserBackend(transport: BrowserExchange) {
    const attempt = ++selectionAttempt
    const reply = await transport({
      version: executionVersion,
      operation: 'describe',
    })
    if (attempt !== selectionAttempt)
      throw new Error('The backend selection changed.')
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
      selectionAttempt++
      documentAttempt++
      backendSession++
      browserExchange = undefined
      openSource = undefined
      association = undefined
      attachedProfile = undefined
      profileBlocked = false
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
    if (this.inspectingWorkflow) return
    if (this.workflowProgramsAvailable) {
      const { Executables = {}, Parameters = {} } =
        $state.snapshot(browserProfile?.configuration) ?? {}
      return {
        parameters: { Executables, Parameters } as ParameterTree,
        schema: workflowProgramsSchema,
        digest: programDraftRevision(),
        canCheck: false,
      }
    }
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
      canCheck: backend.features?.includes('configure_validation') === true,
    }
  },

  getConfigurationSectionRenames() {
    const rules = registry?.__backend.configuration_section_renames
    return rules ? $state.snapshot(rules) : []
  },

  async checkConfiguration(
    configuration: ParameterTree,
    configuration_digest: string,
    target?: SettingsTarget
  ) {
    const current = this.getConfiguration()
    if (!current?.canCheck || configuration_digest !== current.digest)
      throw new Error('Backend settings changed. Reload them before checking.')
    const reply = await exchange(
      {
        operation: 'configure',
        configuration,
        configuration_digest,
        validate_only: true,
      },
      target
    )
    if (reply.operation !== 'configure' || '__backend' in reply.result)
      throw new Error('Expected the backend configuration check result')
    return reply.result
  },

  async configure(
    configuration: ParameterTree,
    configuration_digest: string,
    target?: SettingsTarget,
    destination?: 'file' | 'workflow' | 'session'
  ) {
    assertConfiguration(configuration, registry?.__backend.configuration_schema)
    const header = registry?.__backend
    if (configuration_digest !== header?.configuration_digest)
      throw new WorkflowRequestError({
        code: 'stale_configuration',
        message: 'Backend settings changed. Reload them before saving.',
      })
    if (browserExchange || destination === 'session') {
      const reply = await exchange(
        {
          operation: 'configure',
          configuration,
          configuration_digest,
        },
        target
      )
      if (reply.operation !== 'configure' || !('__backend' in reply.result))
        throw new Error('Expected the updated backend registry')
      acceptRegistry(reply.result)
      return reply.result
    }
    const file =
      destination === 'workflow'
        ? undefined
        : await window.electron.workflow.backendProfileFile()
    if (!file) {
      if (!header?.workflow_configuration)
        throw new Error('Workflow profiles are unavailable.')
      const { id, plugin, version, plugins } = header
      const document: BackendSettingsDocument = {
        backend: target ?? {
          id,
          ...(plugin && { plugin }),
          ...(version && { version }),
          ...(plugins && { plugins }),
        },
        configuration,
      }
      const next = await window.electron.workflow.activateProfile(document)
      if (!next) throw new Error('Could not activate the workflow profile.')
      association = document
      attachedProfile = { document, registry: next }
      profileBlocked = false
      acceptRegistry(next)
      return next
    }
    if (association) {
      const next = await window.electron.workflow.activateProfile()
      if (next) configuration_digest = next.__backend.configuration_digest
    }
    try {
      const reply = await exchange(
        { operation: 'configure', configuration, configuration_digest },
        target
      )
      if (reply.operation !== 'configure' || !('__backend' in reply.result))
        throw new Error('Expected the updated backend registry')
      association = undefined
      attachedProfile = undefined
      profileBlocked = false
      if (reply.result.__backend.workflow_configuration) {
        const {
          id,
          plugin,
          version,
          plugins,
          configuration: saved,
        } = reply.result.__backend
        const document: BackendSettingsDocument = {
          backend: {
            id,
            ...(plugin && { plugin }),
            ...(version && { version }),
            ...(plugins && { plugins }),
          },
          configuration: saved ?? configuration,
        }
        attachedProfile = { document, registry: reply.result, file }
      }
      acceptRegistry(reply.result)
      return reply.result
    } catch (error) {
      if (association) {
        const next = await window.electron.workflow.activateProfile(
          attachedProfile?.document,
          profileBlocked
        )
        if (next) acceptRegistry(next)
      }
      throw error
    }
  },

  async openGraph(): Promise<{
    network: WorkflowDocument
    source: LocalWorkflowSource
  } | null> {
    const opened = await window.electron.workflow.openWorkflow()
    if (opened === null) return null
    return {
      network: await workflowService.openSavedDocument(
        JSON.parse(opened.content),
        { kind: 'local', source: opened.source }
      ),
      source: opened.source,
    }
  },

  async validate(network: WorkflowDocument): Promise<ValidationResult> {
    const reply = await graphRequest('validate', network)
    if (reply.operation !== 'validate')
      throw new Error('Expected the validation result')
    return reply.result
  },

  async prepareDashboardRun(
    network: WorkflowDocument
  ): Promise<PreparedDashboardRun> {
    const backend = registry?.__backend
    if (
      !backend ||
      profileBlocked ||
      !workflowService.operations.includes('submit')
    )
      throw new Error('Select a backend that supports workflow execution.')
    const session = backendSession
    const document = workflowService.saveDocument(network)
    const prepared = await linkedWorkflows.prepareExecution(document)
    const { id, configuration_digest, registry_digest } = backend
    const run = {
      session,
      backend: id,
      args: { network: prepared, configuration_digest, registry_digest },
    }
    assertDashboardBackend(run)
    return run
  },

  async validateDashboardRun(run: PreparedDashboardRun) {
    assertDashboardBackend(run)
    if (!workflowService.operations.includes('validate')) return undefined
    const reply = await exchange({ operation: 'validate', ...run.args })
    if (reply.operation !== 'validate')
      throw new Error('Expected the validation result')
    return reply.result
  },

  async submitDashboardRun(run: PreparedDashboardRun, consent?: string) {
    assertDashboardBackend(run)
    const reply = await submitRequest(run.backend, run.args, consent)
    if (reply.operation !== 'submit')
      throw new Error('Expected the submitted run')
    return record(reply.result)
  },

  async submit(
    network: WorkflowDocument,
    consent?: string,
    retainRunInputs = false
  ): Promise<RunStatus> {
    const session = backendSession
    const reply = await graphRequest(
      'submit',
      network,
      consent,
      retainRunInputs
    )
    requireSession(session)
    if (reply.operation !== 'submit')
      throw new Error('Expected the submitted run')
    return record(reply.result)
  },

  async reconnect(
    run_id: string,
    network: WorkflowDocument,
    checkCurrent?: () => void
  ): Promise<RunStatus> {
    const session = backendSession
    const prepared = await linkedWorkflows.prepareExecution(
      workflowService.saveDocument(network)
    )
    requireSession(session)
    return workflowService.followRun(run_id, prepared, checkCurrent)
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

  async exportRunBash(run_id: string) {
    const reply = await exchange({ operation: 'export_run_bash', run_id })
    if (reply.operation !== 'export_run_bash')
      throw new Error('Expected a replay script')
    return reply.result.script
  },

  async outputs(run_id: string, quiet = false) {
    const reply = await exchange(
      { operation: 'outputs', run_id },
      undefined,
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
    if (bridge && !browserExchange) {
      return bridge.downloadArtifact({
        version: executionVersion,
        operation: 'artifact',
        run_id,
        ...copyRunArtifactSource(source),
        offset: 0,
        artifact_revision,
      })
    }
    const session = backendSession
    const writer = await browserFileWriter(source.name)
    if (writer === null) return
    try {
      requireSession(session)
      const { chunks } = await workflowService.artifactBytes(
        run_id,
        source,
        artifact_revision,
        new AbortController().signal,
        undefined,
        writer
      )
      requireSession(session)
      if (writer) await writer.close()
      else
        downloadBrowserFile(
          new Blob(chunks, { type: 'application/octet-stream' }),
          source.name
        )
    } catch (error) {
      await writer?.abort().catch(() => undefined)
      throw error
    }
  },

  async artifactBytes(
    run_id: string,
    source: RunArtifactSource,
    initialRevision: string | undefined,
    signal: AbortSignal,
    prefixBytes?: number,
    writer?: FileSystemWritableFileStream
  ) {
    const session = backendSession
    const selector = copyRunArtifactSource(source)
    const chunks: ArrayBuffer[] = []
    let offset: number | null = 0
    let revision = initialRevision
    while (offset !== null) {
      requireSession(session)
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
      const decoded = atob(chunk.data)
      const bytes = new Uint8Array(decoded.length)
      for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i)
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
      if (writer) await writer.write(bytes.buffer)
      else {
        if (offset + bytes.length > 32 * 1024 * 1024)
          throw new Error(
            'File exceeds the 32 MiB in-memory limit. Use a browser with streaming file downloads or the desktop app.'
          )
        chunks.push(bytes.buffer)
      }
      offset = chunk.next_offset
    }
    if (!revision) throw new Error('Missing artifact revision')
    return { revision, chunks, truncated: false }
  },

  async followRun(
    run_id: string,
    network?: SavedWorkflow,
    checkCurrent?: () => void
  ) {
    checkCurrent?.()
    const session = backendSession
    const reply = await exchange({
      operation: 'status',
      run_id,
      ...(network && { network }),
    })
    requireSession(session)
    if (reply.operation !== 'status') throw new Error('Expected the run status')
    checkCurrent?.()
    return record(reply.result)
  },

  async refreshRuns(): Promise<void> {
    await canvasActivityState.track('Refreshing runs', async () => {
      await Promise.all(
        Object.keys(runs).map((id) => workflowService.followRun(id))
      )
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

function decodeDocument(document: WireWorkflow, live?: RegistryDocument) {
  if (!('registries' in document)) {
    assertWorkflowConfigurations(
      document.workflow.nodes,
      live ?? editorRegistry()
    )
    return { network: document, definitions: undefined }
  }
  const definitions = editorDefinitions(
    document,
    live ?? bundledEditorRegistry()
  )
  const { network } = openWorkflow(document, definitions, true)
  assertWorkflowConfigurations(network.workflow.nodes, definitions)
  return { network: { ...network, [editorSource]: document }, definitions }
}

async function describeBrowserProfile(profile?: BackendSettingsDocument) {
  const session = backendSession
  const transport = browserExchange
  if (!transport || (profile && !workflowService.workflowProfileAvailable))
    throw new Error('The active backend does not support workflow profiles.')
  if (profile && registry)
    requireSettingsTarget(profile.backend, registry.__backend)
  const reply = await transport(
    { version: executionVersion, operation: 'describe' },
    profile
  )
  requireSession(session)
  if ('error' in reply) throw new WorkflowRequestError(reply.error)
  if (reply.operation !== 'describe')
    throw new Error('Expected the backend registry')
  if (profile) requireSettingsTarget(profile.backend, reply.result.__backend)
  return reply.result
}

function requireActiveWorkflow() {
  if (workflowService.inspectingWorkflow)
    throw new Error('Activate the workflow before using the backend.')
}

function clearRunSession() {
  backendSession++
  runs = {}
  unavailableStatus = {}
  canvasRunState.clear()
}

function acceptRegistry(
  document: RegistryDocument,
  canvas = canvasRegistry(document),
  profileChanged = false
) {
  if (
    registry &&
    (profileChanged ||
      registry.__backend.id !== document.__backend.id ||
      registry.__backend.configuration_digest !==
        document.__backend.configuration_digest)
  ) {
    clearRunSession()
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

function validateLinkedNetwork(
  network: WorkflowDocument,
  definitions: Record<string, unknown> & {
    [editorScopes]?: Map<string, Record<string, unknown>>
  }
) {
  function check(
    graph: Pick<Network, 'workflow'>,
    scope: Record<string, unknown>
  ) {
    const [, invalid] = validateGraphData(graph, (type) => {
      if (!Object.hasOwn(scope, type))
        throw new Error(
          `Node type '${type}' was not found in the workflow registry.`
        )
      return scope[type] as StandardNodeDefinition
    })
    if (invalid.length) throw new Error(invalid[0].error)
    for (const node of Object.values(graph.workflow.nodes)) {
      if (!isSubGraphNodeDefinition(node)) continue
      const childScope = node.value.editor_scope
      check(
        node.value,
        (childScope && definitions[editorScopes]?.get(childScope)) || scope
      )
    }
  }
  check(network, definitions)
}

async function graphRequest(
  operation: 'validate' | 'submit',
  network: WorkflowDocument,
  consent?: string,
  retainRunInputs = false
) {
  if (profileBlocked)
    throw new Error('Select a compatible backend profile to run this workflow.')
  if (!registry)
    throw new Error(
      'Select a backend that supports workflow validation or execution'
    )
  const session = backendSession
  const { configuration_digest, registry_digest } = registry.__backend
  const inputs =
    retainRunInputs && linkedWorkflows.hasLinks
      ? {
          base: workflowService.saveDocument(snapshotRootWorkflow()),
          draft: workflowService.saveDocument(network),
        }
      : undefined
  if (linkedWorkflows.hasLinks) {
    await linkedWorkflows.sync()
    network = { ...snapshotRootWorkflow(), extensions: network.extensions }
  }
  let saved = await linkedWorkflows.forExecution(
    workflowService.saveDocument(network)
  )
  requireSession(session)
  if (inputs) saved = carryRunOverrides(inputs.base, inputs.draft, saved)
  const args = { network: saved, configuration_digest, registry_digest }
  if (operation === 'validate') return exchange({ operation, ...args })
  return submitRequest(registry.__backend.id, args, consent)
}

function assertDashboardBackend(run: PreparedDashboardRun) {
  const active = registry?.__backend
  if (
    profileBlocked ||
    backendSession !== run.session ||
    active?.id !== run.backend ||
    active.configuration_digest !== run.args.configuration_digest ||
    active.registry_digest !== run.args.registry_digest
  )
    throw new WorkflowRequestError({
      code: 'stale_configuration',
      message: 'The backend changed. Prepare the dashboard run again.',
    })
}

async function retryScope(backend: string) {
  // The protocol id identifies the implementation, not its run storage.
  // Keep the scope stable across reloads without persisting credentials.
  let endpoint = browserExchange?.endpoint
  if (!browserExchange) {
    const saved = await window.electron?.frontendSettings?.get()
    const connection = saved?.connection
    if (connection?.kind === 'local') endpoint = localPythonUrl(connection.port)
    if (connection?.kind === 'remote') endpoint = connection.endpoint
  }
  return endpoint ? JSON.stringify([backend, endpoint]) : backend
}

async function submitRequest(
  backend: string,
  args: WorkflowRunArguments,
  consent?: string
) {
  const session = backendSession
  // The in-memory mock loses every run on reload and needs no persistent
  // retry key. Real services still require a saved key before submission.
  const attempt = browserExchange?.ephemeral
    ? undefined
    : await pendingSubmit(await retryScope(backend), args, consent)
  const accepted = attempt?.consent ?? consent
  requireSession(session)
  try {
    const reply = await exchange({
      operation: 'submit',
      ...args,
      ...(accepted && { accept_partial: accepted }),
      request_key: attempt?.key ?? crypto.randomUUID(),
    })
    attempt?.acknowledge()
    return reply
  } catch (error) {
    if (
      error instanceof WorkflowRequestError &&
      error.diagnostic.code !== 'backend_unavailable'
    )
      attempt?.acknowledge()
    throw error
  }
}

async function exchange(
  request: Request,
  target?: SettingsTarget,
  profile?: BackendSettingsDocument,
  quiet = false
): Promise<Extract<ExecutionReply, { result: unknown }>> {
  const send = async () => {
    requireActiveWorkflow()
    const session = backendSession
    const transport = browserExchange
    const message = { ...request, version: executionVersion }
    const reply = transport
      ? await transport(message, browserProfile)
      : await window.electron.workflow.exchange(message, target, profile)
    requireSession(session)
    if ('error' in reply) throw new WorkflowRequestError(reply.error)
    return reply
  }
  const label = activityLabels[request.operation]
  return label && !quiet ? canvasActivityState.track(label, send) : send()
}

function transientStatusError(error: unknown) {
  if (error instanceof WorkflowRequestError)
    return error.diagnostic.code === 'backend_unavailable'
  if (error instanceof BrowserHttpError)
    return error.status === 408 || error.status === 429 || error.status >= 500
  return (
    error instanceof TypeError ||
    (error instanceof Error && error.name === 'TimeoutError')
  )
}

function watchBrowserRuns() {
  let session = backendSession
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- scheduler bookkeeping is never read by the UI
  const polling = new Map<
    string,
    { busy: boolean; failures: number; retryAt: number }
  >()

  // Never wait for another run's HTTP timeout. Each job has at most one
  // automatic status request in flight, with independent retry delays.
  const timer = setInterval(() => {
    if (session !== backendSession) {
      session = backendSession
      polling.clear()
    }
    if (!browserExchange) return
    for (const id of polling.keys())
      if (!workflowService.isRunPending(id)) polling.delete(id)
    for (const { run_id, revision } of Object.values(runs)) {
      if (!workflowService.isRunPending(run_id)) continue
      const state = polling.get(run_id) ?? {
        busy: false,
        failures: 0,
        retryAt: 0,
      }
      if (state.busy || state.retryAt > Date.now()) continue
      state.busy = true
      polling.set(run_id, state)
      void workflowService.followRun(run_id).then(
        () => {
          if (polling.get(run_id) === state) polling.delete(run_id)
        },
        (error) => {
          if (session !== backendSession || polling.get(run_id) !== state)
            return
          state.busy = false
          if (
            runs[run_id]?.revision !== revision ||
            !workflowService.isRunPending(run_id)
          )
            return
          if (transientStatusError(error)) {
            state.failures++
            state.retryAt =
              Date.now() + 1000 * Math.min(30, 2 ** state.failures)
            if (state.failures === 1)
              showError(
                new Error(
                  `Status unavailable for ${run_id}. Retrying automatically.`
                )
              )
          } else {
            unavailableStatus[run_id] = true
            showError(error)
          }
        }
      )
    }
  }, 1000)

  return () => {
    clearInterval(timer)
    polling.clear()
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
