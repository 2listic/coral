<script lang="ts">
  import { snapshotRootWorkflow } from '../../stores/graphNavigation.svelte'
  import {
    getEdges,
    getEdgesSnapshot,
    getNodes,
    getNodesSnapshot,
    setNodes,
  } from '../../stores/nodes.svelte'
  import { onMount, tick, untrack } from 'svelte'
  import { getRegistryBackend } from '../../stores/registryStore.svelte'
  import { isNetworkCanvasNode } from '../../graph/networkNodeCanvas'
  import { TypeField } from '../../types/nodeTypes'
  import {
    importGraphFromProtocol,
    parseGraphWithQualifiedIds,
    rememberWorkflowMetadata,
    hasWorkflowExtension,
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
    SavedWorkflowOrigin,
    WorkflowDocument,
    SavedWorkflow,
  } from '../../types/executionService'
  import { linkedWorkflows } from '../../stores/linkedWorkflows.svelte'
  import {
    linkedInterfaceKey,
    linkedInterfaceSelection,
  } from '../../../../protocol/linkedWorkflows'
  import { editorSource } from '../../../../protocol/workflow.mjs'
  import {
    registerActiveWorkflowSaver,
    registerSavedWorkflowOpener,
    registerWorkflowEditorActions,
  } from '../../stores/workflowDesktopSession'
  import LoginForm from '../LoginForm.svelte'
  import SaveProjectForm from '../SaveProjectForm.svelte'
  import { auth } from '../../stores/auth.svelte'
  import Settings from '../SettingsModal.svelte'
  import FrontendSettings from '../FrontendSettings.svelte'
  import {
    browserMockExamples,
    type BrowserMockExample,
  } from '../../demo/browserMockLabels'
  import ProjectsList from '../ProjectsList.svelte'
  import { toastState } from '../../stores/toastsStore.svelte'
  import { graphHistoryState } from '../../stores/graphStack.svelte'
  import UploadIcon from '../icons/UploadIcon.svelte'
  import OpenIcon from '../icons/OpenIcon.svelte'
  import GearIcon from '../icons/GearIcon.svelte'
  import ProjectIcon from '../icons/ProjectIcon.svelte'
  import LoginIcon from '../icons/LoginIcon.svelte'
  import CubeIcon from '../icons/CubeIcon.svelte'
  import BookIcon from '../icons/BookIcon.svelte'
  import { frontendSettingsState } from '../../stores/frontendSettings.svelte'
  import { currentProjectState } from '../../stores/currentProjectStore.svelte'
  import { updateProject } from '../../requests/projects'
  import { WorkflowRequestError } from '../../types/executionService'
  import { chooseAction, confirmAction } from '../../stores/confirmation.svelte'
  import ExecuteIcon from '../icons/ExecuteIcon.svelte'
  import Button from './Button.svelte'
  import SidebarGroupButton from './SidebarGroupButton.svelte'
  import EditorActions from './EditorActions.svelte'
  import EditorActionGroup from './EditorActionGroup.svelte'
  import EditorActionButton from './EditorActionButton.svelte'
  import EditHistoryIcon from '../icons/EditHistoryIcon.svelte'
  import SuccessIcon from '../icons/SuccessIcon.svelte'
  import LinkIcon from '../icons/LinkIcon.svelte'
  import LatestRunIcon from '../icons/LatestRunIcon.svelte'
  import EditorBreadcrumb from './EditorBreadcrumb.svelte'
  import SidebarGroupButtonItem from './SidebarGroupButtonItem.svelte'
  import { graphStackState } from '../../stores/graphStack.svelte'
  import { canvasRunState } from '../../stores/canvasRun.svelte'
  import { workflowExecutionKey } from '../../graph/workflowExecutionKey'
  import GridIcon from '../icons/GridIcon.svelte'
  import {
    useNodesInitialized,
    useSvelteFlow,
    useViewportInitialized,
  } from '@xyflow/svelte'
  import { parameterNodeEditorState } from '../../stores/parameterNodeEditor.svelte'
  import {
    obsolete,
    workflowService,
  } from '../../stores/workflowService.svelte'

  import WorkflowDashboard from '../WorkflowDashboard.svelte'
  import ArtifactPreview from '../ArtifactPreview.svelte'
  import { artifactPreviewKind } from '../../dashboard/artifactPreview'
  import {
    dashboardKey,
    parseDashboards,
    readDashboards,
    type DashboardDocument,
  } from '../../dashboard/model'
  import {
    dashboardLayoutError,
    mergeDashboardLayout,
  } from '../../dashboard/layout'
  import {
    dashboardReferences,
    linkedDashboardEdits,
    mountLinkedDashboardViews,
    type SubnetworkDashboardTemplate,
  } from '../../dashboard/templates'
  import { registerDashboardSession } from '../../dashboard/desktopSession'

  let { dashboardOpen = $bindable(false) }: { dashboardOpen?: boolean } =
    $props()
  let dashboard = $state<ReturnType<typeof WorkflowDashboard>>()
  let artifactPreview: ReturnType<typeof ArtifactPreview>

  const { fitView, getInternalNode, setViewport } = useSvelteFlow()
  const desktop = Boolean(window.electron)
  const nodesInitialized = useNodesInitialized()
  const viewportInitialized = useViewportInitialized()
  let fitImportedGeneration = $state<number>()

  $effect(() => {
    const generation = fitImportedGeneration
    if (generation === undefined) return
    if (
      generation !== graphStackState.generation ||
      graphStackState.canGoBack
    ) {
      fitImportedGeneration = undefined
      return
    }
    if (!nodesInitialized.current || !viewportInitialized.current) return
    fitImportedGeneration = undefined
    untrack(() => void fitView({ maxZoom: 1 }))
  })

  const loginModalId = 'login-modal'
  let backendSettings = $state<ReturnType<typeof Settings>>()
  let frontendSettings = $state<ReturnType<typeof FrontendSettings>>()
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
  let graphOrigin = $state<{
    origin: SavedWorkflowOrigin
    generation: number
  }>()
  const activeOrigin = $derived(
    graphOrigin?.generation === graphStackState.generation
      ? graphOrigin.origin
      : undefined
  )
  let savingGraph = $state(false)
  let insertedWorkflowGeneration: number | undefined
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
  const hasLatestRunActions = $derived(
    (
      [
        'status',
        'outputs',
        schedulingOperation,
        'cancel',
        'export_run_bash',
        'replay',
      ] as const
    ).some((operation) => workflowService.operations.includes(operation))
  )
  let hasRemoteServer = $derived(
    Boolean(frontendSettingsState.projectServerUrl)
  )
  let hasVisualizer = $derived(Boolean(frontendSettingsState.visualizerUrl))
  let isParameterEditorOpen = $derived(parameterNodeEditorState.isOpen)

  const token = $derived(auth.token)
  const username = $derived(auth.username)
  const loginTitle = $derived(token ? `Log out (${username})` : 'Login')

  let inspectFile = false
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

  const runAction = async (action: () => Promise<void>, propagate = false) => {
    if (runActionPending) {
      if (propagate) throw new Error('Another editor action is still running.')
      return
    }
    runActionPending = true
    try {
      await action()
    } catch (error) {
      if (propagate) throw error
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
        (getNodes().length ||
          graphStackState.canGoBack ||
          workflowService.runs.length) &&
        !(await confirmAction({
          title: 'Load demo example?',
          message:
            'Loading an example replaces the graph, clears the run list and selects its demo backend.',
          confirmText: 'Load example',
          cancelText: 'Keep current graph',
        }))
      )
        return
      await frontendSettings?.loadExample(example)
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

  const exportLatestRun = () =>
    runAction(async () => {
      if (latestRun?.state !== 'succeeded') return
      const { run_id } = latestRun
      const script = await workflowService.exportRunBash(run_id)
      downloadBrowserFile(
        new Blob([script], { type: 'text/x-shellscript;charset=utf-8' }),
        run_id + '-replay.sh'
      )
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
    origin?: SavedWorkflowOrigin,
    announce = true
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
    if (workflowService.inspectingWorkflow)
      toastState.add({
        message:
          'Inspecting offline. Use Run → Activate workflow to enable the backend.',
      })
    else if (announce) toastState.add({ message: 'New graph was loaded' })
    if (getNodes().length) {
      const generation = graphStackState.generation
      await tick()
      if (generation === graphStackState.generation)
        fitImportedGeneration = generation
    }
    return invalidEdges
  }

  const activateWorkflow = () =>
    runAction(async () => {
      const generation = graphStackState.generation
      const document = workflowService.saveBrowserDocument(
        snapshotWorkflow(),
        true
      )
      const revision = graphHistoryState.revision
      if (
        !(await confirmAction({
          title: 'Activate workflow?',
          message:
            'Only activate workflows you trust. Discovery sends program settings to the connected backend and can run registration commands with the execution account’s permissions.',
          details: document.backend_configuration
            ? {
                label: 'Review backend profile',
                text: JSON.stringify(document.backend_configuration, null, 2),
              }
            : undefined,
          confirmText: 'Activate',
        })) ||
        generation !== graphStackState.generation ||
        revision !== graphHistoryState.revision ||
        !workflowService.inspectingWorkflow
      )
        return
      const network = await workflowService.openBrowserDocument(document)
      await importGraphData(
        network as Parameters<typeof importGraphData>[0],
        activeOrigin
      )
    })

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
        const attempt = desktop
          ? undefined
          : workflowService.beginBrowserImport()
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
          : await workflowService.openBrowserDocument(
              document,
              attempt,
              undefined,
              inspectFile ? 'inspect' : 'import'
            )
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
    inspectFile = false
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
      if (layoutedNodes.length) {
        await tick()
        await fitView({ maxZoom: 1 })
      }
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

  const submitDashboardRun = (
    draft: WorkflowDocument,
    request: Parameters<typeof workflowService.submitDashboardRun>[0],
    consent?: string
  ) =>
    canvasRunState.track(
      graphStackState.generation,
      workflowExecutionKey(draft),
      'submit',
      () => workflowService.submitDashboardRun(request, consent)
    )

  /**
   * Says why the dashboard cannot open now.
   * @returns The reason, or undefined when the dashboard can open
   */
  export function dashboardUnavailableReason(): string | undefined {
    if (graphStackState.canGoBack)
      return `dashboards belong to the whole workflow, go back to ${graphStackState.breadcrumbs[0]}`
    if (isParameterEditorOpen) return 'close the Parameters editor first'
    if (runActionPending) return 'available when the current action finishes'
    return undefined
  }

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
    await dashboard.open(
      snapshotWorkflow(),
      label,
      configure,
      view,
      runId ?? canvasRunState.runId(graphStackState.generation)
    )
  }

  export function openDashboard(configure = false) {
    if (dashboardUnavailableReason() !== undefined) return
    return runAction(() => showDashboard(configure))
  }

  onMount(() => {
    const timer = setInterval(() => void linkedWorkflows.poll(), 900)
    return () => clearInterval(timer)
  })

  const localLinkParent = async () => {
    if (activeOrigin?.kind === 'archive')
      throw new Error(
        'Save a local copy of the parent workflow before linking a file.'
      )
    if (!activeOrigin && !(await handleGraphSave())) return
    return activeOrigin?.kind === 'local' ? activeOrigin.source : undefined
  }

  const insertWorkflow = (embed: boolean, propagate = false) =>
    runAction(async () => {
      if (graphStackState.canGoBack) {
        warnSavingFromSubnetwork()
        return
      }
      const generation = graphStackState.generation
      const source = await window.electron.workflow.openWorkflow()
      if (!source || generation !== graphStackState.generation) return
      let parent =
        activeOrigin?.kind === 'local' ? activeOrigin.source : undefined
      if (!embed && !parent) parent = await localLinkParent()
      if (
        (!embed && !parent) ||
        generation !== graphStackState.generation ||
        graphStackState.canGoBack
      )
        return
      await linkedWorkflows.insert(source.source, parent, embed)
      insertedWorkflowGeneration = generation
      toastState.add({
        message: embed ? 'Embedded workflow copy' : 'Linked workflow file',
        type: 'success',
      })
    }, propagate)

  const selectedGroup = $derived.by(() => {
    const selected = getNodes().filter((node) => node.selected)
    const group = selected[0]
    if (
      selected.length === 1 &&
      isNetworkCanvasNode(group) &&
      group.data.type === TypeField.CORAL_NETWORK &&
      !group.data.value?.linked_workflow
    )
      return group
  })

  const exportGroup = () =>
    runAction(async () => {
      const group = selectedGroup
      if (!group) return
      const path = graphStackState.nodePath(group.id, group.data.stable_id)
      const generation = graphStackState.generation
      const name =
        group.data.name?.replace(/[^\p{L}\p{N}._ -]/gu, '_') || 'subnetwork'
      const defaultPath = await window.electron.workflow.saveDefault(
        `${name}.network.json`
      )
      const target: LocalWorkflowTarget | null = await window.electron.invoke(
        'pick-save-path',
        { defaultPath, title: 'Export selected subnetwork' }
      )
      if (
        !target ||
        generation !== graphStackState.generation ||
        selectedGroup !== group
      )
        return
      const { source, replace } = await linkedWorkflows.exportGroup(
        path,
        target
      )
      if (generation !== graphStackState.generation) return
      if (activeOrigin?.kind === 'archive') {
        toastState.add({
          message: `Exported ${source.fileName}. Save the parent locally to link files.`,
          type: 'success',
        })
        return
      }
      const link = await confirmAction({
        title: 'Replace embedded subnetwork?',
        message: `Exported ${source.fileName}. Linking it will write future edits to this file.${activeOrigin ? '' : ' Save the parent workflow first to store a relative link.'}`,
        confirmText: 'Replace with link',
        cancelText: 'Keep embedded',
      })
      if (!link || generation !== graphStackState.generation) return
      if (
        !activeOrigin &&
        !(await handleGraphSave({ root: true, newFileOnly: true }))
      )
        return
      if (activeOrigin?.kind !== 'local') return
      const { directory, fileName } = activeOrigin.source
      await replace({ directory, fileName })
      toastState.add({
        message:
          'Linked exported subnetwork. Save the parent to keep this link.',
        type: 'success',
      })
    })

  const newLinkedWorkflow = (propagate = false) =>
    runAction(async () => {
      if (graphStackState.canGoBack) {
        warnSavingFromSubnetwork()
        return
      }
      const generation = graphStackState.generation
      const parent = await localLinkParent()
      if (
        !parent ||
        generation !== graphStackState.generation ||
        graphStackState.canGoBack
      )
        return
      const defaultPath = await window.electron.workflow.saveDefault(
        'new-linked-workflow.network.json'
      )
      const target: LocalWorkflowTarget | null = await window.electron.invoke(
        'pick-save-path',
        { defaultPath, title: 'Save new linked workflow' }
      )
      if (
        !target ||
        generation !== graphStackState.generation ||
        graphStackState.canGoBack
      )
        return

      const { registry } = workflowService.saveDocument(snapshotWorkflow())
      const document = {
        version: 1,
        registry,
        registries: { [registry]: {} },
        workflow: { nodes: {}, edges: {} },
      }
      const source = await window.electron.workflow.saveLocal(
        target,
        JSON.stringify(document, null, 2),
        null
      )
      try {
        if (
          generation !== graphStackState.generation ||
          graphStackState.canGoBack
        )
          throw new Error('The active workflow changed.')
        await linkedWorkflows.insert(source, parent, false)
        insertedWorkflowGeneration = generation
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        throw new Error(
          `${source.fileName} was saved. ${message} Use Link from file to attach it.`
        )
      }
      await tick()
      await fitView({ maxZoom: 1 })
      toastState.add({
        message: 'Created and linked a new workflow',
        type: 'success',
      })
    }, propagate)

  const reloadLinkedWorkflows = (propagate = false) =>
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
    }, propagate)
  onMount(() =>
    registerWorkflowEditorActions(async (operation) => {
      if (operation === 'new_link') await newLinkedWorkflow(true)
      else if (operation === 'link' || operation === 'embed')
        await insertWorkflow(operation === 'embed', true)
      else if (operation === 'reload_links') await reloadLinkedWorkflows(true)
      else if (operation === 'layout_elastic') await handleElasticLayout()
      else
        await handleAutoLayout(operation === 'layout_horizontal' ? 'LR' : 'TB')
    })
  )
  onMount(() =>
    registerDashboardSession({
      state: () => dashboard?.desktopState() ?? { shown: false },
      step: async (direction) =>
        (await dashboard?.restoreLayout(direction)) ?? false,
      chooseInput: async (path) =>
        (await dashboard?.chooseDashboardInput(path)) ?? null,
      prepareRun: (revision) => {
        if (!dashboard) throw new Error('Open the dashboard to prepare a run.')
        return dashboard.prepareDashboardRun(revision)
      },
      submitRun: (draft, consent) => {
        if (!dashboard) throw new Error('Open the dashboard to submit a run.')
        return dashboard.submitDashboardRun(draft, consent)
      },
      draftOpen: () => dashboard?.draftOpen() ?? false,
      show: (view, runId) => showDashboard(false, view, runId),
      refresh: async (source) => {
        if (source) await dashboard?.refreshWorkflow(source)
      },
      openArtifact: async (artifact, runId, source) => {
        await openOutput(artifact, runId, source)
      },
    })
  )
  onMount(() =>
    registerSavedWorkflowOpener(async (document, origin) => {
      const network = await workflowService.openSavedDocument(document, origin)
      const invalidEdges = await importGraphData(
        network as Parameters<typeof importGraphData>[0],
        origin,
        false
      )
      await dashboard?.refreshWorkflow(snapshotCanvasWorkflow())
      return invalidEdges
    })
  )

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
    origin: SavedWorkflowOrigin,
    generation = graphStackState.generation
  ) => {
    if (generation === graphStackState.generation)
      graphOrigin = { origin, generation }
  }

  const handleGraphSave = async ({
    downloadCopy = false,
    includeProfile = !desktop,
    browserSettings,
    interfaceGroup,
    dashboards,
    root = false,
    newFileOnly = false,
    overwriteRevision,
  }: {
    downloadCopy?: boolean
    includeProfile?: boolean | 'preserve'
    browserSettings?: Parameters<typeof workflowService.saveBrowserProfile>[1]
    interfaceGroup?: string | null
    dashboards?: DashboardDocument
    root?: boolean
    newFileOnly?: boolean
    overwriteRevision?: string
  } = {}) => {
    if (savingGraph) return false
    if (graphStackState.canGoBack && !root) {
      warnSavingFromSubnetwork()
      return false
    }
    const generation = graphStackState.generation
    const origin =
      downloadCopy || workflowService.inspectingWorkflow
        ? undefined
        : activeOrigin
    savingGraph = true
    try {
      return await canvasActivityState.track('Saving workflow', async () => {
        if (!desktop && origin?.kind !== 'archive') {
          const network = snapshotWorkflow(dashboards)
          const filename = `${currentProjectState.name || 'graph'}.json`
          if (browserSettings)
            return workflowService.saveBrowserProfile(
              network,
              browserSettings,
              filename
            )
          const data = workflowService.saveBrowserDocument(
            network,
            Boolean(includeProfile)
          )
          downloadBrowserFile(
            new Blob([JSON.stringify(data, null, 2)], {
              type: 'application/json',
            }),
            filename
          )
          return true
        }
        if (desktop && !downloadCopy) await linkedWorkflows.sync()
        if (origin?.kind === 'archive') {
          const { location_id, configuration_digest, name, revision } =
            origin.source
          const source = await workflowService.writeWorkflow(
            location_id,
            configuration_digest,
            name,
            root ? snapshotRootWorkflow() : snapshotWorkflow(dashboards),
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
        const network = root
          ? snapshotRootWorkflow()
          : snapshotWorkflow(dashboards)
        const document = downloadCopy
          ? workflowService.savePortableDocument(network, includeProfile)
          : await workflowService.saveLocalDocument(network, target)
        const selected = linkedInterfaceSelection(document, interfaceGroup)
        if (interfaceGroup !== undefined) {
          const extensions = { ...document.extensions }
          if (selected) extensions[linkedInterfaceKey] = selected.key
          else delete extensions[linkedInterfaceKey]
          if (Object.keys(extensions).length) document.extensions = extensions
          else delete document.extensions
        }
        const source = await window.electron.workflow.saveLocal(
          target,
          JSON.stringify(document, null, 2),
          newFileOnly ? null : (overwriteRevision ?? origin?.source.revision)
        )
        if (!downloadCopy) {
          rememberGraphOrigin({ kind: 'local', source }, generation)
          if (
            interfaceGroup !== undefined &&
            generation === graphStackState.generation
          )
            rememberWorkflowMetadata({
              ...network,
              extensions: document.extensions,
            })
          if (insertedWorkflowGeneration === generation)
            insertedWorkflowGeneration = undefined
        }
        toastState.add({
          message: `Graph saved in ${source.directory}. Backend configuration ${!document.backend_configuration ? 'omitted' : 'path' in document.backend_configuration ? 'referenced' : 'embedded'}.`,
        })
        return true
      })
    } catch (error) {
      if (origin?.kind === 'local' && isWorkflowSaveConflict(error)) {
        const latest = await readDashboardFile(origin.source)
        const answer = await resolveSaveConflict(origin.source.fileName)
        if (generation !== graphStackState.generation) return false
        if (answer === 'confirm') {
          savingGraph = false
          return await handleGraphSave({
            downloadCopy: true,
            includeProfile: true,
            interfaceGroup,
            dashboards,
            root,
            newFileOnly: true,
          })
        }
        if (answer === 'alternative') {
          await runAction(async () => {
            const opened = await readDashboardFile(origin.source)
            const previous = { kind: 'local', source: opened.source } as const
            const network = await workflowService.openSavedDocument(
              JSON.parse(opened.content),
              previous
            )
            await importGraphData(
              network as Parameters<typeof importGraphData>[0],
              previous
            )
          })
        }
        if (answer === 'overwrite') {
          savingGraph = false
          return await handleGraphSave({
            includeProfile,
            interfaceGroup,
            dashboards,
            root,
            overwriteRevision: latest.source.revision,
          })
        }
        return false
      }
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

  onMount(() =>
    registerActiveWorkflowSaver({
      write: (copy, includeProfile, interfaceGroup) =>
        handleGraphSave({
          downloadCopy: copy,
          newFileOnly: copy,
          includeProfile,
          interfaceGroup,
        }),
      preview: (copy) => ({
        target:
          !copy && activeOrigin
            ? $state.snapshot(activeOrigin)
            : { kind: 'choose_local_file' },
        linked_sources: copy ? [] : linkedWorkflows.sourcesToSave(),
      }),
    })
  )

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

  async function saveDashboardFile(
    target: LocalWorkflowSource,
    before: DashboardDocument,
    layout: DashboardDocument
  ) {
    const { content, source } = await readDashboardFile(target)
    const document = JSON.parse(content) as SavedWorkflow & {
      extensions?: Record<string, unknown>
    }
    if (!document.workflow?.nodes || !document.workflow.edges)
      throw new Error(
        'The saved file is no longer a Coral workflow. Your edits are still open.'
      )
    const current = readDashboards(document.extensions?.[dashboardKey])
    try {
      const merged = mergeDashboardLayout(before, layout, current)
      const error = dashboardLayoutError(merged)
      if (
        !parseDashboards(merged) ||
        (error && error !== dashboardLayoutError(current))
      )
        throw new Error(
          error ??
            'The dashboard changes conflict with the saved layout. Your edits are still open.'
        )
      document.extensions = { ...document.extensions, [dashboardKey]: merged }
      const saved = await window.electron.workflow.saveLocal(
        source,
        JSON.stringify(document, null, 2),
        source.revision
      )
      return { source: saved, dashboard: merged }
    } catch (error) {
      if (!isWorkflowSaveConflict(error)) throw error
      const latest = await readDashboardFile(target)
      const latestDocument = JSON.parse(latest.content) as typeof document
      const latestLayout = readDashboards(
        latestDocument.extensions?.[dashboardKey]
      )
      const answer = await resolveSaveConflict(source.fileName)
      if (answer === 'cancel') throw error
      if (answer === 'overwrite') {
        const merged = mergeDashboardLayout(before, layout, latestLayout, true)
        const diagnostic = dashboardLayoutError(merged)
        if (
          !parseDashboards(merged) ||
          (diagnostic && diagnostic !== dashboardLayoutError(latestLayout))
        )
          throw new Error(diagnostic ?? 'The dashboard layout is invalid.')
        latestDocument.extensions = {
          ...latestDocument.extensions,
          [dashboardKey]: merged,
        }
        const saved = await window.electron.workflow.saveLocal(
          latest.source,
          JSON.stringify(latestDocument, null, 2),
          latest.source.revision
        )
        return { source: saved, dashboard: merged }
      }
      if (answer === 'confirm') {
        const copyName = source.fileName.replace(/(\.json)?$/i, '-copy.json')
        const copy = (await window.electron.invoke('pick-save-path', {
          defaultPath: `${source.directory}/${copyName}`,
        })) as LocalWorkflowTarget | undefined
        if (!copy) throw error
        const output = {
          ...document,
          extensions: { ...document.extensions, [dashboardKey]: layout },
        }
        await window.electron.workflow.saveLocal(
          copy,
          JSON.stringify(output, null, 2),
          null
        )
        toastState.add({ message: `Dashboard copy saved as ${copy.fileName}` })
      }
      return {
        source: latest.source,
        dashboard: latestLayout,
      }
    }
  }

  function readDashboardFile(source: LocalWorkflowTarget) {
    return window.electron.workflow.readLocal(
      `${source.directory}/${source.fileName}`
    )
  }

  function isWorkflowSaveConflict(error: unknown) {
    return error instanceof Error && /changed on disk/u.test(error.message)
  }

  function resolveSaveConflict(fileName: string) {
    return chooseAction({
      title: 'Workflow changed on disk',
      message: `${fileName} was updated after you opened it.`,
      confirmText: 'Save a copy',
      alternativeText: 'Reopen file',
      overwriteText: 'Overwrite',
      cancelText: 'Keep draft',
    })
  }

  async function saveDashboard(
    layout: DashboardDocument,
    before: DashboardDocument,
    templates: SubnetworkDashboardTemplate[]
  ) {
    const generation = graphStackState.generation
    const origin = activeOrigin
    const baseline = dashboardReferences(before)
    let parent = dashboardReferences(layout, baseline)
    for (const edit of linkedDashboardEdits(before, layout, templates)) {
      const saved = await saveDashboardFile(
        edit.source,
        edit.base,
        edit.document
      )
      for (const template of templates) {
        if (
          template.source?.directory === edit.source.directory &&
          template.source?.fileName === edit.source.fileName
        ) {
          template.source = saved.source
          template.document = saved.dashboard
        }
      }
    }
    if (JSON.stringify(parent) !== JSON.stringify(baseline)) {
      // A template can refer to a group inserted since the last graph save,
      // including a copied dashboard with no linked_source of its own.
      const needsGraphSave = Object.entries(parent.views).some(
        ([id, view]) =>
          (view.linked_source && !baseline.views[id]?.linked_source) ||
          (insertedWorkflowGeneration === generation && !baseline.views[id])
      )
      if (origin?.kind === 'local' && !needsGraphSave) {
        const saved = await saveDashboardFile(origin.source, baseline, parent)
        rememberGraphOrigin({ kind: 'local', source: saved.source }, generation)
        parent = saved.dashboard
      } else if (origin && !(await handleGraphSave({ dashboards: parent })))
        return false as const
    }
    if (generation !== graphStackState.generation) return false as const
    rememberWorkflowMetadata(snapshotWorkflow(parent))
    return mountLinkedDashboardViews(parent, templates, (path) =>
      Object.values(layout.views).flatMap(({ linked_source, panels }) =>
        JSON.stringify(linked_source?.node_path) === JSON.stringify(path)
          ? panels.flatMap(({ items }) =>
              items.flatMap((item) =>
                item.kind === 'inputs' ? (item.fields ?? []) : []
              )
            )
          : []
      )
    )
  }
</script>

{#snippet graphActions(disabled: boolean)}
  <EditorActionGroup label="Project server">
    <EditorActionButton
      title={loginTitle}
      onclick={handleLoginLogout}
      disabled={disabled || !hasRemoteServer}
    >
      {#snippet icon()}
        <LoginIcon width="24px" height="24px" />
      {/snippet}
    </EditorActionButton>
    <SidebarGroupButton
      title="Project"
      disabled={disabled || !hasRemoteServer || !token}
    >
      {#snippet icon()}
        <ProjectIcon width="24px" height="24px" />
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
  </EditorActionGroup>

  {#if !isParameterEditorOpen}
    {#if !desktop}
      <EditorActionGroup>
        <SidebarGroupButton title="Examples" {disabled}>
          {#snippet icon()}
            <BookIcon width="24px" height="24px" />
          {/snippet}
          {#snippet items()}
            {#each Object.keys(browserMockExamples) as example (example)}
              <SidebarGroupButtonItem
                label={browserMockExamples[example as BrowserMockExample]}
                onclick={() => loadDemoExample(example as BrowserMockExample)}
                disabled={runActionPending}
              />
            {/each}
          {/snippet}
        </SidebarGroupButton>
      </EditorActionGroup>
    {/if}
    <EditorActionGroup label="Run controls">
      {#if workflowService.inspectingWorkflow}
        <EditorActionButton
          title="Activate workflow"
          onclick={activateWorkflow}
          disabled={disabled ||
            runActionPending ||
            graphStackState.canGoBack ||
            savingGraph}
        >
          {#snippet icon()}
            <OpenIcon width="24px" height="24px" />
          {/snippet}
        </EditorActionButton>
      {/if}
      <EditorActionButton
        title="Run"
        onclick={handleExecution}
        disabled={disabled ||
          runActionPending ||
          (!desktop && !workflowService.operations.includes('submit'))}
      >
        {#snippet icon()}
          <ExecuteIcon width="24px" height="24px" />
        {/snippet}
      </EditorActionButton>
      {#if workflowService.operations.includes('validate')}
        <EditorActionButton
          title="Validate"
          onclick={() => handleGraphAction('validate')}
          disabled={disabled || runActionPending}
        >
          {#snippet icon()}
            <SuccessIcon width="20px" />
          {/snippet}
        </EditorActionButton>
      {/if}
      {#if hasLatestRunActions}
        <SidebarGroupButton title="Latest run" {disabled}>
          {#snippet icon()}
            <LatestRunIcon />
          {/snippet}
          {#snippet items()}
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
            {#if workflowService.operations.includes('export_run_bash')}
              <SidebarGroupButtonItem
                label="Export replay script"
                onclick={exportLatestRun}
                disabled={runActionPending || latestRun?.state !== 'succeeded'}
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
      {/if}
    </EditorActionGroup>

    <EditorActionGroup label="Edit">
      <EditorActionButton
        title="Undo"
        disabled={disabled || !graphHistoryState.canUndo}
        onclick={() => graphHistoryState.undo()}
      >
        {#snippet icon()}
          <EditHistoryIcon />
        {/snippet}
      </EditorActionButton>
      <EditorActionButton
        title="Redo"
        disabled={disabled || !graphHistoryState.canRedo}
        onclick={() => graphHistoryState.redo()}
      >
        {#snippet icon()}
          <EditHistoryIcon redo />
        {/snippet}
      </EditorActionButton>
      <SidebarGroupButton title="Layout" {disabled}>
        {#snippet icon()}
          <GridIcon width="24px" height="24px" />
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
        {/snippet}
      </SidebarGroupButton>
    </EditorActionGroup>

    <EditorActionGroup label="Workflow files">
      <SidebarGroupButton title="File" {disabled}>
        {#snippet icon()}
          <UploadIcon width="24px" height="24px" />
        {/snippet}
        {#snippet items()}
          <SidebarGroupButtonItem
            label="New"
            onclick={newWorkflow}
            disabled={runActionPending || savingGraph}
          />
          <SidebarGroupButtonItem label="Import Graph" onclick={openGraph} />
          {#if !desktop}
            <SidebarGroupButtonItem
              label="Inspect offline"
              onclick={() => {
                inspectFile = true
                importGraphInput?.click()
              }}
            />
          {/if}
          <SidebarGroupButtonItem
            label="Save"
            onclick={() => handleGraphSave()}
            disabled={savingGraph}
          />
          <SidebarGroupButtonItem
            label="Download Graph"
            onclick={() => handleGraphSave({ downloadCopy: true })}
            disabled={savingGraph}
          />
          {#if workflowService.workflowProfileAvailable}
            <SidebarGroupButtonItem
              label={desktop
                ? 'Export with backend configuration'
                : 'Download Graph without backend configuration'}
              onclick={() =>
                handleGraphSave({
                  downloadCopy: true,
                  includeProfile: desktop,
                })}
              disabled={savingGraph}
            />
          {/if}
          <SidebarGroupButtonItem
            label={desktop ? 'Import Remote Graph' : 'Open backend workflow'}
            onclick={() => showWorkflowArchive('open')}
            disabled={!canOpenArchive}
          />
          {#if canSaveArchive}
            <SidebarGroupButtonItem
              label={desktop ? 'Save Remote Graph' : 'Save to backend'}
              onclick={() => showWorkflowArchive('save')}
              disabled={savingGraph}
            />
          {/if}
        {/snippet}
      </SidebarGroupButton>
      {#if desktop}
        <SidebarGroupButton title="Linked workflows" {disabled}>
          {#snippet icon()}
            <LinkIcon />
          {/snippet}
          {#snippet items()}
            <SidebarGroupButtonItem
              label="New linked workflow"
              onclick={() => newLinkedWorkflow()}
              disabled={runActionPending ||
                savingGraph ||
                graphStackState.canGoBack}
            />
            <SidebarGroupButtonItem
              label="Link from file"
              onclick={() => insertWorkflow(false)}
            />
            <SidebarGroupButtonItem
              label="Embed a copy"
              onclick={() => insertWorkflow(true)}
            />
            <SidebarGroupButtonItem
              label="Export selected subnetwork"
              onclick={exportGroup}
              disabled={!selectedGroup || runActionPending || savingGraph}
            />
            {#if linkedWorkflows.hasLinks}
              <SidebarGroupButtonItem
                label="Reload linked files"
                onclick={() => reloadLinkedWorkflows()}
              />
            {/if}
            {#if !graphStackState.canGoBack && activeOrigin?.kind !== 'archive'}
              {#if selectedGroup}
                <SidebarGroupButtonItem
                  label="Save with selected subnetwork as linked interface"
                  onclick={() =>
                    selectedGroup &&
                    handleGraphSave({
                      interfaceGroup:
                        selectedGroup.data.stable_id ?? selectedGroup.id,
                    })}
                  disabled={runActionPending || savingGraph}
                />
              {/if}
              {#if hasWorkflowExtension(linkedInterfaceKey)}
                <SidebarGroupButtonItem
                  label="Clear linked interface and save"
                  onclick={() => handleGraphSave({ interfaceGroup: null })}
                  disabled={runActionPending || savingGraph}
                />
              {/if}
            {/if}
          {/snippet}
        </SidebarGroupButton>
      {/if}
    </EditorActionGroup>
    <EditorActionGroup>
      <EditorActionButton
        title="Open VTK Visualizer"
        onclick={handleOpenVisualizer}
        disabled={disabled || !hasVisualizer}
      >
        {#snippet icon()}
          <CubeIcon width="24px" height="24px" />
        {/snippet}
      </EditorActionButton>
    </EditorActionGroup>
  {/if}

  <!-- Hidden file inputs -->
  <input
    bind:this={importGraphInput}
    data-testid="import-graph-input"
    type="file"
    onclick={() => {
      if (importGraphInput) importGraphInput.value = ''
    }}
    onchange={loadGraphFromFile}
    accept=".json"
    style="display: none"
  />

  <EditorActionGroup>
    <SidebarGroupButton title="Settings" {disabled}>
      {#snippet icon()}
        <GearIcon width="24px" height="24px" />
      {/snippet}
      {#snippet items()}
        <SidebarGroupButtonItem
          label="Frontend Settings"
          onclick={() => frontendSettings?.open()}
        />
        {#if workflowService.workflowProgramsAvailable || workflowService.operations.includes('configure')}
          <SidebarGroupButtonItem
            label={workflowService.workflowProgramsAvailable
              ? 'Workflow programs'
              : 'Backend Settings'}
            onclick={() => backendSettings?.open()}
          />
        {/if}
        {#if desktop}
          <SidebarGroupButtonItem
            label="Import settings from file"
            onclick={importSettingsFile}
          />
        {/if}
      {/snippet}
    </SidebarGroupButton>
  </EditorActionGroup>
{/snippet}

<EditorActions label="Workflow actions">
  {@render graphActions(false)}
  <EditorBreadcrumb
    current="graph-editor"
    disabledReason={dashboardUnavailableReason()}
    navigate={(view) => openDashboard(view === 'dashboard-editor')}
  />
</EditorActions>

<WorkflowArchiveModal
  bind:this={archiveModal}
  getNetwork={() => {
    if (
      archiveSaveGeneration !== graphStackState.generation ||
      graphStackState.canGoBack
    )
      throw new Error('The active workflow changed. Reopen Save Remote Graph.')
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
<Settings
  bind:this={backendSettings}
  modalId="settings-modal"
  scope="backend"
  onSaveWorkflow={(browserSettings) =>
    handleGraphSave(
      desktop ? { root: true } : { downloadCopy: true, browserSettings }
    )}
/>
<FrontendSettings bind:this={frontendSettings} />

<Modal id={loginModalId}>
  <LoginForm modalId={loginModalId} />
</Modal>
<Modal id={saveProjectModalId} size="sm">
  <SaveProjectForm modalId={saveProjectModalId} />
</Modal>
<Modal id={projectsModalId}>
  <ProjectsList modalId={projectsModalId} />
</Modal>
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
    <Button
      type="submit"
      variant="action"
      size="small"
      disabled={runActionPending || !reconnectRunId.trim()}>Reconnect</Button
    >
  </form>
</Modal>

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
            <Button
              size="small"
              onclick={() =>
                accessOutput(artifact, outputsRunId, {
                  name: artifact.name,
                  ...(path ? { node_path: path } : { qualified_id: key }),
                })}>{label}</Button
            >
          {/if}
          {#if workflowService.operations.includes('artifact')}
            <Button
              size="small"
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
                })}>Download</Button
            >
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p>No outputs reported.</p>
  {/each}
  <Button size="small" onclick={() => getModal(outputsModalId)?.close()}
    >Close</Button
  >
</Modal>

<ArtifactPreview bind:this={artifactPreview} />

{#key graphStackState.generation}
  <WorkflowDashboard
    bind:this={dashboard}
    {graphActions}
    onvisibilitychange={(visible) => (dashboardOpen = visible)}
    beforerun={prepareWorkflowRun}
    submitrun={submitDashboardRun}
    onsave={saveDashboard}
    onopen={accessOutput}
    localDirectory={activeOrigin?.kind === 'local'
      ? activeOrigin.source.directory
      : undefined}
    onopencsv={(name, content) => artifactPreview.openLocalCsv(name, content)}
    onopenvideo={(name, content) =>
      artifactPreview.openLocalVideo(name, content)}
  />
{/key}

<style>
  .run-outputs {
    overflow-wrap: anywhere;
  }

  .run-outputs li {
    margin-bottom: 0.6rem;
  }

  .run-outputs :global(button) {
    margin-inline-start: 0.5rem;
  }
</style>
