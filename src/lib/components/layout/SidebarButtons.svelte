<script lang="ts">
  import { snapshotRootWorkflow } from '../../stores/graphNavigation.svelte'
  import {
    getEdges,
    getEdgesSnapshot,
    getNodes,
    getNodesSnapshot,
    setNodes,
  } from '../../stores/nodes.svelte'
  import { onMount, tick } from 'svelte'
  import { getRegistryBackend } from '../../stores/registryStore.svelte'
  import {
    importGraphFromProtocol,
    parseGraphWithQualifiedIds,
    rememberWorkflowMetadata,
    snapshotCanvasWorkflow,
  } from '../../graph/graphParser'
  import { canvasActivityState } from '../../stores/canvasActivity.svelte'
  import { openNewWindow } from '../../execution/openNewWindow'
  import { downloadBrowserFile } from '../../utils/downloadBrowserFile'
  import Modal, { getModal } from './Modal.svelte'
  import WorkflowArchiveModal from './WorkflowArchiveModal.svelte'
  import { buildVtkVisualizerUrl } from '../../vtk/vtkVisualizerUrl'
  import type {
    LocalWorkflowSource,
    LocalWorkflowTarget,
    RunArtifact,
    RunArtifactSource,
    WorkflowSource,
  } from '../../types/executionService'
  import { linkedWorkflows } from '../../stores/linkedWorkflows.svelte'
  import { editorSource } from '../../../../protocol/workflow.mjs'
  import LoginForm from '../LoginForm.svelte'
  import SaveProjectForm from '../SaveProjectForm.svelte'
  import { auth } from '../../stores/auth.svelte'
  import Settings from '../SettingsModal.svelte'
  import BrowserBackendSettings from '../../demo/BrowserBackendSettings.svelte'
  import {
    browserMockExamples,
    type BrowserMockExample,
  } from '../../demo/browserMockExamples'
  import ProjectsList from '../ProjectsList.svelte'
  import { toastState } from '../../stores/toastsStore.svelte'
  import { graphHistoryState } from '../../stores/graphStack.svelte'
  import UploadIcon from '../icons/UploadIcon.svelte'
  import SettingsIcon from '../icons/SettingsIcon.svelte'
  import DashboardIcon from '../icons/DashboardIcon.svelte'
  import OpenIcon from '../icons/OpenIcon.svelte'
  import LoginIcon from '../icons/LoginIcon.svelte'
  import CubeIcon from '../icons/CubeIcon.svelte'
  import { frontendSettingsState } from '../../stores/frontendSettings.svelte'
  import { currentProjectState } from '../../stores/currentProjectStore.svelte'
  import { updateProject } from '../../requests/projects'
  import { WorkflowRequestError } from '../../types/executionService'
  import { chooseAction, confirmAction } from '../../stores/confirmation.svelte'
  import ExecuteIcon from '../icons/ExecuteIcon.svelte'
  import SidebarGroupButton from './SidebarGroupButton.svelte'
  import EditorActions from './EditorActions.svelte'
  import EditorActionButton from './EditorActionButton.svelte'
  import SidebarGroupButtonItem from './SidebarGroupButtonItem.svelte'
  import { graphStackState } from '../../stores/graphStack.svelte'
  import { canvasRunState } from '../../stores/canvasRun.svelte'
  import GridIcon from '../icons/GridIcon.svelte'
  import { useSvelteFlow } from '@xyflow/svelte'
  import { parameterNodeEditorState } from '../../stores/parameterNodeEditor.svelte'
  import {
    obsolete,
    workflowService,
  } from '../../stores/workflowService.svelte'

  import WorkflowDashboard from '../WorkflowDashboard.svelte'
  import ArtifactPreview from '../ArtifactPreview.svelte'
  import { artifactPreviewKind } from '../../dashboard/artifactPreview'
  import { dashboardKey, type DashboardDocument } from '../../dashboard/model'
  import { registerDashboardSession } from '../../dashboard/desktopSession'

  let { dashboardOpen = $bindable(false) }: { dashboardOpen?: boolean } =
    $props()
  let dashboard = $state<ReturnType<typeof WorkflowDashboard>>()
  let artifactPreview: ReturnType<typeof ArtifactPreview>

  const { fitView, getInternalNode, setViewport } = useSvelteFlow()
  const desktop = Boolean(window.electron)

  const loginModalId = 'login-modal'
  let backendSettings = $state<ReturnType<typeof Settings>>()
  let browserBackendSettings =
    $state<ReturnType<typeof BrowserBackendSettings>>()
  let frontendSettings = $state<ReturnType<typeof Settings>>()
  const projectsModalId = 'projects-modal'
  const saveProjectModalId = 'save-project-modal'
  const reconnectModalId = 'reconnect-run-modal'
  let reconnectRunId = $state('')
  const outputsModalId = 'run-outputs-modal'
  let outputsTitle = $state('')
  let outputsRunId = $state('')
  let outputsByNode =
    $state<{ key: string; path?: string[]; files: RunArtifact[] }[]>()
  let runActionPending = $state(false)
  let archiveModal = $state<ReturnType<typeof WorkflowArchiveModal>>()
  let archiveSaveGeneration: number | undefined
  type GraphOrigin =
    | { kind: 'local'; source: LocalWorkflowSource }
    | { kind: 'archive'; source: WorkflowSource }
  let graphOrigin = $state<{ origin: GraphOrigin; generation: number }>()
  const activeOrigin = $derived(
    graphOrigin?.generation === graphStackState.generation
      ? graphOrigin.origin
      : undefined
  )
  let savingGraph = $state(false)
  let firstRunGeneration: number | undefined
  const canOpenArchive = $derived(
    workflowService.operations.includes('list_workflows') &&
      workflowService.operations.includes('read_workflow') &&
      Boolean(workflowService.archive)
  )
  const canSaveArchive = $derived(
    workflowService.operations.includes('write_workflow') &&
      Boolean(
        workflowService.archive?.locations.some(({ writable }) => writable)
      )
  )
  const latestRun = $derived(workflowService.runs[0])
  const canCancelLatestRun = $derived(
    (latestRun?.state === 'queued' || latestRun?.state === 'running') &&
      !latestRun.cancellation_requested
  )
  const latestScheduling = $derived(latestRun?.scheduling?.state)
  const schedulingOperation = $derived(
    latestScheduling === 'draining' || latestScheduling === 'paused'
      ? 'resume'
      : 'pause'
  )
  let hasRemoteServer = $derived(
    Boolean(frontendSettingsState.projectServerUrl)
  )
  let hasVisualizer = $derived(Boolean(frontendSettingsState.visualizerUrl))
  let isParameterEditorOpen = $derived(parameterNodeEditorState.isOpen)

  const token = $derived(auth.token)
  const username = $derived(auth.username)
  const loginText = $derived.by(() => {
    return token ? username : 'Login'
  })
  const loginTitle = $derived.by(() => {
    return token ? 'logout' : 'Login'
  })

  let importGraphInput: HTMLInputElement | undefined = $state()

  const handleLoginLogout = async () => {
    if (!token) {
      getModal(loginModalId)?.open()
      return
    }
    const confirmed = await confirmAction({
      message: 'Are you sure you want to logout?',
      confirmText: 'Logout',
      confirmVariant: 'action',
    })
    if (!confirmed) return
    await auth.clearToken()
    toastState.add({ message: 'Logged out', type: 'success' })
  }

  const runAction = async (action: () => Promise<void>) => {
    if (runActionPending) return
    runActionPending = true
    try {
      await action()
    } catch (error) {
      toastState.add({
        message: error instanceof Error ? error.message : String(error),
        type: 'error',
      })
    } finally {
      runActionPending = false
    }
  }

  const handleGraphAction = (operation: 'submit' | 'validate') =>
    runAction(async () => {
      if (graphStackState.canGoBack) {
        toastState.add({
          message: 'Return to the root workflow to validate or run it.',
          type: 'warning',
        })
        return
      }
      const graph = graphStackState.generation
      if (operation === 'submit' && !(await prepareWorkflowRun())) return
      if (graph !== graphStackState.generation) return
      const network = snapshotWorkflow()
      const workflow = workflowExecutionKey(network)
      let action = operation
      let consent: string | undefined
      while (true) {
        try {
          if (action === 'validate') {
            await canvasRunState.track(graph, workflow, action, () =>
              workflowService.validate(network)
            )
            toastState.add({ message: 'Workflow is valid', type: 'success' })
          } else {
            await canvasRunState.track(graph, workflow, action, () =>
              workflowService.submit(network, consent)
            )
          }
          return
        } catch (error) {
          if (
            !(error instanceof WorkflowRequestError) ||
            !error.diagnostic.partial
          )
            throw error
          const { token, unavailable } = error.diagnostic.partial
          const proceed = await confirmAction({
            title: 'Run available nodes?',
            message:
              error.diagnostic.message +
              '\n' +
              unavailable.map((path) => path.join(' / ')).join('\n'),
            confirmText: 'Proceed',
            cancelText: 'Abort',
          })
          if (!proceed || graph !== graphStackState.generation) return
          if (action === 'validate' && !(await prepareWorkflowRun())) return
          action = 'submit'
          consent = token
        }
      }
    })

  const handleExecution = () => {
    if (!workflowService.enabled)
      return obsolete('Configure a workflow backend to run this graph.')
    if (!workflowService.operations.includes('submit'))
      return obsolete('This backend does not offer workflow submission.')
    return handleGraphAction('submit')
  }

  const loadDemoExample = (example: BrowserMockExample) =>
    runAction(async () => {
      if (
        getNodes().length &&
        !(await confirmAction({
          title: 'Load demo example?',
          message:
            'Loading an example replaces the current graph and selects its demo backend.',
          confirmText: 'Load example',
          cancelText: 'Keep current graph',
        }))
      )
        return
      await browserBackendSettings?.loadExample(example)
    })

  const reconnectToRun = () =>
    runAction(async () => {
      const network = snapshotWorkflow()
      const graph = graphStackState.generation
      await canvasRunState.track(
        graph,
        workflowExecutionKey(network),
        'reconnect',
        () => workflowService.reconnect(reconnectRunId.trim(), network)
      )
      getModal(reconnectModalId)?.close()
      reconnectRunId = ''
    })

  const showLatestOutputs = () =>
    runAction(async () => {
      if (!latestRun) return
      const { run_id } = latestRun
      const outputs = await workflowService.outputs(run_id)
      outputsTitle = `Outputs for ${run_id}`
      outputsRunId = run_id
      outputsByNode = outputs.filter(({ files }) => files.length > 0)
      getModal(outputsModalId)?.open()
    })

  const artifactAction = (artifact: RunArtifact) => {
    if (
      workflowService.operations.includes('artifact') &&
      artifactPreviewKind(artifact)
    )
      return 'Preview file'
    if (!artifact.viewer_url && !(hasVisualizer && artifact.view_path)) return
    if (artifact.media_type === 'application/vnd.vtk') return 'Open VTK dataset'
    if (artifact.media_type === 'application/vnd.paraview.state+xml')
      return 'Restore ParaView scene'
    return artifact.viewer_url ? 'Open in viewer' : undefined
  }

  async function openOutput(
    artifact: RunArtifact,
    runId: string,
    source: RunArtifactSource,
    cachedMedia?: Blob
  ) {
    if (
      workflowService.operations.includes('artifact') &&
      artifactPreviewKind(artifact)
    )
      return artifactPreview.open(artifact, runId, source, cachedMedia)
    if (artifact.viewer_url) {
      const viewer = new URL(artifact.viewer_url)
      if (
        !['http:', 'https:'].includes(viewer.protocol) ||
        viewer.username ||
        viewer.password
      )
        throw new Error('Invalid artifact viewer URL')
      return openNewWindow(viewer.href)
    }
    if (!artifact.view_path || !frontendSettingsState.visualizerUrl)
      throw new Error(
        'Configure the VTK visualizer or publish a viewer URL for this artifact'
      )
    return openNewWindow(
      buildVtkVisualizerUrl(
        frontendSettingsState.visualizerUrl,
        artifact.view_path,
        'open'
      )
    )
  }

  const accessOutput = (
    artifact: RunArtifact,
    runId: string,
    source: RunArtifactSource,
    cachedMedia?: Blob
  ) =>
    runAction(async () => {
      await openOutput(artifact, runId, source, cachedMedia)
    })

  const cancelLatestRun = () =>
    runAction(async () => {
      if (!latestRun || !canCancelLatestRun) return
      const { run_id } = latestRun
      if (
        !(await confirmAction({
          title: 'Cancel run?',
          message: `Cancel ${run_id}?`,
          confirmText: 'Cancel run',
          cancelText: 'Keep running',
          confirmVariant: 'delete',
        }))
      )
        return
      const result = await workflowService.updateRun('cancel', run_id)
      toastState.add({
        message: result.cancellation_requested
          ? 'Cancellation requested'
          : `Run status: ${result.state}`,
        type: 'info',
      })
    })

  const changeLatestScheduling = () =>
    runAction(async () => {
      if (!canCancelLatestRun || !latestRun?.scheduling) return
      await workflowService.updateRun(schedulingOperation, latestRun.run_id)
    })

  const replayLatestRun = () =>
    runAction(async () => {
      if (latestRun?.state !== 'succeeded') return
      const graph = graphStackState.generation
      const source = latestRun.run_id
      const result = await workflowService.updateRun('replay', source)
      let workflow: string | undefined
      if (!graphStackState.canGoBack) {
        try {
          workflow = workflowExecutionKey(snapshotWorkflow())
        } catch {
          // An unresolved canvas can still replay a saved run.
        }
      }
      if (!canvasRunState.adoptReplay(graph, workflow, source, result.run_id)) {
        toastState.add({
          message:
            'Replaying the saved workflow. Choose Run new job to run the current graph.',
          type: 'info',
        })
      }
    })

  /**
   * Replaces the canvas with an imported graph, toasting each dropped edge
   * and each subnetwork it registers, and detaches the current project.
   * @param importedGraph - Parsed graph JSON in Coral protocol format.
   * @param origin - Where the imported graph can be saved.
   * @returns Resolves once the graph is on the canvas.
   * @throws If the graph fails validation.
   */
  const importGraphData = async (
    importedGraph: Parameters<typeof importGraphFromProtocol>[0],
    origin?: GraphOrigin
  ) => {
    const { invalidEdges, registeredNetworkNodes } =
      await importGraphFromProtocol(importedGraph)
    invalidEdges.forEach((invalidEdge) => {
      toastState.add({ message: invalidEdge.error, type: 'error' })
    })
    registeredNetworkNodes.forEach((nodeName) => {
      toastState.add({
        message: `Sub-graph node ${nodeName} was registered`,
        type: 'success',
      })
    })
    currentProjectState.clear()
    if (origin) rememberGraphOrigin(origin)
    linkedWorkflows.adopt(
      origin?.kind === 'local' ? origin.source : undefined,
      importedGraph[editorSource]
    )
    console.log('imported graph nodes', getNodes())
    console.log('imported graph edges', getEdges())
    toastState.add({ message: 'New graph was loaded' })
    fitView({ maxZoom: 1, minZoom: 1 })
  }

  const newWorkflow = () =>
    runAction(async () => {
      const generation = graphStackState.generation
      if (
        (activeOrigin ||
          currentProjectState.current ||
          getNodes().length ||
          graphStackState.canGoBack) &&
        !(await confirmAction({
          title: 'Create a new workflow?',
          message: 'Unsaved edits to the current workflow will be discarded.',
          confirmText: 'New workflow',
        }))
      )
        return
      if (generation !== graphStackState.generation || savingGraph) return

      const blank = {
        version: 1 as const,
        author: '',
        date_time_utc: new Date().toISOString(),
        workflow: { nodes: {}, edges: {} },
      }
      if (desktop) await workflowService.openSavedDocument(blank)
      else await workflowService.openBrowserDocument(blank)
      await importGraphFromProtocol(blank)
      currentProjectState.clear()
      graphOrigin = undefined
      firstRunGeneration = graphStackState.generation
      await setViewport({ x: 0, y: 0, zoom: 1 })
    })

  /** Loads a graph from a local file, removing edges with type mismatches. */
  const loadGraphFromFile = async () => {
    const files = importGraphInput?.files
    if (files == null || files.length == 0) {
      return
    }
    try {
      await canvasActivityState.track('Loading network', async () => {
        const path = window.electron?.getFilePath(files[0])
        const opened = path
          ? await window.electron.workflow.readLocal(path)
          : undefined
        const content = opened?.content ?? (await readFileAsText(files[0]))
        const document = JSON.parse(content)
        const workflow = desktop
          ? await workflowService.openSavedDocument(
              document,
              opened && { kind: 'local', source: opened.source }
            )
          : await workflowService.openBrowserDocument(document)
        await importGraphData(
          workflow as Parameters<typeof importGraphData>[0],
          opened && { kind: 'local', source: opened.source }
        )
      })
    } catch (error) {
      console.error('Failed to load graph:', error)
      toastState.add({
        message:
          error instanceof Error ? error.message : 'Failed to load graph',
        type: 'error',
      })
    }
  }

  const openGraph = async () => {
    if (!desktop || !workflowService.enabled) return importGraphInput?.click()
    try {
      await canvasActivityState.track('Loading network', async () => {
        const opened = await workflowService.openGraph()
        if (opened)
          await importGraphData(
            opened.network as Parameters<typeof importGraphData>[0],
            { kind: 'local', source: opened.source }
          )
      })
    } catch (error) {
      toastState.add({
        message: error instanceof Error ? error.message : String(error),
        type: 'error',
      })
    }
  }

  const readFileAsText = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = reject
      reader.readAsText(file)
    })

  const importSettingsFile = async () => {
    try {
      const draft = await canvasActivityState.track('Importing settings', () =>
        window.electron.importSettingsFile()
      )
      if (draft)
        await (
          draft.scope === 'backend' ? backendSettings : frontendSettings
        )?.open(draft)
    } catch (error) {
      toastState.add({
        message: error instanceof Error ? error.message : String(error),
        type: 'error',
      })
    }
  }

  const handleOpenVisualizer = () => {
    const url = frontendSettingsState.visualizerUrl
    openNewWindow(url)
  }

  const handleLoadProjects = () => {
    getModal(projectsModalId)?.open()
  }

  const warnSavingFromSubnetwork = () => {
    void confirmAction({
      title: 'Cannot save from a subnetwork',
      message:
        'Navigate back to the root graph before saving or downloading. Conflicts may need to be reviewed.',
      confirmText: 'OK',
      cancelText: 'Close',
    })
  }

  const handleSaveProject = async () => {
    // Continue only if we are at the root level of the graph
    if (graphStackState.canGoBack) {
      warnSavingFromSubnetwork()
      return
    }
    if (currentProjectState.id) {
      // Update existing project
      try {
        const parsedGraph = parseGraphWithQualifiedIds(
          getNodesSnapshot(),
          getEdgesSnapshot(),
          getRegistryBackend()
        )
        const updatedProject = await updateProject(currentProjectState.id, {
          graph: workflowService.saveDocument({ ...parsedGraph, version: 1 }),
        })
        currentProjectState.set(updatedProject)
        toastState.add({
          message: 'Project updated successfully',
          type: 'success',
        })
      } catch (error) {
        console.error('Failed to update project:', error)
        toastState.add({
          message:
            error instanceof Error ? error.message : 'Failed to update project',
          type: 'error',
        })
      }
      return
    }
    // No existing project - open save modal for new project
    getModal(saveProjectModalId)?.open()
  }

  const handleAutoLayout = async (direction: 'LR' | 'TB') => {
    try {
      // lazy import keeps dagre out of the initial bundle; loaded only on first use
      const { applyAutoLayout } = await import('../../graph/autoLayout')
      const layoutedNodes = applyAutoLayout(
        getNodesSnapshot(),
        getEdgesSnapshot(),
        direction
      )
      graphHistoryState.checkpoint()
      setNodes(layoutedNodes)
      toastState.add({
        message:
          direction === 'LR'
            ? 'Horizontal graph layout updated'
            : 'Vertical graph layout updated',
        timeout: 2200,
      })
    } catch (error) {
      console.error('Failed to auto-layout graph:', error)
      toastState.add({
        message:
          error instanceof Error
            ? error.message
            : 'Failed to auto-layout graph',
        type: 'error',
      })
    }
  }

  let elasticPending = $state(false)
  const handleElasticLayout = async () => {
    if (elasticPending || !getNodes().length) return
    elasticPending = true
    const nodes = getNodes()
    const edges = getEdges()
    const handles = new Map(
      nodes.flatMap(({ id }) => {
        const bounds = getInternalNode(id)?.internals.handleBounds
        return bounds ? [[id, bounds] as const] : []
      })
    )
    try {
      const { applyElasticLayout } = await import('../../graph/elasticLayout')
      const placedNodes = await applyElasticLayout(nodes, edges, handles)
      if (getNodes() !== nodes || getEdges() !== edges) return
      graphHistoryState.checkpoint()
      setNodes(placedNodes)
      await tick()
      await fitView({ maxZoom: 1 })
    } catch (error) {
      console.error('Failed to apply elastic layout:', error)
      toastState.add({
        message: 'Failed to apply elastic layout',
        type: 'error',
      })
    } finally {
      elasticPending = false
    }
  }

  /**
   * Saves the graph as the editor holds it, with its parameter-file markers,
   * exposures and their connections, so Import Graph can load it back.
   */
  const snapshotWorkflow = (dashboards?: DashboardDocument) => {
    const network = snapshotCanvasWorkflow()
    if (dashboards)
      network.extensions = { ...network.extensions, [dashboardKey]: dashboards }
    return network
  }

  const workflowExecutionKey = (network: ReturnType<typeof snapshotWorkflow>) =>
    JSON.stringify(network.workflow, function (key, value: unknown) {
      // Canvas labels, placement and serialization timestamps do not affect the run.
      if (
        typeof this.type === 'string' &&
        (key === 'position' || key === 'name')
      )
        return undefined
      if (this.workflow && key === 'date_time_utc') return undefined
      return value
    })

  async function showDashboard(
    configure = false,
    view?: string,
    runId?: string
  ) {
    if (!dashboard) throw new Error('The desktop dashboard is still loading')
    const label =
      activeOrigin?.kind === 'local'
        ? activeOrigin.source.fileName
        : activeOrigin?.kind === 'archive'
          ? activeOrigin.source.name
          : graphStackState.currentLabel
    await dashboard.open(snapshotWorkflow(), label, configure, view, runId)
  }

  const openDashboard = (configure: boolean) =>
    runAction(() => showDashboard(configure))

  onMount(() =>
    registerDashboardSession({
      draftOpen: () => dashboard?.draftOpen() ?? false,
      show: (view, runId) => showDashboard(false, view, runId),
      refresh: async (source) => {
        if (source) await dashboard?.refreshWorkflow(source)
      },
      openArtifact: async (artifact, runId, source) => {
        if (!(await openOutput(artifact, runId, source)))
          throw new Error('The desktop could not open the artifact viewer')
      },
    })
  )

  onMount(() => {
    const timer = setInterval(() => void linkedWorkflows.poll(), 900)
    return () => clearInterval(timer)
  })

  const insertWorkflow = (embed: boolean) =>
    runAction(async () => {
      if (graphStackState.canGoBack) {
        warnSavingFromSubnetwork()
        return
      }
      const generation = graphStackState.generation
      const source = await window.electron.workflow.openWorkflow()
      if (!source || generation !== graphStackState.generation) return
      const target = () =>
        activeOrigin?.kind === 'local' ? activeOrigin.source : undefined
      if (!embed && !target()) {
        if (activeOrigin?.kind === 'archive')
          throw new Error(
            'Save a local copy of the parent workflow before linking a file.'
          )
        if (!(await handleGraphSave())) return
      }
      if (
        generation !== graphStackState.generation ||
        graphStackState.canGoBack
      )
        return
      await linkedWorkflows.insert(source.source, target(), embed)
      toastState.add({
        message: embed ? 'Embedded workflow copy' : 'Linked workflow file',
        type: 'success',
      })
    })

  const reloadLinkedWorkflows = () =>
    runAction(async () => {
      if (
        !(await confirmAction({
          title: 'Reload linked workflows?',
          message:
            'Unsaved edits to linked files will be replaced by their saved contents.',
          confirmText: 'Reload linked files',
        }))
      )
        return
      await linkedWorkflows.sync(true)
    })

  const showWorkflowArchive = (mode: 'open' | 'save') => {
    if (mode === 'save' && graphStackState.canGoBack) {
      warnSavingFromSubnetwork()
      return
    }
    if (mode === 'save') archiveSaveGeneration = graphStackState.generation
    archiveModal?.open(
      mode,
      `${currentProjectState.name || 'graph'}.json`,
      activeOrigin?.kind === 'archive' ? activeOrigin.source : undefined
    )
  }

  const rememberGraphOrigin = (
    origin: GraphOrigin,
    generation = graphStackState.generation
  ) => {
    if (generation === graphStackState.generation)
      graphOrigin = { origin, generation }
  }

  const handleGraphSave = async ({
    downloadCopy = false,
    dashboards,
    includeProfile,
    root = false,
  }: {
    downloadCopy?: boolean
    dashboards?: DashboardDocument
    includeProfile?: boolean
    root?: boolean
  } = {}) => {
    if (savingGraph) return false
    if (graphStackState.canGoBack && !root) {
      warnSavingFromSubnetwork()
      return false
    }
    const generation = graphStackState.generation
    const origin = downloadCopy ? undefined : activeOrigin
    savingGraph = true
    try {
      return await canvasActivityState.track('Saving workflow', async () => {
        if (desktop && (!downloadCopy || !linkedWorkflows.diagnostic))
          await linkedWorkflows.sync()
        const network = root ? snapshotRootWorkflow() : snapshotWorkflow(dashboards)
        if (root && dashboards)
          network.extensions = { ...network.extensions, [dashboardKey]: dashboards }
        if (!desktop) {
          const data = workflowService.saveBrowserDocument(network, includeProfile ?? true)
          downloadBrowserFile(
            new Blob([JSON.stringify(data, null, 2)], {
              type: 'application/json',
            }),
            `${currentProjectState.name || 'graph'}.json`
          )
          return true
        }
        if (origin?.kind === 'archive') {
          const { location_id, configuration_digest, name, revision } =
            origin.source
          const source = await workflowService.writeWorkflow(
            location_id,
            configuration_digest,
            name,
            network,
            revision
          )
          rememberGraphOrigin({ kind: 'archive', source }, generation)
          toastState.add({ message: `Graph saved as ${source.name}` })
          return true
        }
        let target: LocalWorkflowTarget | undefined = origin && {
          directory: origin.source.directory,
          fileName: origin.source.fileName,
        }
        if (!target) {
          const name = `${currentProjectState.name || 'graph'}.json`
          const defaultPath = await window.electron.workflow.saveDefault(name)
          target = await window.electron.invoke('pick-save-path', {
            defaultPath,
          })
        }
        if (
          !target ||
          generation !== graphStackState.generation ||
          (graphStackState.canGoBack && !root)
        )
          return false
        const document = await workflowService.saveLocalDocument(
          network,
          target,
          !downloadCopy
        )
        const source = await window.electron.workflow.saveLocal(
          target,
          JSON.stringify(
            downloadCopy
              ? workflowService.savePortableDocument(
                  network,
                  includeProfile ?? false,
                  document
                )
              : document,
            null,
            2
          ),
          origin?.source.revision
        )
        if (!downloadCopy) {
          rememberGraphOrigin({ kind: 'local', source }, generation)
        }
        toastState.add({
          message: `Graph saved in ${source.directory}`,
        })
        return true
      })
    } catch (error) {
      console.error('Failed to save graph:', error)
      toastState.add({
        message:
          error instanceof Error ? error.message : 'Failed to save graph',
        type: 'error',
      })
      return false
    } finally {
      savingGraph = false
    }
  }

  async function prepareWorkflowRun() {
    const generation = graphStackState.generation
    if (firstRunGeneration !== generation || activeOrigin) return true

    const choice = await chooseAction({
      title: 'Save workflow before running?',
      message:
        'Choose where to save this workflow, starting in your workflow directory.',
      confirmText: 'Save and run',
      alternativeText: 'Run without saving',
    })
    if (choice === 'cancel' || generation !== graphStackState.generation)
      return false
    if (choice === 'confirm' && !(await handleGraphSave())) return false
    if (generation !== graphStackState.generation) return false
    firstRunGeneration = undefined
    return true
  }
</script>

<EditorActions label="Workflow actions">
  <!-- Login (standalone) -->
  <div class="button-container">
    <label
      for="login-button"
      class="element-label"
      class:disabled={!hasRemoteServer}
      title={loginTitle}
    >
      <LoginIcon width="30px" height="30px" />
    </label>
    <button
      id="login-button"
      onclick={handleLoginLogout}
      disabled={!hasRemoteServer}
      style="display: none"
      aria-label="Login"
    ></button>
    <span class="button-text" data-testid="login-status">
      {loginText}
    </span>
  </div>

  <Modal id={loginModalId}>
    <LoginForm modalId={loginModalId} />
  </Modal>

  <!-- Project group -->
  <SidebarGroupButton title="Project" disabled={!hasRemoteServer || !token}>
    {#snippet icon()}
      <svg
        fill="var(--ternary-color)"
        width="30px"
        height="30px"
        viewBox="0 0 32 32"
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M23.845 8.124c-1.395-3.701-4.392-6.045-8.921-6.045-5.762 0-9.793 4.279-10.14 9.86-2.778 0.889-4.784 3.723-4.784 6.933 0 3.93 3.089 7.249 6.744 7.249h2.889c0.552 0 1-0.448 1-1s-0.448-1-1-1h-2.889c-2.572 0-4.776-2.404-4.776-5.249 0-2.514 1.763-4.783 3.974-5.163l0.907-0.156-0.080-0.916-0.008-0.011c0-4.871 3.205-8.545 8.161-8.545 3.972 0 6.204 1.957 7.236 5.295l0.214 0.688 0.721 0.015c3.715 0.078 6.972 3.092 6.972 6.837 0 3.408-2.259 7.206-5.678 7.206h-2.285c-0.552 0-1 0.448-1 1s0.448 1 1 1l2.277-0.003c5-0.132 7.605-4.908 7.605-9.203 0-4.616-3.617-8.305-8.14-8.791zM16.75 16.092c-0.006-0.006-0.008-0.011-0.011-0.016l-0.253-0.264c-0.139-0.146-0.323-0.219-0.508-0.218-0.184-0.002-0.368 0.072-0.509 0.218l-0.253 0.264c-0.005 0.005-0.006 0.011-0.011 0.016l-3.61 3.992c-0.28 0.292-0.28 0.764 0 1.058l0.252 0.171c0.28 0.292 0.732 0.197 1.011-0.095l2.128-2.373v10.076c0 0.552 0.448 1 1 1s1-0.448 1-1v-10.066l2.199 2.426c0.279 0.292 0.732 0.387 1.011 0.095l0.252-0.171c0.279-0.293 0.279-0.765 0-1.058z"
        ></path>
      </svg>
    {/snippet}
    {#snippet items()}
      <SidebarGroupButtonItem
        label="Save Project"
        onclick={handleSaveProject}
      />
      <SidebarGroupButtonItem
        label="Load Projects"
        onclick={handleLoadProjects}
      />
    {/snippet}
  </SidebarGroupButton>

  <Modal id={saveProjectModalId} size="sm">
    <SaveProjectForm modalId={saveProjectModalId} />
  </Modal>
  <Modal id={projectsModalId}>
    <ProjectsList modalId={projectsModalId} />
  </Modal>

  {#if !isParameterEditorOpen}
    {#if !desktop}
      <SidebarGroupButton title="Examples">
        {#snippet icon()}
          <CubeIcon width="30px" height="30px" />
        {/snippet}
        {#snippet items()}
          {#each Object.keys(browserMockExamples) as example}
            <SidebarGroupButtonItem
              label={browserMockExamples[example as BrowserMockExample]}
              onclick={() => loadDemoExample(example as BrowserMockExample)}
              disabled={runActionPending}
            />
          {/each}
        {/snippet}
      </SidebarGroupButton>
    {/if}
    <SidebarGroupButton title="Run">
      {#snippet icon()}
        <ExecuteIcon width="30px" height="30px" />
      {/snippet}
      {#snippet items()}
        <SidebarGroupButtonItem
          label="Run new job"
          onclick={handleExecution}
          disabled={runActionPending ||
            (!desktop && !workflowService.operations.includes('submit'))}
        />
        {#if workflowService.operations.includes('validate')}
          <SidebarGroupButtonItem
            label="Validate graph"
            onclick={() => handleGraphAction('validate')}
            disabled={runActionPending}
          />
        {/if}
        {#if workflowService.operations.includes('status')}
          <SidebarGroupButtonItem
            label="Reconnect to run"
            onclick={() => getModal(reconnectModalId)?.open()}
            disabled={runActionPending || graphStackState.canGoBack}
          />
        {/if}
        {#if workflowService.operations.includes('outputs')}
          <SidebarGroupButtonItem
            label="View latest outputs"
            onclick={showLatestOutputs}
            disabled={runActionPending || !latestRun}
          />
        {/if}
        {#if workflowService.operations.includes(schedulingOperation)}
          <SidebarGroupButtonItem
            label={schedulingOperation === 'pause'
              ? 'Pause latest run'
              : 'Resume latest run'}
            onclick={changeLatestScheduling}
            disabled={runActionPending ||
              !canCancelLatestRun ||
              !latestScheduling ||
              latestScheduling === 'resuming'}
          />
        {/if}
        {#if workflowService.operations.includes('cancel')}
          <SidebarGroupButtonItem
            label="Cancel latest run"
            onclick={cancelLatestRun}
            disabled={runActionPending || !canCancelLatestRun}
          />
        {/if}
        {#if workflowService.operations.includes('replay')}
          <SidebarGroupButtonItem
            label="Replay latest run"
            onclick={replayLatestRun}
            disabled={runActionPending || latestRun?.state !== 'succeeded'}
          />
        {/if}
      {/snippet}
    </SidebarGroupButton>

    <!-- VTK Visualizer (standalone) -->
    <div class="button-container">
      <label
        for="vtk-visualizer-button"
        class="element-label"
        class:disabled={!hasVisualizer}
        title="Open VTK Visualizer"
      >
        <CubeIcon width="30px" height="30px" />
      </label>
      <button
        id="vtk-visualizer-button"
        onclick={handleOpenVisualizer}
        disabled={!hasVisualizer}
        style="display: none"
        aria-label="Open VTK Visualizer"
      ></button>
      <span class="button-text">Visualiz.</span>
    </div>
  {/if}

  <!-- Layout group (auto-layout + undo/redo) -->
  {#if !isParameterEditorOpen}
    <SidebarGroupButton title="Layout">
      {#snippet icon()}
        <GridIcon width="28px" height="28px" />
      {/snippet}
      {#snippet items()}
        <SidebarGroupButtonItem
          label="Horizontal"
          onclick={() => handleAutoLayout('LR')}
        />
        <SidebarGroupButtonItem
          label="Vertical"
          onclick={() => handleAutoLayout('TB')}
        />
        <SidebarGroupButtonItem
          label="Elastic layout"
          disabled={elasticPending}
          onclick={handleElasticLayout}
        />
        <SidebarGroupButtonItem
          label="Undo"
          disabled={!graphHistoryState.canUndo}
          onclick={() => graphHistoryState.undo()}
        />
        <SidebarGroupButtonItem
          label="Redo"
          disabled={!graphHistoryState.canRedo}
          onclick={() => graphHistoryState.redo()}
        />
      {/snippet}
    </SidebarGroupButton>
  {/if}

  <Modal id={reconnectModalId} size="sm">
    <form
      onsubmit={(event) => {
        event.preventDefault()
        void reconnectToRun()
      }}
    >
      <h2>Reconnect to run</h2>
      <label for="reconnect-run-id">Run ID</label>
      <input id="reconnect-run-id" bind:value={reconnectRunId} required />
      <button
        type="submit"
        disabled={runActionPending || !reconnectRunId.trim()}
      >
        Reconnect
      </button>
    </form>
  </Modal>

  <WorkflowArchiveModal
    bind:this={archiveModal}
    getNetwork={() => {
      if (
        archiveSaveGeneration !== graphStackState.generation ||
        graphStackState.canGoBack
      )
        throw new Error(
          'The active workflow changed. Reopen Save Remote Graph.'
        )
      return snapshotWorkflow()
    }}
    onOpen={async (network, source) => {
      await importGraphData(network as Parameters<typeof importGraphData>[0], {
        kind: 'archive',
        source,
      })
    }}
    onSave={(source) => {
      rememberGraphOrigin({ kind: 'archive', source }, archiveSaveGeneration)
      toastState.add({
        message: `Graph saved as ${source.name}`,
        type: 'success',
      })
    }}
  />

  <!-- Import group -->
  {#if !isParameterEditorOpen}
    <SidebarGroupButton title="Import / Export">
      {#snippet icon()}
        <UploadIcon width="30px" height="30px" />
      {/snippet}
      {#snippet items()}
        <SidebarGroupButtonItem
          label="New"
          onclick={newWorkflow}
          disabled={runActionPending || savingGraph}
        />
        <SidebarGroupButtonItem label="Import Graph" onclick={openGraph} />
        {#if desktop}
          <SidebarGroupButtonItem
            label="Link from file"
            onclick={() => insertWorkflow(false)}
          />
          <SidebarGroupButtonItem
            label="Embed a copy"
            onclick={() => insertWorkflow(true)}
          />
          {#if linkedWorkflows.hasLinks}
            <SidebarGroupButtonItem
              label="Reload linked files"
              onclick={reloadLinkedWorkflows}
            />
          {/if}
        {/if}
        <SidebarGroupButtonItem
          label="Import Remote Graph"
          onclick={() => showWorkflowArchive('open')}
          disabled={!canOpenArchive}
        />
        <SidebarGroupButtonItem
          label="Save"
          onclick={() => handleGraphSave()}
          disabled={savingGraph}
        />
        {#if canSaveArchive}
          <SidebarGroupButtonItem
            label="Save Remote Graph"
            onclick={() => showWorkflowArchive('save')}
            disabled={savingGraph}
          />
        {/if}
        <SidebarGroupButtonItem
          label="Download Graph"
          onclick={() => handleGraphSave({ downloadCopy: true })}
          disabled={savingGraph}
        />
        {#if desktop && workflowService.workflowProfileAvailable}
          <SidebarGroupButtonItem
            label="Export with backend configuration"
            onclick={() =>
              handleGraphSave({ downloadCopy: true, includeProfile: true })}
            disabled={savingGraph}
          />
        {:else if !desktop && workflowService.workflowProfileAvailable}
          <SidebarGroupButtonItem
            label="Download Graph without backend configuration"
            onclick={() => handleGraphSave({ downloadCopy: true, includeProfile: false })}
            disabled={savingGraph}
          />
        {/if}
      {/snippet}
    </SidebarGroupButton>
  {/if}

  <!-- Hidden file inputs -->
  <input
    bind:this={importGraphInput}
    data-testid="import-graph-input"
    type="file"
    onchange={loadGraphFromFile}
    accept=".json"
    style="display: none"
  />

  <SidebarGroupButton title="Settings">
    {#snippet icon()}
      <SettingsIcon width="30px" height="30px" />
    {/snippet}
    {#snippet items()}
      <SidebarGroupButtonItem
        label="Frontend Settings"
        onclick={() => frontendSettings?.open()}
      />
      {#if desktop}
        <SidebarGroupButtonItem
          label="Backend Settings"
          disabled={!workflowService.operations.includes('configure')}
          onclick={() => backendSettings?.open()}
        />
        <SidebarGroupButtonItem
          label="Import settings from file"
          onclick={importSettingsFile}
        />
      {:else}
        <SidebarGroupButtonItem
          label="Backend Settings"
          onclick={() => browserBackendSettings?.open()}
        />
      {/if}
    {/snippet}
  </SidebarGroupButton>
  {#if !isParameterEditorOpen}
    <div>
      <EditorActionButton
        title="Configure dashboard"
        onclick={() => openDashboard(true)}
        disabled={runActionPending || graphStackState.canGoBack}
      >
        {#snippet icon()}<DashboardIcon width="30px" height="30px" />{/snippet}
      </EditorActionButton>
      <EditorActionButton
        title="Open dashboard"
        onclick={() => openDashboard(false)}
        disabled={runActionPending || graphStackState.canGoBack}
      >
        {#snippet icon()}<OpenIcon width="30px" height="30px" />{/snippet}
      </EditorActionButton>
    </div>
  {/if}
  {#if desktop}
    <Settings
      bind:this={backendSettings}
      modalId="settings-modal"
      scope="backend"
      onSaveWorkflow={() => handleGraphSave({ root: true })}
    />
  {:else}
    <BrowserBackendSettings
      bind:this={browserBackendSettings}
      onConfigure={() => backendSettings?.open()}
    />
    <Settings
      bind:this={backendSettings}
      modalId="browser-executables-settings-modal"
      scope="backend"
      onSaveWorkflow={() => handleGraphSave({ downloadCopy: true })}
    />
  {/if}
  <Settings
    bind:this={frontendSettings}
    modalId="frontend-settings-modal"
    scope="frontend"
  />
</EditorActions>

<Modal id={outputsModalId} size="lg">
  <h2>{outputsTitle}</h2>
  {#each outputsByNode ?? [] as { key, path, files } (key)}
    <h3>Node {path?.join(' → ') ?? key}</h3>
    <ul class="run-outputs">
      {#each files as artifact (artifact.name)}
        {@const label = artifactAction(artifact)}
        <li>
          <span>{artifact.name}</span>
          {#if label}
            <button
              onclick={() =>
                accessOutput(artifact, outputsRunId, {
                  name: artifact.name,
                  ...(path ? { node_path: path } : { qualified_id: key }),
                })}>{label}</button
            >
          {/if}
          {#if workflowService.operations.includes('artifact')}
            <button
              onclick={() =>
                runAction(async () => {
                  await workflowService.downloadArtifact(
                    outputsRunId,
                    {
                      name: artifact.name,
                      ...(path ? { node_path: path } : { qualified_id: key }),
                    },
                    artifact.artifact_revision
                  )
                })}>Download</button
            >
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p>No outputs reported.</p>
  {/each}
  <button onclick={() => getModal(outputsModalId)?.close()}>Close</button>
</Modal>

<ArtifactPreview bind:this={artifactPreview} />

{#key graphStackState.generation}
  <WorkflowDashboard
    bind:this={dashboard}
    onvisibilitychange={(visible) => (dashboardOpen = visible)}
    beforerun={prepareWorkflowRun}
    onsave={async (layout) => {
      const generation = graphStackState.generation
      if (activeOrigin && !(await handleGraphSave({ dashboards: layout })))
        return false
      if (generation !== graphStackState.generation) return false
      rememberWorkflowMetadata(snapshotWorkflow(layout))
      return true
    }}
    onopen={accessOutput}
  />
{/key}

<style>
  .run-outputs {
    overflow-wrap: anywhere;
  }

  .run-outputs li {
    margin-bottom: 0.6rem;
  }

  .run-outputs button {
    margin-inline-start: 0.5rem;
  }

  .button-container {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 0.3rem 0.3rem;
  }

  .element-label {
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--btn-size);
    height: var(--btn-size);
    background-color: var(--background-color-secondary);
    border: 1px solid grey;
    border-radius: 10px;
    cursor: pointer;
    margin: 0.5rem 0.2rem;
    color: var(--ternary-color);
  }

  .element-label:hover:not(.disabled) {
    border-color: var(--border-color-hover);
  }

  .element-label.disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .button-text {
    font-size: 0.8rem;
    color: var(--ternary-color);
    text-align: center;
    font-weight: bold;
    line-height: 1.2;
    max-width: calc(var(--btn-size) + 15px);
    word-wrap: break-word;
  }
</style>
