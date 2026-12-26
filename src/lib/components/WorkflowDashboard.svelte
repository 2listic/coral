<script lang="ts">
  import { onDestroy, tick, type Snippet } from 'svelte'
  import { SvelteMap, SvelteSet } from 'svelte/reactivity'
  import {
    displayNumber,
    isFigure,
    minimumGridWidth,
    playerPosition,
  } from '../dashboard/player'
  import './dashboardPlayer.css'
  import { GridStack } from 'gridstack'
  import 'gridstack/dist/gridstack.min.css'
  import {
    canLinkDashboard,
    dashboardKey,
    type DashboardInputSource,
    parseDashboards,
    readDashboards,
    validGridPosition,
    type ArtifactSource,
    type DashboardDocument,
    type DashboardItem,
    type DashboardPanel,
    type DashboardTextStyle,
    type DashboardValueSource,
    type GridPosition,
  } from '../dashboard/model'
  import {
    dashboardNodeAtPath,
    dashboardNodeContext,
    dashboardOutputSections,
  } from '../dashboard/workflowPorts'
  import {
    dashboardArtifactCatalog,
    dashboardPortCatalog,
  } from '../dashboard/catalog'
  import {
    dashboardArtifactKey as artifactKey,
    dashboardFileDisplay as displayForFile,
    dashboardReferenceDiagnostics,
    newDashboardReferenceError,
  } from '../dashboard/references'
  import { parameterAtPath } from '../parameters/parameterPorts'
  import {
    dashboardInputControls,
    dashboardInputKey,
    dashboardLayoutError,
    isDashboardInputControl,
  } from '../dashboard/layout'
  import {
    dashboardTemplates,
    importSubnetworkDashboard,
    mountLinkedDashboardViews,
    subnetworkDashboardTemplates,
    templateDashboard,
    type DashboardTemplate,
    type SubnetworkDashboardTemplate,
  } from '../dashboard/templates'
  import {
    WorkflowRequestError,
    type DashboardInputFile,
    type DashboardInputFileStatus,
    type ExecutionDiagnostic,
    type RunArtifact,
    type RunStatus,
    type WorkflowDocument,
  } from '../types/executionService'
  import { getNodeData, isNodeInRegistry } from '../stores/registryStore.svelte'
  import { historyShortcut } from '../shortcuts'
  import { frontendSettingsState } from '../stores/frontendSettings.svelte'
  import {
    workflowService,
    type PreparedDashboardRun,
  } from '../stores/workflowService.svelte'
  import type { DashboardState } from '../dashboard/desktopSession'
  import { asLinkedDocument } from '../../../protocol/linkedWorkflows'
  import { toastState } from '../stores/toastsStore.svelte'
  import {
    recordHistory,
    stepHistory,
    type History,
    type HistoryDirection,
  } from '../stores/history'
  import {
    dashboardFields,
    subnetworkInputFields,
    validSliderRange,
    type DashboardField,
  } from '../parameters/dashboardFields'
  import DashboardControl from './DashboardControl.svelte'
  import { confirmAction } from '../stores/confirmation.svelte'
  import { dashboardTileColors } from './colors'
  import Button from './layout/Button.svelte'
  import EditorLayout from './layout/EditorLayout.svelte'
  import EditorActions from './layout/EditorActions.svelte'
  import EditorPalette from './layout/EditorPalette.svelte'
  import EditorNavigation from './layout/EditorNavigation.svelte'
  import EditorBreadcrumb from './layout/EditorBreadcrumb.svelte'
  import NodeActionButton from './layout/NodeActionButton.svelte'
  import OpenGroupButton from './layout/OpenGroupButton.svelte'
  import EditIcon from './icons/EditIcon.svelte'
  import Modal, { getModal } from './layout/Modal.svelte'
  import ConfirmationModal from './layout/ConfirmationModal.svelte'
  import PaletteTile from './layout/PaletteTile.svelte'
  import DashboardArtifact from './DashboardArtifact.svelte'
  import DashboardRunStages from './DashboardRunStages.svelte'
  import WorkflowAssistant from './WorkflowAssistant.svelte'

  let {
    onsave,
    onopen,
    onopenvideo,
    onopencsv,
    localDirectory,
    graphActions,
    onvisibilitychange,
    beforerun,
    submitrun,
  }: {
    graphActions: Snippet<[boolean]>
    localDirectory?: string
    onopenvideo: (_name: string, _content: Blob) => void
    onopencsv: (_name: string, _content: string) => void
    onvisibilitychange: (_visible: boolean) => void
    beforerun: () => Promise<boolean>
    submitrun: (
      _draft: WorkflowDocument,
      _request: PreparedDashboardRun,
      _consent?: string
    ) => Promise<RunStatus>
    onsave: (
      _dashboard: DashboardDocument,
      _before: DashboardDocument,
      _templates: SubnetworkDashboardTemplate[]
    ) => Promise<DashboardDocument | false>
    onopen: (
      _artifact: RunArtifact,
      _runId: string,
      _source: ArtifactSource,
      _cachedMedia?: Blob
    ) => void
  } = $props()

  let dialog: HTMLDialogElement
  let boardForm: HTMLFormElement
  let gridElement: HTMLDivElement
  let canvas = $state<HTMLDivElement>()
  let canvasHeight = $state(0)
  let errorHeight = $state(0)
  let breadcrumbHeight = $state(0)
  const breadcrumbInset = 15
  const minimumCellHeight = 52
  let grid = $state.raw<GridStack | null>(null)
  let editing = $state(false)
  let shown = $state(false)
  let narrow = $state(false)
  let workflow = $state.raw<WorkflowDocument>()
  let title = $state('')
  let config = $state(readDashboards(undefined))
  let retainedDraft = false
  let savedTemplates = $state.raw<SubnetworkDashboardTemplate[]>([])
  let savedLayout = ''
  const confirmationModalId = 'dashboard-confirm-action'
  let viewId = $state('')
  type LayoutEntry = { layout: DashboardDocument; trail: string[] }
  let history = $state.raw<History<LayoutEntry>>({ past: [], future: [] })
  type ItemKind = DashboardItem['kind']
  type FileDisplay = 'open_artifact' | 'image' | 'video' | 'csv_plot'
  type GenericItem = Exclude<
    ItemKind,
    | 'image'
    | 'video'
    | 'local_video'
    | 'local_csv_plot'
    | 'csv_plot'
    | 'dashboard_link'
    | 'inputs'
    | 'value'
    | 'file_input'
  >
  type PaletteTool =
    | { kind: 'panel' }
    | { kind: 'template'; template: DashboardTemplate }
    | { kind: 'inputs'; fields?: DashboardInputSource[]; label?: string }
    | { kind: 'subnetwork_template'; key: string; embed?: boolean }
    | { kind: 'dashboard_link'; viewId: string }
    | { kind: 'file'; source: ArtifactSource; label?: string }
    | { kind: 'value'; source: DashboardValueSource; label: string }
    | { kind: 'file_input'; source: { node_path: string[] }; label: string }
    | { kind: GenericItem }
  type Placement = {
    tool: Exclude<PaletteTool, { kind: 'panel' }>
    panelId?: string
    grid?: GridPosition
    choosePanel?: boolean
    itemId?: string
    itemName?: string
  }
  let placement = $state<Placement>()
  type ItemLocation = { panelId: string; itemId: string }
  type ItemDrop = ItemLocation & { side: 'before' | 'after' }
  type Drag =
    | { kind: 'palette'; tool: PaletteTool }
    | ({ kind: 'item' } & ItemLocation)
  let dragging = $state.raw<Drag>()
  let dropPanelId = $state<string>()
  let itemDrop = $state.raw<ItemDrop>()
  let viewTrail = $state<string[]>([])
  let nameDraft = $state<string>()
  let nameInput = $state<HTMLInputElement>()
  const settingsModalId = 'dashboard-item-settings'
  const editModalId = 'dashboard-edit'
  type EditDraft = {
    panelId: string
    label: string
    title: string
    order: number
  } & (
    | { kind: 'panel' }
    | { kind: 'item'; itemId: string; destinationId: string }
  )
  let editDraft = $state<EditDraft>()
  const dragType = 'application/x-coral-dashboard'
  let artifactIndex = $state(-1)
  let destinationKey = $state('')
  let sliderStart = $state<number>()
  let sliderEnd = $state<number>()
  let fileDisplay = $state<FileDisplay>('open_artifact')
  let text = $state('')
  let textStyle = $state<DashboardTextStyle>({})
  let csvX = $state('')
  let csvY = $state('')
  let sourceGraph = ''
  let runId = $state('')
  let runIds = $state<string[]>([])
  let saving = $state(false)
  let pending = $state(false)
  let runPhase = $state<'validating' | 'submitting'>()
  let error = $state('')
  let fileOverrides = $state<Record<string, string>>({})
  let fileStatuses = $state<Record<string, DashboardInputFileStatus>>({})
  let fileBusy = $state(false)
  const childTemplates = $derived(
    new Map(
      savedTemplates.map((template) => [
        JSON.stringify(template.path),
        template,
      ])
    )
  )
  const view = $derived(config.views[viewId])
  const player = $derived(frontendSettingsState.dashboard)
  const scale = $derived(Number(player['Font scale'].value) / 100)
  const adaptation = $derived(player['Layout adaptation'].value)
  const minimumWidth = $derived(
    minimumGridWidth(view?.panels ?? [], player['Dashboard style'].value, scale)
  )
  let canvasWidth = $state(0)
  let maximized = $state<string>()
  let savedScroll = { top: 0, left: 0 }
  const stacked = $derived(
    !editing &&
      !maximized &&
      (adaptation === 'Single column' ||
        (adaptation === 'Automatic' && canvasWidth < minimumWidth))
  )

  async function togglePanel(id: string) {
    if (!canvas) return
    if (!maximized)
      savedScroll = { top: canvas.scrollTop, left: canvas.scrollLeft }
    maximized = maximized ? undefined : id
    const section = panelElements().find((el) => el.dataset.panel === id)
    await tick()
    canvas.scrollTo(maximized ? { top: 0, left: 0 } : savedScroll)
    section?.querySelector('button')?.focus({ preventScroll: true })
  }

  function panelDoubleClick(element: HTMLElement, id: string) {
    function toggle(event: MouseEvent) {
      if (
        editing ||
        !(event.target instanceof Element) ||
        event.target.closest(
          'button,input,textarea,select,summary,label,video,a,[contenteditable]'
        )
      )
        return
      window.getSelection()?.removeAllRanges()
      void togglePanel(id)
    }
    element.addEventListener('dblclick', toggle)
    return { destroy: () => element.removeEventListener('dblclick', toggle) }
  }
  const sidecarDirectory = $derived(
    view?.linked_source
      ? childTemplates.get(JSON.stringify(view.linked_source.node_path))?.source
          ?.directory
      : localDirectory
  )
  const findDefinition = (type: string) =>
    isNodeInRegistry(type) ? getNodeData(type) : undefined
  const controls = $derived(dashboardInputControls(config))
  const reservedInputs = $derived(
    new Set(controls.map(({ destination }) => dashboardInputKey(destination)))
  )
  const destinations = $derived.by(
    (): Map<string, { field: DashboardField; label: string }> => {
      if (!workflow) return new Map()
      const explicit = Object.values(config.views).flatMap(({ panels }) =>
        panels.flatMap(({ items }) =>
          items.flatMap((item) =>
            item.kind === 'inputs' ? (item.fields ?? []) : []
          )
        )
      )
      const groups = [
        ...dashboardFields(workflow, undefined, findDefinition),
        ...subnetworkInputFields(workflow, findDefinition),
        ...dashboardFields(
          workflow,
          [...explicit, ...controls.map(({ destination }) => destination)],
          findDefinition
        ),
      ]
      return new Map(
        groups.flatMap(({ name, fields }) =>
          fields.map(
            (field) =>
              [
                dashboardInputKey(field.source),
                { field, label: name + ' / ' + field.label },
              ] as const
          )
        )
      )
    }
  )
  const configuring = $derived(
    placement?.tool.kind === 'slider' || placement?.tool.kind === 'toggle'
  )
  const currentControl = $derived(
    view?.panels
      .find(({ id }) => id === placement?.panelId)
      ?.items.find((item) => item.id === placement?.itemId)
  )
  const currentDestination = $derived(
    currentControl && isDashboardInputControl(currentControl)
      ? dashboardInputKey(currentControl.destination)
      : undefined
  )
  const destinationOptions = $derived(
    [...destinations].filter(
      ([key, { field }]) =>
        (key === currentDestination || !reservedInputs.has(key)) &&
        (placement?.tool.kind === 'slider'
          ? field.kind === 'integer' || field.kind === 'number'
          : field.kind === 'boolean')
    )
  )
  const destinationField = $derived(
    destinationOptions.find(([key]) => key === destinationKey)?.[1].field
  )
  const validControl = $derived(
    destinationField !== undefined &&
      (placement?.tool.kind === 'toggle' ||
        (sliderStart !== undefined &&
          sliderEnd !== undefined &&
          validSliderRange(destinationField, sliderStart, sliderEnd)))
  )
  const outputSections = $derived(
    workflow ? dashboardOutputSections(workflow, findDefinition) : []
  )
  const valueSourceKey = ({ node_path, port }: DashboardValueSource) =>
    JSON.stringify([node_path, port])
  const exposedValues = $derived(
    new Set(
      outputSections.flatMap(({ items }) =>
        items.flatMap((item) =>
          item.kind === 'value' ? [valueSourceKey(item.source)] : []
        )
      )
    )
  )

  // Keep the layout binding so graph Undo can restore the readout.
  const visibleItems = (panel: DashboardPanel) =>
    panel.items.filter(
      (item) =>
        item.kind !== 'value' || exposedValues.has(valueSourceKey(item.source))
    )

  const declared = $derived(
    workflow
      ? dashboardArtifactCatalog(workflow, findDefinition, outputSections)
      : []
  )
  const artifactNames = $derived(
    new Map(
      declared.map(({ source, nodeName }) => [artifactKey(source), nodeName])
    )
  )
  const previewDisplay = $derived(
    displayForFile(declared[artifactIndex]?.source.name)
  )
  const unlinkedViews = $derived.by(() => {
    const linked = new Set(
      Object.values(config.views)
        .flatMap(({ panels }) => panels)
        .flatMap(({ items }) => items)
        .flatMap((item) =>
          item.kind === 'dashboard_link' ? [item.view_id] : []
        )
    )
    return Object.entries(config.views).filter(
      ([id]) =>
        id !== config.default_view &&
        !linked.has(id) &&
        canLinkDashboard(config.views, viewId, id)
    )
  })
  const templateKeys = Object.keys(dashboardTemplates) as DashboardTemplate[]
  const run = $derived(workflowService.getRun(runId))
  const states = $derived(Object.values(run?.nodes ?? {}))
  const finished = $derived(
    states.filter((node) =>
      ['succeeded', 'skipped', 'failed', 'cancelled'].includes(node.state)
    ).length
  )
  const active = $derived(run?.state === 'queued' || run?.state === 'running')
  const scheduling = $derived(run?.scheduling?.state)
  const schedulingOperation = $derived(
    scheduling === 'draining' || scheduling === 'paused' ? 'resume' : 'pause'
  )
  const genericLabels: Record<GenericItem, string> = {
    slider: 'Slider',
    toggle: 'Switch',
    run_controls: 'Run controls',
    run_status: 'Run status',
    stages: 'Run stages',
    ai_assistant: 'AI Assistant',
    text: 'Text',
    open_artifact: 'Open result',
  }
  const genericKinds = Object.keys(genericLabels) as GenericItem[]
  const inputFiles = $derived(
    outputSections.flatMap(({ items }) =>
      items.filter((item) => item.kind === 'file_input')
    )
  )
  const statusesByPath = $derived(
    new Map(
      states.map((state) => [
        JSON.stringify(state.node_path ?? [state.qualified_id]),
        state,
      ])
    )
  )
  const portSections = $derived(
    workflow
      ? dashboardPortCatalog(workflow, findDefinition, outputSections)
      : []
  )

  function toolLabel(tool: PaletteTool) {
    switch (tool.kind) {
      case 'panel':
        return 'Panel'
      case 'template':
        return dashboardTemplates[tool.template]
      case 'inputs':
        return tool.label ?? 'Main exposed inputs'
      case 'subnetwork_template':
        return (
          (tool.embed ? 'Embed a copy of ' : '') +
          (childTemplates.get(tool.key)?.label ?? 'Subnetwork dashboard')
        )
      case 'dashboard_link':
        return config.views[tool.viewId]?.name ?? 'Dashboard'
      case 'file':
        return (
          tool.label ??
          artifactNames.get(artifactKey(tool.source)) ??
          tool.source.name
        )
      case 'value':
      case 'file_input':
        return tool.label
      default:
        return genericLabels[tool.kind]
    }
  }

  function itemLabel(item: DashboardItem) {
    if (item.label) return item.label
    if (item.kind === 'dashboard_link')
      return config.views[item.view_id]?.name ?? 'Unavailable dashboard'
    if (item.kind === 'open_artifact')
      return artifactNames.get(artifactKey(item.source)) ?? item.source.name
    if (
      item.kind === 'image' ||
      item.kind === 'video' ||
      item.kind === 'csv_plot'
    )
      return item.source.name
    if (item.kind === 'inputs') return 'Exposed inputs'
    if (item.kind === 'value') return item.source.port
    if (item.kind === 'file_input') return 'Input file'
    if (item.kind === 'local_video' || item.kind === 'local_csv_plot')
      return item.path.split('/').at(-1) ?? 'Prepared result'
    return genericLabels[item.kind]
  }

  function reportedValue(source: DashboardValueSource) {
    if (!run || active) return undefined
    const status = statusesByPath.get(JSON.stringify(source.node_path))
    if (status?.state !== 'succeeded') return undefined
    return (
      status.port_values?.[source.port] ??
      (source.port === 'self' ? status.output_value : undefined)
    )
  }

  function inputFile(path: string[]): DashboardInputFile | undefined {
    const context = workflow && dashboardNodeContext(workflow, path)
    if (!context) return
    const { node, linkedProfile } = context
    const configuration = node.configuration
    if (!configuration) return
    const value = (key: string) => parameterAtPath(configuration, [key])?.value
    const key = JSON.stringify(path)
    return {
      label: node.name || findDefinition(node.type)?.display_name || node.type,
      path: fileOverrides[key] ?? value('path') ?? '',
      location: value('location') ?? 'auto',
      target: value('target') ?? 'auto',
      type: node.type,
      ...(linkedProfile && { linked_profile: linkedProfile }),
    }
  }

  $effect(() => {
    if (!shown) return
    const request = inputFiles.flatMap(({ nodePath }) => {
      const file = inputFile(nodePath)
      return file ? [{ key: JSON.stringify(nodePath), file }] : []
    })
    let active = true
    void Promise.all(
      request.map(
        async ({ key, file }) =>
          [
            key,
            (await window.electron?.workflow
              .inputFileStatus(file)
              .catch(() => 'unavailable' as const)) ?? 'unavailable',
          ] as const
      )
    ).then((statuses) => {
      if (active) fileStatuses = Object.fromEntries(statuses)
    })
    return () => {
      active = false
    }
  })

  async function chooseInputFile(path: string[]) {
    const file = inputFile(path)
    if (!file || !window.electron) return null
    const selected = await window.electron.workflow.chooseInputFile(file)
    if (selected === null) return null
    fileOverrides[JSON.stringify(path)] = selected
    return selected
  }

  export async function manageInputFile(
    path: string[],
    action: 'open' | 'choose'
  ) {
    if (pending || fileBusy)
      throw new Error('Wait for the current dashboard action to finish.')
    fileBusy = true
    error = ''
    try {
      const file = inputFile(path)
      if (!file) throw new Error('The node is not a dashboard file input.')
      if (!window.electron)
        throw new Error('Local file selection requires the desktop app.')
      if (action === 'choose') return await chooseInputFile(path)
      await window.electron.workflow.openInputFile(file)
      return null
    } finally {
      fileBusy = false
    }
  }

  export async function chooseDashboardInput(path: string[]) {
    const key = JSON.stringify(path)
    const displayed = view?.panels.some((panel) =>
      panel.items.some(
        (item) =>
          item.kind === 'file_input' &&
          JSON.stringify(item.source.node_path) === key
      )
    )
    if (!displayed)
      throw new Error('The active dashboard does not display this file input.')
    return manageInputFile(path, 'choose')
  }

  function reportInputFileError(reason: unknown) {
    error =
      reason instanceof WorkflowRequestError
        ? reason.diagnostic.message
        : reason instanceof Error
          ? reason.message
          : String(reason)
  }

  /** Open the authoring view or player using the saved default dashboard. */
  export async function open(
    source: WorkflowDocument,
    label: string,
    configure = false,
    initialView?: string,
    selectedRun?: string
  ) {
    const sameDraft = retainedDraft && title === label
    if (!sameDraft) {
      const templates = subnetworkDashboardTemplates(source.workflow.nodes)
      savedTemplates = await Promise.all(templates.map(readLinkedTemplate))
    }
    const next = sameDraft ? config : visibleDashboards(source, savedTemplates)
    if (initialView && !Object.hasOwn(next.views, initialView))
      throw new Error(`Unknown dashboard page ${initialView}`)
    destroyGrid()
    workflow = { ...source, workflow: structuredClone(source.workflow) }
    sourceGraph = JSON.stringify(source.workflow)
    fileOverrides = {}
    fileStatuses = {}
    retainedRunDraft = undefined
    desktopFingerprint = undefined
    if (selectedRun) selectRun(selectedRun)
    title = label
    editing = configure
    if (!sameDraft) {
      config = next
      resetLayoutHistory(next)
      retainedDraft = false
      error = ''
    }
    if (!sameDraft || initialView) {
      viewId = initialView ?? config.default_view
      viewTrail =
        viewId === config.default_view
          ? [viewId]
          : [config.default_view, viewId]
    }
    nameDraft = undefined
    placement = undefined
    endDrag()
    shown = true
    onvisibilitychange(true)
    await tick()
    if (!dialog.open) dialog.showModal()
    initializeGrid()
  }

  async function readLinkedTemplate(template: SubnetworkDashboardTemplate) {
    const target = template.source
    if (!target || !window.electron) return template
    try {
      const { content, source } = await window.electron.workflow.readLocal(
        `${target.directory}/${target.fileName}`
      )
      if (source.revision === target.revision) return template
      const document = parseDashboards(
        JSON.parse(content).extensions?.[dashboardKey]
      )
      if (!document || dashboardLayoutError(document)) return template
      const name = document.views[document.default_view].name
      const previousName =
        template.document.views[template.document.default_view].name
      return {
        ...template,
        source,
        document,
        label: template.label.slice(0, -previousName.length) + name,
      }
    } catch {
      return template
    }
  }

  function visibleDashboards(
    source: WorkflowDocument,
    templates: SubnetworkDashboardTemplate[]
  ) {
    const fields = dashboardFields(source, undefined, findDefinition).flatMap(
      ({ fields }) => fields.map(({ source: field }) => field)
    )
    return mountLinkedDashboardViews(
      readDashboards(source.extensions?.[dashboardKey]),
      templates,
      (path) =>
        fields.filter(({ node_path }) =>
          path.every((id, index) => node_path[index] === id)
        )
    )
  }

  let desktopFingerprint: string | undefined
  let desktopRevision: string | undefined
  let layoutHistoryVersion = 0

  export function desktopState(): DashboardState {
    if (!shown) return { shown: false }
    const items = view?.panels.flatMap(({ items }) => items) ?? []
    const fields = new SvelteMap<string, DashboardField>()
    const files = new SvelteMap<
      string,
      {
        node_path: string[]
        label: string
        path: string
        optional: boolean
        status: DashboardInputFileStatus | 'checking'
        needs_selection: boolean
      }
    >()
    for (const item of items) {
      if (item.kind === 'inputs')
        for (const { fields: inputs } of displayedInputFields(item.fields))
          for (const field of inputs)
            fields.set(dashboardInputKey(field.source), field)
      if (isDashboardInputControl(item)) {
        const key = dashboardInputKey(item.destination)
        const entry = destinations.get(key)
        if (entry) fields.set(key, entry.field)
      }
      if (item.kind === 'file_input') {
        const node_path = [...item.source.node_path]
        const key = JSON.stringify(node_path)
        const file = inputFile(node_path)
        if (!file) continue
        const status = fileStatuses[key] ?? 'checking'
        const optional =
          inputFiles.find(({ nodePath }) => JSON.stringify(nodePath) === key)
            ?.optional ?? false
        files.set(key, {
          node_path,
          label: file.label,
          path: file.path,
          optional,
          status,
          needs_selection: status === 'missing' && !optional,
        })
      }
    }
    const state = {
      shown,
      editing,
      draft: $state.snapshot(config),
      view_path: [...viewTrail],
      run_id: runId || undefined,
      can_undo: editing && history.past.length > 0,
      can_redo: editing && history.future.length > 0,
    }
    const fingerprint = JSON.stringify([
      layoutHistoryVersion,
      state,
      workflow?.workflow,
      fileOverrides,
    ])
    if (fingerprint !== desktopFingerprint) {
      desktopRevision = crypto.randomUUID()
      desktopFingerprint = fingerprint
    }
    return {
      ...state,
      revision: desktopRevision,
      inputs: [...fields.values()].map(({ source, label, leaf }) => ({
        node_path: [...source.node_path],
        configuration_path: [...source.configuration_path],
        label,
        value: leaf.value,
      })),
      files: [...files.values()],
    }
  }

  function displayedInputFields(fields?: DashboardInputSource[]) {
    return (
      workflow ? dashboardFields(workflow, fields, findDefinition) : []
    ).flatMap((group) => {
      const available = group.fields.filter(
        ({ source }) => !reservedInputs.has(dashboardInputKey(source))
      )
      return available.length ? [{ ...group, fields: available }] : []
    })
  }

  export function draftOpen() {
    return shown && (editing || JSON.stringify(config) !== savedLayout)
  }

  export async function refreshWorkflow(source: WorkflowDocument) {
    if (!shown || draftOpen()) return
    const graph = JSON.stringify(source.workflow)
    if (graph !== sourceGraph) {
      sourceGraph = graph
      workflow = { ...source, workflow: structuredClone(source.workflow) }
    }
    savedTemplates = subnetworkDashboardTemplates(source.workflow.nodes)
    const next = visibleDashboards(source, savedTemplates)
    if (JSON.stringify(config) === JSON.stringify(next)) return
    await editGrid(() => {
      config = next
      resetLayoutHistory(next)
      const path = viewTrail.filter((id) => Object.hasOwn(next.views, id))
      viewTrail = path.length ? path : [next.default_view]
      viewId = viewTrail[viewTrail.length - 1]
    })
  }

  function panelElements() {
    return Array.from(gridElement.querySelectorAll<HTMLElement>('[data-panel]'))
  }

  // GridStack sorts the DOM by position after layout. Keep the author's reading order.
  function restoreReadingOrder() {
    if (!shown || !view || !gridElement) return
    const container: HTMLDivElement & {
      moveBefore?: (_element: Node, _reference: Node) => void
    } = gridElement
    const elements = new Map(
      panelElements().map((element) => [element.dataset.panel, element])
    )
    view.panels.forEach((panel, index) => {
      const element = elements.get(panel.id)
      const current = container.children[index]
      if (!element || !current || element === current) return
      if (container.moveBefore) container.moveBefore(element, current)
      else container.insertBefore(element, current)
    })
  }

  function fitGridHeight(availableHeight = canvas?.clientHeight) {
    if (!grid || !availableHeight) return
    const rows = grid.getRow()
    if (!rows) return
    grid.cellHeight(
      Math.max(
        minimumCellHeight,
        (availableHeight - errorHeight - breadcrumbHeight - breadcrumbInset) /
          rows
      )
    )
  }

  function initializeGrid() {
    // The player lays out the saved spans with CSS. Only the editor needs
    // GridStack's mutable positions, drag handles and column cache.
    if (!editing || !shown || !view || !gridElement) return
    const elements = new Map(view.panels.map((panel) => [panel.id, panel]))
    panelElements().forEach((element) => {
      const panel = element.dataset.panel && elements.get(element.dataset.panel)
      if (!panel) return
      element.setAttribute('gs-id', panel.id)
      element.setAttribute('gs-min-w', '2')
      element.setAttribute('gs-min-h', '2')
      const position = panel.grid
      for (const key of ['x', 'y', 'w', 'h'] as const) {
        if (position && validGridPosition(position))
          element.setAttribute('gs-' + key, String(position[key]))
        else if (key === 'w') element.setAttribute('gs-w', '6')
        else if (key === 'h') element.setAttribute('gs-h', '6')
        else element.removeAttribute('gs-' + key)
      }
    })
    grid = GridStack.init(
      {
        column: 12,
        cellHeight: minimumCellHeight,
        margin: 8,
        mode: 'float',
        staticGrid: !editing,
        handle: '.panel-handle',
        alwaysShowResizeHandle: true,
        columnOpts: { breakpoints: [{ w: 660, c: 1, layout: 'list' }] },
        maxRow: 200,
      },
      gridElement
    )
    grid?.on('change', () =>
      queueMicrotask(() => {
        fitGridHeight()
        restoreReadingOrder()
      })
    )
    grid?.on('dragstart resizestart', capturePositions)
    grid?.on('dragstop resizestop', () => recordEdit(capturePositions))
    fitGridHeight()
    restoreReadingOrder()
  }

  function destroyGrid() {
    maximized = undefined
    grid?.destroy(false)
    grid = null
  }

  function close() {
    getModal(confirmationModalId)?.close()
    destroyGrid()
    shown = false
    desktopFingerprint = undefined
    onvisibilitychange(false)
  }

  onDestroy(() => {
    if (shown) close()
  })

  $effect(() => {
    grid?.setStatic(!editing || narrow || saving)
  })

  $effect(() => {
    fitGridHeight(canvasHeight)
  })

  function capturePositions() {
    if (!grid || grid.getColumn() !== 12 || !view) return
    const items = grid.save(false, false, undefined, 12)
    if (!Array.isArray(items)) return
    for (const panel of view.panels) {
      const item = items.find((item) => item.id === panel.id)
      if (!item || !validGridPosition(item)) continue
      const { x, y, w, h } = item
      panel.grid = { x, y, w, h }
    }
  }

  async function editGrid(change: () => void) {
    if (editing) capturePositions()
    destroyGrid()
    change()
    await tick()
    initializeGrid()
  }

  function resetLayoutHistory(layout: DashboardDocument) {
    const serialized = JSON.stringify(layout)
    if (serialized === savedLayout) return
    savedLayout = serialized
    history = { past: [], future: [] }
    layoutHistoryVersion++
  }

  function layoutEntry(): LayoutEntry {
    return { layout: $state.snapshot(config), trail: [...viewTrail] }
  }

  function recordEdit(change: () => void) {
    if (saving) return
    const before = layoutEntry()
    change()
    if (JSON.stringify(before.layout) === JSON.stringify(config)) return
    history = recordHistory(history, before)
    layoutHistoryVersion++
    error = ''
  }

  function editLayout(change: () => void) {
    return editGrid(() => recordEdit(change))
  }

  export async function restoreLayout(direction: HistoryDirection) {
    if (!editing || saving || placement || editDraft || nameDraft !== undefined)
      return false
    const step = stepHistory(history, direction, () => {
      capturePositions()
      return layoutEntry()
    })
    if (!step) return false
    await editGrid(() => {
      history = step.history
      layoutHistoryVersion++
      config = step.entry.layout
      viewTrail = step.entry.trail
      viewId = viewTrail[viewTrail.length - 1]
      error = ''
    })
    return true
  }

  function handleDashboardKeydown(event: KeyboardEvent) {
    if (!shown || !dialog.open) return
    event.stopPropagation()
    if (
      !editing ||
      [confirmationModalId, settingsModalId, editModalId].some((id) =>
        getModal(id)?.isVisible()
      )
    )
      return
    const action = historyShortcut(event, frontendSettingsState.shortcuts)
    if (!action) return
    event.preventDefault()
    void restoreLayout(action)
  }

  const toggleMode = () =>
    editGrid(() => {
      editing = !editing
      nameDraft = undefined
    })

  async function goToView(path: string[]) {
    if (saving) return
    const failed = path.length < viewTrail.length && !(await saveChanges())
    await editGrid(() => {
      const available = path.filter((id) => Object.hasOwn(config.views, id))
      viewTrail = available.length ? available : [config.default_view]
      viewId = viewTrail[viewTrail.length - 1]
      nameDraft = undefined
      if (!failed) error = ''
    })
    dialog.scrollTop = 0
    canvas?.scrollTo(0, 0)
  }

  function navigate(id: string) {
    if (!Object.hasOwn(config.views, id) || viewTrail.includes(id)) return
    void goToView([...viewTrail, id])
  }

  async function renameView() {
    nameDraft = view.name
    await tick()
    nameInput?.focus()
    nameInput?.select()
  }

  function saveName(event: SubmitEvent) {
    event.preventDefault()
    const name = nameDraft?.trim()
    if (!name) return
    recordEdit(() => (view.name = name))
    nameDraft = undefined
  }

  function newPanel(grid?: GridPosition, item?: DashboardItem): DashboardPanel {
    return {
      id: crypto.randomUUID(),
      label: 'Panel ' + (view.panels.length + 1),
      grid,
      items: item ? [item] : [],
    }
  }

  function addPanel(position?: GridPosition) {
    void editLayout(() => view.panels.push(newPanel(position)))
  }

  function removePanel(panel: DashboardPanel) {
    void editLayout(() => {
      view.panels = view.panels.filter((item) => item.id !== panel.id)
      if (placement?.panelId === panel.id) getModal(settingsModalId)?.close()
    })
  }

  function startDrag(event: DragEvent, source: Drag) {
    if (!editing || !event.dataTransfer || saving) {
      event.preventDefault()
      return
    }
    event.dataTransfer.setData(dragType, source.kind)
    event.dataTransfer.effectAllowed = source.kind === 'item' ? 'move' : 'copy'
    dragging = source
  }

  function clearDropTarget() {
    dropPanelId = undefined
    itemDrop = undefined
  }

  function endDrag() {
    dragging = undefined
    clearDropTarget()
  }

  function panelUnderPointer(event: DragEvent) {
    return event.target instanceof Element
      ? event.target.closest<HTMLElement>('[data-panel]')?.dataset.panel
      : undefined
  }

  function itemUnderPointer(
    event: DragEvent,
    panelId: string
  ): ItemDrop | undefined {
    if (!(event.target instanceof Element)) return
    const element = event.target.closest<HTMLElement>('[data-dashboard-item]')
    const itemId = element?.dataset.dashboardItem
    if (!element || !itemId) return
    const { top, height } = element.getBoundingClientRect()
    const side = event.clientY < top + height / 2 ? 'before' : 'after'
    return { panelId, itemId, side }
  }

  function dragOver(event: DragEvent) {
    if (
      !editing ||
      saving ||
      !dragging ||
      !event.dataTransfer?.types.includes(dragType)
    )
      return
    const panelId = panelUnderPointer(event)
    if (dragging.kind === 'item' && !panelId) {
      clearDropTarget()
      return
    }
    event.preventDefault()
    event.dataTransfer.dropEffect = dragging.kind === 'item' ? 'move' : 'copy'
    dropPanelId =
      dragging.kind === 'palette' && dragging.tool.kind === 'panel'
        ? undefined
        : panelId
    const target =
      dragging.kind === 'item' && panelId
        ? itemUnderPointer(event, panelId)
        : undefined
    itemDrop =
      dragging.kind === 'item' &&
      target?.panelId === dragging.panelId &&
      target.itemId === dragging.itemId
        ? undefined
        : target
  }

  function dropPosition(event: DragEvent): GridPosition | undefined {
    if (!grid || grid.getColumn() !== 12) return
    const { left, top } = gridElement.getBoundingClientRect()
    const w = 6
    const h = 6
    const x = Math.max(
      0,
      Math.min(12 - w, Math.floor((event.clientX - left) / grid.cellWidth()))
    )
    const y = Math.max(
      0,
      Math.min(
        200 - h,
        Math.floor((event.clientY - top) / grid.getCellHeight(true))
      )
    )
    return grid.isAreaEmpty(x, y, w, h) ? { x, y, w, h } : undefined
  }

  function dropOnBoard(event: DragEvent) {
    if (
      !editing ||
      saving ||
      !dragging ||
      event.dataTransfer?.getData(dragType) !== dragging.kind
    )
      return
    event.preventDefault()
    const source = dragging
    endDrag()
    const panelId = panelUnderPointer(event)
    if (source.kind === 'item') {
      const origin = view.panels.find(({ id }) => id === source.panelId)
      const destination = view.panels.find(({ id }) => id === panelId)
      if (!origin || !destination) return
      const target = itemUnderPointer(event, destination.id)
      const targetIndex = destination.items.findIndex(
        ({ id }) => id === target?.itemId
      )
      const itemIndex = origin.items.findIndex(({ id }) => id === source.itemId)
      const boundary =
        targetIndex < 0
          ? destination.items.length
          : targetIndex + Number(target?.side === 'after')
      const position =
        origin.id === destination.id && itemIndex < boundary
          ? boundary - 1
          : boundary
      recordEdit(() => moveItem(origin, source.itemId, destination, position))
    } else if (source.tool.kind === 'panel') {
      addPanel(dropPosition(event))
    } else {
      beginPlacement({
        tool: source.tool,
        panelId,
        grid: panelId ? undefined : dropPosition(event),
      })
    }
  }

  const yColumns = $derived([
    ...new Set(
      csvY
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean)
    ),
  ])

  function insertItem(
    item: DashboardItem,
    destination: Placement,
    addedViews?: DashboardDocument['views']
  ) {
    const panel = view.panels.find(({ id }) => id === destination.panelId)
    const insert = () => {
      if (addedViews) Object.assign(config.views, addedViews)
      if (panel && destination.itemId) {
        const index = panel.items.findIndex(
          ({ id }) => id === destination.itemId
        )
        if (index >= 0) panel.items[index] = item
      } else if (panel) panel.items.push(item)
      else view.panels.push(newPanel(destination.grid, item))
    }
    if (panel) recordEdit(insert)
    else void editLayout(insert)
    getModal(settingsModalId)?.close()
  }

  function beginPlacement(destination: Placement) {
    const { tool, choosePanel } = destination
    if (tool.kind === 'template' && !view.panels.length) {
      void editLayout(() => {
        view.panels = templateDashboard(tool.template).panels
        error = ''
      })
      getModal(settingsModalId)?.close()
      return
    }

    const id = crypto.randomUUID()

    if (!choosePanel) {
      switch (tool.kind) {
        case 'template': {
          const view_id = crypto.randomUUID()
          const created = templateDashboard(tool.template)
          if (view.linked_source)
            created.linked_source = {
              node_path: view.linked_source.node_path,
              view_id,
            }
          insertItem({ id, kind: 'dashboard_link', view_id }, destination, {
            [view_id]: created,
          })
          return
        }
        case 'subnetwork_template': {
          const template = childTemplates.get(tool.key)
          if (!template) return
          const scopedFields = workflow
            ? dashboardFields(workflow, undefined, findDefinition)
                .flatMap(({ fields }) => fields.map(({ source }) => source))
                .filter(({ node_path }) =>
                  template.path.every(
                    (part, index) => node_path[index] === part
                  )
                )
            : []
          try {
            const imported = importSubnetworkDashboard(
              config,
              template,
              scopedFields,
              tool.embed
                ? { directory: localDirectory, templates: savedTemplates }
                : undefined
            )
            insertItem(
              { id, kind: 'dashboard_link', view_id: imported.entry },
              destination,
              imported.views
            )
            error = ''
          } catch (reason) {
            getModal(settingsModalId)?.close()
            error = reason instanceof Error ? reason.message : String(reason)
          }
          return
        }
        case 'dashboard_link':
          if (canLinkDashboard(config.views, viewId, tool.viewId))
            insertItem(
              { id, kind: 'dashboard_link', view_id: tool.viewId },
              destination
            )
          return
        case 'file':
          insertItem(
            {
              id,
              kind:
                displayForFile(tool.source.name) === 'video'
                  ? 'video'
                  : 'open_artifact',
              source: tool.source,
            },
            destination
          )
          return
        case 'value':
        case 'file_input':
          insertItem({ id, ...tool }, destination)
          return
        case 'inputs':
          insertItem(
            {
              id,
              kind: 'inputs',
              ...(tool.label && { label: tool.label }),
              ...(tool.fields && { fields: tool.fields }),
            },
            destination
          )
          return
        case 'run_controls':
        case 'run_status':
        case 'stages':
        case 'ai_assistant':
          insertItem({ id, kind: tool.kind }, destination)
          return
      }
    }

    placement = destination
    artifactIndex = -1
    destinationKey = ''
    sliderStart = undefined
    sliderEnd = undefined
    fileDisplay = 'open_artifact'
    text = ''
    textStyle = {}
    csvX = ''
    csvY = ''
    getModal(settingsModalId)?.open()
  }

  function chooseDestination(tool: Exclude<PaletteTool, { kind: 'panel' }>) {
    beginPlacement({
      tool,
      choosePanel: Boolean(view?.panels.length),
      panelId: view?.panels[0]?.id,
    })
  }

  function configureItem(panel: DashboardPanel, item: DashboardItem) {
    const tool =
      item.kind === 'text' || isDashboardInputControl(item)
        ? { kind: item.kind }
        : { kind: 'open_artifact' as const }

    placement = {
      tool,
      panelId: panel.id,
      itemId: item.id,
      itemName: itemLabel(item),
    }
    destinationKey = isDashboardInputControl(item)
      ? dashboardInputKey(item.destination)
      : ''
    sliderStart = item.kind === 'slider' ? item.start : undefined
    sliderEnd = item.kind === 'slider' ? item.end : undefined
    text = item.kind === 'text' ? item.text : ''
    textStyle = item.kind === 'text' ? { ...item.style } : {}
    csvX = item.kind === 'csv_plot' ? item.x_column : ''
    csvY = item.kind === 'csv_plot' ? item.y_columns.join(', ') : ''
    fileDisplay =
      item.kind === 'image' || item.kind === 'video' || item.kind === 'csv_plot'
        ? item.kind
        : 'open_artifact'
    artifactIndex =
      item.kind === 'open_artifact' ||
      item.kind === 'csv_plot' ||
      item.kind === 'image'
        ? declared.findIndex(
            ({ source }) => artifactKey(source) === artifactKey(item.source)
          )
        : -1
    getModal(settingsModalId)?.open()
  }

  function finishPlacement() {
    if (!placement) return
    const destination = placement
    const { tool, itemId } = destination
    if (
      destination.choosePanel &&
      tool.kind !== 'text' &&
      tool.kind !== 'open_artifact' &&
      tool.kind !== 'slider' &&
      tool.kind !== 'toggle'
    ) {
      beginPlacement({ ...destination, choosePanel: false })
      return
    }
    const id = itemId ?? crypto.randomUUID()
    const previous = view.panels
      .find((panel) => panel.id === destination.panelId)
      ?.items.find((item) => item.id === itemId)
    const label = previous?.label
    if (tool.kind === 'text') {
      const { font_size, color, alignment, bold } = textStyle
      const style = {
        ...(font_size && { font_size }),
        ...(color && { color }),
        ...(alignment && { alignment }),
        ...(bold && { bold }),
      }
      insertItem(
        {
          id,
          label,
          kind: 'text',
          text,
          ...(Object.keys(style).length && { style }),
        },
        destination
      )
    } else if (
      (tool.kind === 'slider' || tool.kind === 'toggle') &&
      validControl &&
      destinationField
    ) {
      const field = {
        node_path: [...destinationField.source.node_path],
        configuration_path: [...destinationField.source.configuration_path],
      }
      if (tool.kind === 'toggle') {
        insertItem(
          { id, label, kind: 'toggle', destination: field },
          destination
        )
      } else if (sliderStart !== undefined && sliderEnd !== undefined) {
        insertItem(
          {
            id,
            label,
            kind: 'slider',
            destination: field,
            start: sliderStart,
            end: sliderEnd,
          },
          destination
        )
      }
    } else if (tool.kind === 'open_artifact') {
      const source = declared[artifactIndex]?.source
      if (!source) return
      if (fileDisplay === 'csv_plot') {
        if (!csvX.trim() || !yColumns.length) return
        insertItem(
          {
            id,
            label,
            kind: 'csv_plot',
            source,
            x_column: csvX.trim(),
            y_columns: yColumns,
          },
          destination
        )
      } else {
        insertItem({ id, label, kind: fileDisplay, source }, destination)
      }
    }
  }

  function editPanel(panel: DashboardPanel, index: number) {
    editDraft = {
      kind: 'panel',
      panelId: panel.id,
      order: index,
      label: panel.label ?? '',
      title: 'Edit panel',
    }
    getModal(editModalId)?.open()
  }

  function editItem(panel: DashboardPanel, item: DashboardItem) {
    editDraft = {
      kind: 'item',
      panelId: panel.id,
      itemId: item.id,
      destinationId: panel.id,
      order: panel.items.findIndex(({ id }) => id === item.id),
      label: item.label ?? '',
      title: 'Edit ' + itemLabel(item),
    }
    getModal(editModalId)?.open()
  }

  function removeItem(panel: DashboardPanel, item: DashboardItem) {
    recordEdit(() => {
      panel.items = panel.items.filter(({ id }) => id !== item.id)
    })
  }

  function moveItem(
    source: DashboardPanel,
    itemId: string,
    destination: DashboardPanel,
    position: number
  ) {
    const index = source.items.findIndex(({ id }) => id === itemId)
    if (index < 0 || (source.id === destination.id && index === position))
      return
    const [item] = source.items.splice(index, 1)
    destination.items.splice(
      position,
      0,
      destination.items.some(({ id }) => id === itemId)
        ? { ...item, id: crypto.randomUUID() }
        : item
    )
  }

  function selectItemPanel(panelId: string) {
    if (editDraft?.kind !== 'item') return
    const panel = view.panels.find(({ id }) => id === panelId)
    if (!panel) return
    const { itemId } = editDraft
    editDraft.destinationId = panelId
    editDraft.order =
      panelId === editDraft.panelId
        ? panel.items.findIndex(({ id }) => id === itemId)
        : panel.items.length
  }

  function saveEdit(event: SubmitEvent) {
    event.preventDefault()
    const draft = editDraft
    if (!draft) return
    const index = view.panels.findIndex(({ id }) => id === draft.panelId)
    if (index < 0) return
    const panel = view.panels[index]
    const label = draft.label.trim() || undefined
    if (draft.kind === 'panel') {
      void editLayout(() => {
        panel.label = label
        if (draft.order !== index) {
          const panels = [...view.panels]
          panels.splice(index, 1)
          panels.splice(draft.order, 0, panel)
          view.panels = panels
        }
      })
    } else {
      const item = panel.items.find(({ id }) => id === draft.itemId)
      if (!item) return
      const destination = view.panels.find(
        ({ id }) => id === draft.destinationId
      )
      recordEdit(() => {
        item.label = label
        if (destination) moveItem(panel, draft.itemId, destination, draft.order)
      })
    }
    getModal(editModalId)?.close()
  }

  async function saveChanges() {
    if (saving) return false
    if (editing) capturePositions()
    const layout = $state.snapshot(config)
    const serialized = JSON.stringify(layout)
    if (serialized === savedLayout) return true
    if (
      Object.values(layout.views).some(
        ({ name, panels }) =>
          !name.trim() || panels.some((panel) => !panel.items.length)
      )
    ) {
      error =
        'Name each dashboard and add an item to every panel before saving.'
      return false
    }
    if (
      Object.values(layout.views).some(({ panels }) =>
        panels.some(({ items }) =>
          items.some(
            (item) =>
              item.kind === 'csv_plot' &&
              (!item.x_column.trim() || !item.y_columns.length)
          )
        )
      )
    ) {
      error = 'Configure the X and Y columns for each CSV plot before saving.'
      return false
    }
    const before = JSON.parse(savedLayout) as DashboardDocument
    if (workflow) {
      const issue = newDashboardReferenceError(
        dashboardReferenceDiagnostics(layout, workflow, findDefinition),
        dashboardReferenceDiagnostics(before, workflow, findDefinition)
      )
      if (issue) {
        error = issue.message
        return false
      }
    }
    error = ''
    saving = true
    try {
      const saved = await onsave(layout, before, savedTemplates)
      if (!saved) {
        error = 'Could not save dashboard changes. Try again.'
        return false
      }
      if (JSON.stringify(saved) !== serialized)
        await editGrid(() => {
          config = saved
          const available = viewTrail.filter((id) =>
            Object.hasOwn(config.views, id)
          )
          viewTrail = available.length ? available : [config.default_view]
          viewId = viewTrail[viewTrail.length - 1]
        })
      savedLayout = JSON.stringify(saved)
      return true
    } catch (reason) {
      error = reason instanceof Error ? reason.message : String(reason)
      return false
    } finally {
      saving = false
    }
  }

  async function closeToWorkflow() {
    if (saving) return
    retainedDraft = !(await saveChanges())
    if (retainedDraft)
      toastState.add({
        message:
          'Dashboard draft kept. Open the dashboard editor to continue editing.',
        type: 'warning',
      })
    dialog.close()
  }

  function selectRun(id: string) {
    runId = id
    if (!runIds.includes(id)) runIds = [id, ...runIds]
  }

  type RunDraft = {
    id: string
    revision: string
    document: WorkflowDocument
    request: PreparedDashboardRun
    validation?: Awaited<
      ReturnType<typeof workflowService.validateDashboardRun>
    >
    offer?: ExecutionDiagnostic
    submitted?: RunStatus
  }

  let retainedRunDraft: RunDraft | undefined

  function checkRunRevision(revision: string) {
    if (!shown || editing || desktopState().revision !== revision)
      throw new WorkflowRequestError({
        code: 'dashboard_conflict',
        message: 'Read the active dashboard and prepare its run again.',
      })
  }

  function runDocument() {
    if (!workflow) throw new Error('Open a dashboard before preparing a run.')
    const draft = { ...workflow, workflow: structuredClone(workflow.workflow) }
    for (const [path, value] of Object.entries(fileOverrides)) {
      const node = dashboardNodeAtPath(draft, JSON.parse(path) as string[])
      const leaf =
        node?.configuration && parameterAtPath(node.configuration, ['path'])
      if (!leaf)
        throw new Error('Reopen the dashboard to select the input again.')
      leaf.value = value
    }
    return draft
  }

  async function prepareRun(revision: string): Promise<RunDraft> {
    checkRunRevision(revision)
    for (const { nodePath, optional } of inputFiles) {
      const file = inputFile(nodePath)
      if (optional || !file) continue
      const status = await window.electron?.workflow.inputFileStatus(file)
      if (status === 'missing')
        throw new WorkflowRequestError({
          code: 'missing_input',
          message: file.label + ' · Select a file before running',
          node_path: nodePath,
        })
    }
    checkRunRevision(revision)
    const document = runDocument()
    const request = await workflowService.prepareDashboardRun(document)
    const draft: RunDraft = {
      id: crypto.randomUUID(),
      revision,
      request,
      document,
    }
    try {
      draft.validation = await workflowService.validateDashboardRun(request)
    } catch (reason) {
      if (
        !(reason instanceof WorkflowRequestError) ||
        !reason.diagnostic.partial
      )
        throw reason
      draft.offer = reason.diagnostic
    }
    checkRunRevision(revision)
    return draft
  }

  async function sendPreparedRun(draft: RunDraft, consent?: string) {
    checkRunRevision(draft.revision)
    if (draft.offer && (!consent || draft.offer.partial?.token !== consent))
      throw new WorkflowRequestError(draft.offer)
    const current = await workflowService.prepareDashboardRun(runDocument())
    checkRunRevision(draft.revision)
    const fingerprint = ({ args, backend }: PreparedDashboardRun) => {
      const { network: saved, ...digests } = args
      const network = asLinkedDocument(saved)
      return JSON.stringify([
        backend,
        digests,
        network.workflow,
        network.backend_configuration,
        network.extensions?.linked_workflow_revisions,
        network.extensions?.linked_workflow_profiles,
      ])
    }
    if (fingerprint(current) !== fingerprint(draft.request))
      throw new WorkflowRequestError({
        code: 'workflow_conflict',
        message: 'The workflow changed. Prepare the dashboard run again.',
      })
    runPhase = 'submitting'
    try {
      const result = await submitrun(draft.document, draft.request, consent)
      draft.submitted = result
      if (shown && desktopState().revision === draft.revision)
        selectRun(result.run_id)
      return result
    } catch (reason) {
      if (reason instanceof WorkflowRequestError && reason.diagnostic.partial)
        draft.offer = reason.diagnostic
      throw reason
    }
  }

  function startDashboardAction(phase: 'validating' | 'submitting') {
    if (pending || fileBusy)
      throw new Error('Wait for the current dashboard action to finish.')
    pending = true
    runPhase = phase
    error = ''
  }

  function finishDashboardAction() {
    pending = false
    runPhase = undefined
  }

  export async function prepareDashboardRun(revision: string) {
    checkRunRevision(revision)
    if (boardForm && !boardForm.checkValidity())
      throw new WorkflowRequestError({
        code: 'invalid_dashboard_input',
        message: 'Complete the required fields in the active dashboard.',
      })
    startDashboardAction('validating')
    try {
      const draft = await prepareRun(revision)
      retainedRunDraft = draft
      return {
        draft_id: draft.id,
        revision: draft.revision,
        validation: draft.validation,
        partial: draft.offer?.partial,
      }
    } finally {
      finishDashboardAction()
    }
  }

  export async function submitDashboardRun(draftId: string, consent?: string) {
    const draft = retainedRunDraft
    if (!draft || draft.id !== draftId)
      throw new WorkflowRequestError({
        code: 'dashboard_conflict',
        message: 'Prepare a run for the active dashboard first.',
      })
    if (draft.submitted) return draft.submitted
    checkRunRevision(draft.revision)
    startDashboardAction('submitting')
    try {
      return await sendPreparedRun(draft, consent)
    } finally {
      finishDashboardAction()
    }
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (
      editing ||
      !workflow ||
      pending ||
      fileBusy ||
      !workflowService.operations.includes('submit')
    )
      return
    startDashboardAction('validating')
    try {
      if (!(await beforerun()) || !shown) return
      const retried = new SvelteSet<string>()
      while (shown) {
        try {
          runPhase = 'validating'
          const draft = await prepareRun(desktopState().revision!)
          let consent: string | undefined
          for (;;) {
            if (draft.offer && draft.offer.partial?.token !== consent) {
              const { token, unavailable } = draft.offer.partial!
              if (
                !(await confirmAction({
                  title: 'Run available nodes?',
                  message: [
                    draft.offer.message,
                    ...unavailable.map((path) => path.join(' / ')),
                  ].join('\n'),
                  confirmText: 'Proceed',
                  cancelText: 'Abort',
                }))
              )
                return
              consent = token
            }
            try {
              await sendPreparedRun(draft, consent)
              return
            } catch (reason) {
              if (
                !(reason instanceof WorkflowRequestError) ||
                !reason.diagnostic.partial ||
                reason.diagnostic.partial.token === consent
              )
                throw reason
            }
          }
        } catch (reason) {
          if (
            !(reason instanceof WorkflowRequestError) ||
            reason.diagnostic.code !== 'missing_input'
          )
            throw reason
          const path = reason.diagnostic.node_path
          if (
            !path ||
            !inputFiles.some(
              ({ nodePath }) =>
                JSON.stringify(nodePath) === JSON.stringify(path)
            )
          )
            throw reason
          const key = JSON.stringify(path)
          const file = inputFile(path)
          if (
            !file ||
            retried.has(key) ||
            (await window.electron?.workflow.inputFileStatus(file)) ===
              'unavailable' ||
            !(await chooseInputFile(path))
          )
            throw reason
          retried.add(key)
        }
      }
    } catch (reason) {
      reportInputFileError(reason)
    } finally {
      finishDashboardAction()
    }
  }

  async function updateRun(operation: 'pause' | 'resume' | 'cancel') {
    if (pending || !runId || !workflowService.operations.includes(operation))
      return
    const id = runId
    pending = true
    try {
      if (
        operation === 'cancel' &&
        !(await confirmAction({
          title: 'Cancel run?',
          message: 'Cancel ' + id + '?',
          confirmText: 'Cancel run',
          cancelText: 'Keep running',
          confirmVariant: 'delete',
        }))
      )
        return
      await workflowService.updateRun(operation, id)
    } catch (reason) {
      error = reason instanceof Error ? reason.message : String(reason)
    } finally {
      pending = false
    }
  }
</script>

<svelte:window onkeydown={handleDashboardKeydown} />

<dialog
  bind:this={dialog}
  data-workflow-dashboard
  onclose={close}
  oncancel={(event) => {
    event.preventDefault()
    const modal = [confirmationModalId, settingsModalId, editModalId]
      .map(getModal)
      .find((entry) => entry?.isVisible())
    if (modal) modal.close()
    else if (maximized) void togglePanel(maximized)
    else void closeToWorkflow()
  }}
  aria-label={title}
  onkeydown={handleDashboardKeydown}
>
  {#if editing}
    <EditorLayout>
      {#snippet palette(expanded)}
        <EditorPalette label="Dashboard palette" showLabels={expanded}>
          <PaletteTile
            borderColor={dashboardTileColors.layout}
            label="Panel"
            disabled={saving}
            onclick={() => addPanel()}
            ondragstart={(event) =>
              startDrag(event, { kind: 'palette', tool: { kind: 'panel' } })}
            ondragend={endDrag}
            >{#if expanded}Panel{/if}</PaletteTile
          >
          {#each genericKinds as kind (kind)}
            {@render paletteTile(
              { kind },
              genericLabels[kind],
              dashboardTileColors.widget,
              expanded
            )}
          {/each}
          {@render scopedPalette('inputs', 'Exposed inputs', expanded)}
          {@render scopedPalette('outputs', 'Exposed outputs', expanded)}
          {#if expanded && unlinkedViews.length}<strong
              >Unlinked dashboards</strong
            >{/if}
          {#each unlinkedViews as [id, layout] (id)}
            {@render paletteTile(
              { kind: 'dashboard_link', viewId: id },
              layout.name,
              dashboardTileColors.layout,
              expanded
            )}
          {/each}
          {#if expanded}<strong>Templates</strong>{/if}
          {#each templateKeys as template (template)}
            {@render paletteTile(
              { kind: 'template', template },
              dashboardTemplates[template],
              dashboardTileColors.layout,
              expanded
            )}
          {/each}
          {#if expanded && childTemplates.size}<strong
              >Subnetwork dashboard templates</strong
            >{/if}
          {#each childTemplates as [key, template] (key)}
            {@render paletteTile(
              { kind: 'subnetwork_template', key },
              template.label,
              dashboardTileColors.layout,
              expanded
            )}
            {#if template.source && !view?.linked_source}
              {@const copy = {
                kind: 'subnetwork_template' as const,
                key,
                embed: true,
              }}
              {@render paletteTile(
                copy,
                toolLabel(copy),
                dashboardTileColors.layout,
                expanded
              )}
            {/if}
          {/each}
        </EditorPalette>
      {/snippet}
      {#snippet actions()}
        <EditorActions label="Dashboard actions">
          {@render graphActions(true)}
          {@render editorViews()}
        </EditorActions>
      {/snippet}
      {@render canvasContent()}
    </EditorLayout>
  {:else}
    <div
      class="dashboard-view"
      data-style={player['Dashboard style'].value}
      style:--font-scale={scale}
    >
      <EditorActions label="Dashboard actions">
        {@render editorViews()}
      </EditorActions>
      {@render canvasContent()}
    </div>
  {/if}

  <Modal id={settingsModalId} size="sm" onClose={() => (placement = undefined)}>
    {#if placement}
      <h2>
        {placement.itemId
          ? 'Configure ' + placement.itemName
          : 'Add ' + toolLabel(placement.tool)}
      </h2>
      <form
        class="item-configuration"
        onsubmit={(event) => {
          event.preventDefault()
          finishPlacement()
        }}
      >
        {#if placement.choosePanel}
          <label
            >Panel
            <select bind:value={placement.panelId}>
              <option value={undefined}>New panel</option>
              {#each view.panels as panel (panel.id)}
                <option value={panel.id}>{panel.label ?? panel.id}</option>
              {/each}
            </select>
          </label>
        {/if}
        {#if placement.tool.kind === 'open_artifact'}
          {#if declared.length}
            <label
              >Output
              <select
                aria-label="Artifact output"
                bind:value={artifactIndex}
                onchange={() => (fileDisplay = 'open_artifact')}
              >
                <option value={-1} disabled>Choose an output</option>
                {#each declared as entry, index (index)}
                  <option value={index}>{entry.label}</option>
                {/each}
              </select>
            </label>
            {#if previewDisplay || fileDisplay !== 'open_artifact'}
              <label
                >Display
                <select bind:value={fileDisplay}>
                  <option value="open_artifact">Result button</option>
                  {#if previewDisplay === 'image' || fileDisplay === 'image'}
                    <option value="image">Image preview</option>
                  {/if}
                  {#if previewDisplay === 'video' || fileDisplay === 'video'}
                    <option value="video">Video preview</option>
                  {/if}
                  {#if previewDisplay === 'csv_plot' || fileDisplay === 'csv_plot'}
                    <option value="csv_plot">CSV plot</option>
                  {/if}
                </select>
              </label>
            {/if}
            {#if fileDisplay === 'csv_plot'}
              <label>X column <input bind:value={csvX} required /></label>
              <label>
                Y columns
                <input
                  bind:value={csvY}
                  placeholder="Column names separated by commas"
                  required
                />
              </label>
            {/if}
          {:else}<p>This workflow has no exposed file outputs.</p>{/if}
        {:else if configuring}
          <label>
            Destination
            <select bind:value={destinationKey} required>
              <option value="" disabled>Choose an input</option>
              {#each destinationOptions as [key, { label }] (key)}
                <option value={key}>{label}</option>
              {/each}
            </select>
          </label>
          {#if !destinationOptions.length}<p>
              No compatible unassigned inputs are available.
            </p>{/if}
          {#if placement.tool.kind === 'slider'}
            <label>
              Start
              <input
                type="number"
                step={destinationField?.kind === 'integer' ? 1 : 'any'}
                min={destinationField?.minimum}
                max={destinationField?.leaf.editor?.maximum}
                bind:value={sliderStart}
                required
              />
            </label>
            <label>
              End
              <input
                type="number"
                step={destinationField?.kind === 'integer' ? 1 : 'any'}
                min={destinationField?.minimum}
                max={destinationField?.leaf.editor?.maximum}
                bind:value={sliderEnd}
                required
              />
            </label>
            {#if destinationField && sliderStart !== undefined && sliderEnd !== undefined && !validControl}
              <p>
                Enter a start below the end within the input's allowed range.
              </p>
            {/if}
          {/if}
        {:else if placement.tool.kind === 'text'}
          <label>Text <textarea bind:value={text} rows="3"></textarea></label>
          <label
            >Font size (px) <input
              type="number"
              min="1"
              step="1"
              bind:value={textStyle.font_size}
            /></label
          >
          <label
            >Custom color
            <input
              type="checkbox"
              checked={Boolean(textStyle.color)}
              onchange={(event) =>
                (textStyle.color = event.currentTarget.checked
                  ? '#303030'
                  : undefined)}
            />
          </label>
          {#if textStyle.color}<label
              >Text color <input
                type="color"
                bind:value={textStyle.color}
              /></label
            >{/if}
          <label
            >Alignment
            <select bind:value={textStyle.alignment}>
              <option value={undefined}>Default</option>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </label>
          <label
            >Bold <input type="checkbox" bind:checked={textStyle.bold} /></label
          >
        {/if}
        <Button
          type="submit"
          variant="action"
          disabled={(configuring && !validControl) ||
            (placement.tool.kind === 'open_artifact' &&
              (artifactIndex < 0 ||
                (fileDisplay === 'csv_plot' &&
                  (!csvX.trim() || !yColumns.length))))}
          >{placement.itemId ? 'Save configuration' : 'Add item'}</Button
        >
        <Button onclick={() => getModal(settingsModalId)?.close()}
          >Cancel</Button
        >
      </form>
    {/if}
  </Modal>
  <Modal id={editModalId} size="sm" onClose={() => (editDraft = undefined)}>
    {#if editDraft}
      <h2>{editDraft.title}</h2>
      <form class="item-configuration" onsubmit={saveEdit}>
        {#if editDraft.kind === 'panel'}
          <label>Panel title <input bind:value={editDraft.label} /></label>
          {#if view.panels.length > 1}
            <label
              >Reading position
              <select bind:value={editDraft.order}>
                {#each view.panels as panel, index (panel.id)}
                  <option value={index}>{index + 1}</option>
                {/each}
              </select>
            </label>
          {/if}
        {:else}
          {@const { destinationId, panelId } = editDraft}
          {@const panel = view.panels.find(({ id }) => id === destinationId)}
          {@const positions =
            (panel?.items.length ?? 0) + Number(destinationId !== panelId)}
          <label>Item label <input bind:value={editDraft.label} /></label>
          {#if view.panels.length > 1}
            <label
              >Move item to
              <select
                value={editDraft.destinationId}
                onchange={(event) => selectItemPanel(event.currentTarget.value)}
              >
                {#each view.panels as panel (panel.id)}
                  <option value={panel.id}>{panel.label ?? panel.id}</option>
                {/each}
              </select>
            </label>
          {/if}
          {#if positions > 1}
            <label>
              Position
              <select aria-label="Position" bind:value={editDraft.order}>
                {#each { length: positions } as _, index (index)}
                  <option value={index}>{index + 1}</option>
                {/each}
              </select>
            </label>
          {/if}
        {/if}
        <Button type="submit" variant="action">Save changes</Button>
        <Button onclick={() => getModal(editModalId)?.close()}>Cancel</Button>
      </form>
    {/if}
  </Modal>
  {#if shown}
    <ConfirmationModal modalId={confirmationModalId} />
  {/if}
</dialog>

{#snippet paletteTile(
  tool: Placement['tool'],
  label: string,
  borderColor: string,
  expanded: boolean
)}
  <PaletteTile
    {borderColor}
    {label}
    disabled={saving}
    onclick={() => chooseDestination(tool)}
    ondragstart={(event) => startDrag(event, { kind: 'palette', tool })}
    ondragend={endDrag}
    >{#if expanded}{label}{/if}</PaletteTile
  >
{/snippet}

{#snippet scopedPalette(
  direction: 'inputs' | 'outputs',
  title: string,
  expanded: boolean
)}
  {#if portSections.some((section) => section[direction].length)}
    {#if expanded}<strong class="port-category">{title}</strong>{/if}
    {#each portSections as section (section.key)}
      {#if portSections.some((candidate) => candidate[direction].length && section.path.every(({ key }, index) => candidate.path[index]?.key === key))}
        <div
          class="port-section"
          style:--depth={expanded ? section.path.length : 0}
        >
          {#if expanded}<h3>
              {section.path.at(-1)?.name ?? 'Main workflow'}
            </h3>{/if}
          <div class="port-tiles" class:collapsed={!expanded}>
            {#each section[direction] as entry (entry)}
              {@render paletteTile(
                entry,
                toolLabel(entry),
                dashboardTileColors.port,
                expanded
              )}
            {/each}
          </div>
        </div>
      {/if}
    {/each}
  {/if}
{/snippet}

{#snippet canvasContent()}
  <div
    class="dashboard-workspace"
    class:editing
    style:--breadcrumb-inset={breadcrumbInset + 'px'}
  >
    <div
      class="dashboard-canvas"
      class:editing
      bind:this={canvas}
      bind:clientHeight={canvasHeight}
      bind:clientWidth={canvasWidth}
      style:--breadcrumb-height={breadcrumbHeight + 'px'}
    >
      <div bind:clientHeight={errorHeight}>
        {#if error}<p class="board" role="alert">{error}</p>{/if}
      </div>
      {@render board()}
    </div>
    {@render breadcrumbs()}
  </div>
{/snippet}

{#snippet editorViews()}
  <EditorBreadcrumb
    current={editing ? 'dashboard-editor' : 'dashboard'}
    disabledReason={saving
      ? 'available when the dashboard is saved'
      : undefined}
    navigate={(target) =>
      target === 'graph-editor' ? closeToWorkflow() : toggleMode()}
  />
{/snippet}

{#snippet breadcrumbs()}
  {#if viewTrail.length}
    <footer class="dashboard-breadcrumbs" bind:clientHeight={breadcrumbHeight}>
      <EditorNavigation label="Dashboard path">
        {#each viewTrail as id, index (id)}
          {#if index > 0}<span aria-hidden="true">›</span>{/if}
          {#if id === viewId}
            {#if nameDraft !== undefined}
              <form class="rename-dashboard" onsubmit={saveName}>
                <input
                  aria-label="Dashboard name"
                  bind:this={nameInput}
                  bind:value={nameDraft}
                  required
                  disabled={saving}
                />
                <button type="submit" disabled={saving || !nameDraft.trim()}
                  >Save name</button
                >
                <button
                  type="button"
                  disabled={saving}
                  onclick={() => (nameDraft = undefined)}>Cancel</button
                >
              </form>
            {:else}
              <span aria-current="location">{config.views[id].name}</span>
              {#if editing}
                <button
                  type="button"
                  class="breadcrumb-icon"
                  title="Rename dashboard"
                  aria-label="Rename dashboard"
                  disabled={saving}
                  onclick={renameView}
                >
                  <EditIcon width="14px" height="14px" />
                </button>
              {/if}
            {/if}
          {:else}
            <button
              type="button"
              class="editor-navigation-button"
              disabled={saving}
              onclick={() => goToView(viewTrail.slice(0, index + 1))}
              >{config.views[id].name}</button
            >
          {/if}
        {/each}
        {#if !editing && runIds.length > 1}
          <label
            >Run
            <select aria-label="Run" bind:value={runId}>
              {#each runIds as id (id)}<option value={id}>{id}</option>{/each}
            </select>
          </label>
        {/if}
      </EditorNavigation>
    </footer>
  {/if}
{/snippet}

{#snippet itemActions(panel: DashboardPanel, item: DashboardItem)}
  <div
    class="node-actions"
    role="group"
    aria-label={'Actions for ' + itemLabel(item)}
  >
    <NodeActionButton
      action="move"
      title={'Move ' + itemLabel(item)}
      disabled={saving}
      onclick={() => editItem(panel, item)}
      ondragstart={(event) =>
        startDrag(event, { kind: 'item', panelId: panel.id, itemId: item.id })}
      ondragend={endDrag}
    />
    {#if item.kind === 'open_artifact' || item.kind === 'csv_plot' || item.kind === 'image' || item.kind === 'text' || isDashboardInputControl(item)}
      <NodeActionButton
        action="configure"
        title={'Configure ' + itemLabel(item)}
        onclick={() => configureItem(panel, item)}
      />
    {/if}
    <NodeActionButton
      action="edit"
      title={'Edit ' + itemLabel(item)}
      onclick={() => editItem(panel, item)}
    />
    <NodeActionButton
      action="delete"
      title={'Delete ' + itemLabel(item)}
      onclick={() => removeItem(panel, item)}
    />
  </div>
{/snippet}

{#snippet board()}
  <form class="board" bind:this={boardForm} onsubmit={submit}>
    {#if !editing && !view?.panels.length}<p>
        This dashboard has no panels.
      </p>{/if}
    <div
      class="grid-stack"
      class:stacked
      class:focused={!!maximized}
      style:min-width={!editing && !maximized && adaptation === 'Preserve grid'
        ? minimumWidth + 'px'
        : undefined}
      class:editing
      class:dragging
      role="region"
      aria-label="Dashboard grid"
      ondragover={dragOver}
      ondrop={dropOnBoard}
      ondragleave={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        )
          clearDropTarget()
      }}
      bind:this={gridElement}
      bind:clientWidth={null, (width) => (narrow = (width ?? 0) <= 660)}
    >
      {#each view?.panels ?? [] as panel, index (JSON.stringify( [viewId, panel.id] ))}
        {@const position = playerPosition(panel)}
        {@const items = visibleItems(panel)}
        <section
          class="grid-stack-item"
          use:panelDoubleClick={panel.id}
          hidden={!!maximized && maximized !== panel.id}
          style:grid-column={editing || stacked || maximized
            ? undefined
            : position
              ? position.x + 1 + ' / span ' + position.w
              : 'span 6'}
          style:grid-row={editing || stacked || maximized
            ? undefined
            : position
              ? position.y + 1 + ' / span ' + position.h
              : 'span 6'}
          class:drop-target={dropPanelId === panel.id}
          data-panel={panel.id}
        >
          <div
            class="grid-stack-item-content"
            class:figure-panel={!editing &&
              items.length === 1 &&
              isFigure(items[0].kind)}
            class:metrics={!editing &&
              items.length > 0 &&
              items.every((item) => item.kind === 'value')}
            class:commands={!editing &&
              items.some((item) => item.kind === 'run_controls')}
          >
            <div class="panel-header">
              <h2 class="panel-handle">{panel.label ?? 'Panel'}</h2>
              {#if !editing}
                {@const action =
                  (maximized ? 'Restore ' : 'Maximize ') +
                  (panel.label ?? 'panel')}
                <button
                  class="panel-size"
                  type="button"
                  aria-label={action}
                  title={action}
                  onclick={() => togglePanel(panel.id)}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    stroke="currentColor"
                    fill="none"
                    stroke-width="1.5"
                    aria-hidden="true"
                  >
                    <path
                      d={maximized
                        ? 'M1 5h4V1m6 0v4h4M1 11h4v4m6 0v-4h4'
                        : 'M1 6V1h5m4 0h5v5M1 10v5h5m4 0h5v-5'}
                    />
                  </svg>
                </button>
              {:else}
                <div
                  class="node-actions"
                  role="group"
                  aria-label="Panel actions"
                >
                  <NodeActionButton
                    action="edit"
                    title="Edit panel"
                    disabled={saving}
                    onclick={() => editPanel(panel, index)}
                  />
                  <NodeActionButton
                    action="delete"
                    title="Delete panel"
                    disabled={saving}
                    onclick={() => removePanel(panel)}
                  />
                </div>
              {/if}
            </div>
            {#each items as item (item.id)}
              {@const isDropTarget =
                itemDrop?.panelId === panel.id && itemDrop?.itemId === item.id}
              <div
                class="dashboard-item"
                class:insert-before={isDropTarget &&
                  itemDrop?.side === 'before'}
                class:insert-after={isDropTarget && itemDrop?.side === 'after'}
                data-dashboard-item={item.id}
                data-kind={item.kind}
              >
                {#if editing && item.kind !== 'dashboard_link'}
                  <div class="item-tools">
                    {#if item.kind !== 'ai_assistant' && (item.kind !== 'stages' || panel.label !== itemLabel(item))}
                      <span>{itemLabel(item)}</span>
                    {/if}
                    {@render itemActions(panel, item)}
                  </div>
                {/if}
                <div inert={editing && item.kind !== 'dashboard_link'}>
                  {#if item.kind === 'inputs'}
                    {@render inputFields(item.fields)}
                  {:else if item.kind === 'value'}
                    {@const value = reportedValue(item.source)}
                    {#if !editing}<strong>{itemLabel(item)}</strong>{/if}
                    <output
                      class="scalar-output"
                      aria-label={itemLabel(item)}
                      class:reported={value !== undefined}
                      title={value !== undefined ? String(value) : undefined}
                      >{value !== undefined
                        ? editing
                          ? String(value)
                          : displayNumber(value, player['Number format'].value)
                        : run && !active
                          ? 'No value reported'
                          : 'Available after the run'}</output
                    >
                  {:else if item.kind === 'file_input'}
                    {@const file = inputFile(item.source.node_path)}
                    {@const status =
                      fileStatuses[JSON.stringify(item.source.node_path)]}
                    <div class="input-file">
                      {#if !editing}<strong
                          >{file?.label ?? itemLabel(item)}</strong
                        >{/if}
                      {#if file?.path}<p>{file.path}</p>{/if}
                      {#if status === 'available'}
                        <Button
                          disabled={pending || fileBusy}
                          onclick={() =>
                            manageInputFile(
                              item.source.node_path,
                              'open'
                            ).catch(reportInputFileError)}>Open file</Button
                        >
                      {/if}
                      <Button
                        disabled={pending ||
                          fileBusy ||
                          status === 'unavailable'}
                        onclick={() =>
                          manageInputFile(
                            item.source.node_path,
                            'choose'
                          ).catch(reportInputFileError)}
                      >
                        {status === 'available'
                          ? 'Replace file'
                          : 'Select a file before running'}
                      </Button>
                      {#if status === 'unavailable'}<p>
                          {window.electron
                            ? 'File selection requires a local backend directory.'
                            : 'Local file selection requires the desktop app.'}
                        </p>{/if}
                    </div>
                  {:else if isDashboardInputControl(item)}
                    {#key workflow}
                      <DashboardControl
                        control={item}
                        field={destinations.get(
                          dashboardInputKey(item.destination)
                        )?.field}
                        disabled={pending}
                      />
                    {/key}
                  {:else if item.kind === 'run_controls'}
                    <div class="run-controls">
                      {#if workflowService.operations.includes('submit')}
                        <Button
                          type="submit"
                          variant="action"
                          fullWidth={!editing}
                          disabled={pending}
                          >{runPhase === 'validating'
                            ? 'Validating…'
                            : runPhase === 'submitting'
                              ? 'Submitting…'
                              : pending
                                ? 'Working…'
                                : 'Start run'}</Button
                        >
                      {/if}
                      {#if active && run?.scheduling && workflowService.operations.includes(schedulingOperation)}
                        <Button
                          fullWidth={!editing}
                          disabled={pending || scheduling === 'resuming'}
                          onclick={() => updateRun(schedulingOperation)}
                          >{schedulingOperation === 'pause'
                            ? 'Pause'
                            : 'Resume'}</Button
                        >
                      {/if}
                      {#if active && workflowService.operations.includes('cancel')}
                        <Button
                          fullWidth={!editing}
                          disabled={pending || run?.cancellation_requested}
                          onclick={() => updateRun('cancel')}>Cancel run</Button
                        >
                      {/if}
                    </div>
                  {:else if item.kind === 'run_status'}
                    <div role="status">
                      {#if run}
                        <strong class:success={run.state === 'succeeded'}
                          >{run.state}</strong
                        >
                        {#if editing}<p><code>{run.run_id}</code></p>
                        {:else}
                          <details
                            open={player['Run details'].value === 'Expanded'}
                          >
                            <summary>Run details</summary>
                            <code>{run.run_id}</code>
                          </details>
                        {/if}
                        {#if states.length}
                          <progress
                            value={finished}
                            max={states.length}
                            aria-label="Nodes finished"
                          ></progress>
                          <p>{finished} of {states.length} nodes finished</p>
                        {/if}
                        {#if run.error}<p role="alert">
                            {run.error.message}
                          </p>{/if}
                      {:else}<p>No run submitted from this dashboard.</p>{/if}
                    </div>
                  {:else if item.kind === 'stages'}
                    <DashboardRunStages
                      nodes={workflow?.workflow.nodes ?? {}}
                      {states}
                    />
                  {:else if item.kind === 'dashboard_link'}
                    {#snippet groupActions()}
                      {@render itemActions(panel, item)}
                    {/snippet}
                    <OpenGroupButton
                      title="Open dashboard"
                      fullWidth={!editing}
                      label={itemLabel(item)}
                      actions={editing ? groupActions : undefined}
                      disabled={!Object.hasOwn(config.views, item.view_id) ||
                        viewTrail.includes(item.view_id)}
                      onclick={() => navigate(item.view_id)}
                    />
                  {:else if shown && item.kind === 'ai_assistant'}
                    <WorkflowAssistant label={itemLabel(item)} />
                  {:else if item.kind === 'text'}
                    <p
                      class="dashboard-text"
                      style:font-size={item.style?.font_size
                        ? item.style.font_size + 'px'
                        : undefined}
                      style:color={item.style?.color}
                      style:text-align={item.style?.alignment}
                      style:font-weight={item.style?.bold ? 'bold' : undefined}
                    >
                      {item.text}
                    </p>
                  {:else if shown && item.kind === 'local_csv_plot'}
                    {#if sidecarDirectory}
                      <DashboardArtifact
                        localCsv={{
                          directory: sidecarDirectory,
                          path: item.path,
                        }}
                        runId=""
                        active={false}
                        label={itemLabel(item)}
                        mode="csv"
                        player={!editing}
                        plot={{
                          xColumn: item.x_column,
                          yColumns: item.y_columns,
                        }}
                        {onopen}
                        {onopencsv}
                      />
                    {:else}<p>
                        Open the workflow from a local file to see this plot.
                      </p>{/if}
                  {:else if shown && item.kind === 'local_video'}
                    {#if sidecarDirectory}
                      <DashboardArtifact
                        localVideo={{
                          directory: sidecarDirectory,
                          path: item.path,
                        }}
                        runId=""
                        active={false}
                        label={itemLabel(item)}
                        mode="video"
                        {onopen}
                        {onopenvideo}
                      />
                    {:else}
                      <p>
                        Open the workflow from a local file to see this video.
                      </p>
                    {/if}
                  {:else if shown && (item.kind === 'image' || item.kind === 'video' || item.kind === 'open_artifact')}
                    {#key runId}
                      <DashboardArtifact
                        source={item.source}
                        {runId}
                        {active}
                        fullWidth={!editing}
                        label={itemLabel(item)}
                        mode={item.kind === 'open_artifact'
                          ? 'open'
                          : item.kind}
                        {onopen}
                      />
                    {/key}
                  {:else if shown && item.kind === 'csv_plot'}
                    {#if item.x_column && item.y_columns.length}
                      {#key runId}
                        <DashboardArtifact
                          source={item.source}
                          {runId}
                          {active}
                          label={item.label}
                          mode="csv"
                          player={!editing}
                          plot={{
                            xColumn: item.x_column,
                            yColumns: item.y_columns,
                          }}
                          {onopen}
                        />
                      {/key}
                    {:else}<p>Choose the CSV columns.</p>{/if}
                  {/if}
                </div>
              </div>
            {:else}
              {#if editing}<p class="empty-panel">Drop a widget here.</p>{/if}
            {/each}
          </div>
        </section>
      {/each}
    </div>
  </form>
{/snippet}

{#snippet inputFields(fields?: DashboardInputSource[])}
  {@const groups = displayedInputFields(fields)}
  {#key workflow}
    {#each groups as group (group.key)}
      <fieldset disabled={pending}>
        <legend>{group.name}</legend>
        {#each group.fields as field (field.key)}
          <label>
            <span>{field.label}</span>
            {#if field.kind === 'boolean'}
              <input
                type="checkbox"
                checked={field.leaf.value === 'true'}
                onchange={(e) =>
                  (field.leaf.value = String(e.currentTarget.checked))}
              />
            {:else if field.kind === 'selection'}
              <select
                value={field.leaf.value}
                required
                onchange={(e) => (field.leaf.value = e.currentTarget.value)}
              >
                {#if !field.choices.includes(field.leaf.value)}<option
                    value=""
                    selected
                    disabled>Choose an option</option
                  >{/if}
                {#each field.choices as option (option)}<option value={option}
                    >{option}</option
                  >{/each}
              </select>
            {:else if field.kind === 'integer' || field.kind === 'number'}
              <input
                type="number"
                value={field.leaf.value}
                required
                step={field.kind === 'integer' ? 1 : 'any'}
                min={field.minimum}
                max={field.leaf.editor?.maximum}
                oninput={(e) => (field.leaf.value = e.currentTarget.value)}
              />
            {:else}
              <input
                type="text"
                value={field.leaf.value}
                oninput={(e) => (field.leaf.value = e.currentTarget.value)}
              />
            {/if}
          </label>
        {/each}
      </fieldset>
    {:else}<p>This workflow has no exposed inputs to edit here.</p>{/each}
  {/key}
{/snippet}

<style>
  .port-category {
    width: 100%;
  }
  .port-section {
    box-sizing: border-box;
    width: 100%;
    padding-inline-start: calc(var(--depth) * 0.85rem);
  }
  .port-section h3 {
    font-size: 0.9rem;
    margin: 0 0 0.45rem;
  }
  .port-tiles {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }
  /* Collapsed tiles are wider than the narrow palette's content box: centre
     them like the top-level tiles, which the container centres. Without their
     headings the sections cannot be read, so tiles take the container's spacing. */
  .port-tiles.collapsed {
    justify-content: center;
    gap: 1rem;
  }
  .input-file {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  .input-file p {
    width: 100%;
    margin: 0;
    overflow-wrap: anywhere;
  }
  .scalar-output {
    display: block;
    overflow-wrap: anywhere;
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    inset: 0;
    width: 100vw;
    height: 100vh;
    max-width: none;
    max-height: none;
    margin: 0;
    border: 0;
    padding: 0;
    overflow: hidden;
    color: var(--ternary-color);
    background: var(--surface-color);
  }
  .dashboard-workspace,
  .dashboard-canvas,
  form.board {
    display: flex;
    flex-direction: column;
  }
  .dashboard-view {
    display: flex;
    flex: 1;
    min-height: 0;
  }
  .dashboard-workspace {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
  }
  .dashboard-workspace.editing {
    height: 100%;
  }
  .dashboard-canvas {
    flex: 1;
    min-height: 0;
    overflow: auto;
    /* Keep controls reachable when the breadcrumb overlaps them. */
    padding-block-end: calc(var(--breadcrumb-height) + var(--breadcrumb-inset));
    scroll-padding-block-end: calc(
      var(--breadcrumb-height) + var(--breadcrumb-inset)
    );
  }
  .dashboard-canvas.editing {
    scrollbar-gutter: stable;
  }
  form.board {
    flex: 1 0 auto;
    width: 100%;
  }
  .item-configuration {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.65rem;
  }
  h2 {
    font-size: 1.15rem;
    margin: 0 0 0.8rem;
  }
  h2,
  p {
    overflow-wrap: anywhere;
  }
  .dashboard-text {
    white-space: pre-wrap;
  }
  strong {
    width: 100%;
  }
  .item-configuration label {
    width: 100%;
    justify-content: space-between;
  }
  .item-configuration select {
    max-width: 70%;
  }
  .panel-header,
  .item-tools {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
  }
  .panel-handle {
    flex: 1;
    min-width: 0;
  }
  .item-tools > span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .node-actions {
    display: flex;
    flex-shrink: 0;
    gap: 0.4vw;
    margin-inline-start: auto;
  }

  .dashboard-breadcrumbs {
    position: absolute;
    z-index: 5;
    inset-inline-start: var(--breadcrumb-inset);
    inset-block-end: var(--breadcrumb-inset);
    max-width: calc(100% - 2 * var(--breadcrumb-inset));
    pointer-events: none;
  }

  .dashboard-breadcrumbs :global(:is(button, input, select)) {
    pointer-events: auto;
  }

  .breadcrumb-icon,
  .rename-dashboard button {
    border: 1px solid var(--ternary-color);
    border-radius: 62rem;
    padding: 0.2rem 0.75rem;
    background: var(--secondary-color);
    color: inherit;
    cursor: pointer;
  }
  .breadcrumb-icon {
    display: inline-flex;
    align-items: center;
  }
  .rename-dashboard {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .grid-stack {
    flex: 1 0 auto;
    border-radius: 0.7rem;
  }
  /* Leave room for GridStack's edge scrolling during a move or resize. */
  .grid-stack.editing:has(
      :global(.ui-draggable-dragging, .ui-resizable-resizing)
    )::after {
    position: absolute;
    top: 100%;
    inset-inline: 0;
    height: var(--gs-cell-height);
    content: '';
    pointer-events: none;
  }
  .grid-stack.editing {
    background-color: var(--background-color);
    background-image: radial-gradient(var(--border-color) 1px, transparent 1px);
    background-size: 15px 15px;
  }
  .grid-stack-item-content {
    box-sizing: border-box;
    background: var(--primary-color);
    padding: 1.1rem;
    border: 1px solid var(--border-color);
    border-radius: 0.65rem;
    overflow: auto;
  }
  .grid-stack.dragging {
    outline: 1px dashed var(--border-color-hover);
  }
  .drop-target > .grid-stack-item-content {
    outline: 2px solid var(--border-color-hover);
    outline-offset: -2px;
  }
  .editing .panel-handle {
    cursor: grab;
    padding-bottom: 0.5rem;
    border-bottom: 1px dashed var(--border-color-hover);
  }
  .dashboard-item {
    margin-block: 0.6rem;
  }
  .insert-before {
    box-shadow: 0 -2px var(--border-color-hover);
  }
  .insert-after {
    box-shadow: 0 2px var(--border-color-hover);
  }
  .empty-panel {
    color: var(--ternary-color);
    opacity: 0.72;
  }
  .run-controls {
    display: grid;
    gap: 0.4rem;
    padding: 0.75rem 0;
  }
  fieldset {
    margin: 0 0 0.7rem;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  legend {
    font-weight: 600;
    margin-bottom: 0.4rem;
  }
  label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
  fieldset label {
    display: flex;
    justify-content: space-between;
    padding-block: 0.4rem;
  }
  select,
  textarea,
  input:not([type='checkbox']) {
    max-width: 100%;
    min-width: 0;
  }
  fieldset input:not([type='checkbox']),
  fieldset select {
    width: 52%;
    box-sizing: border-box;
  }
  progress {
    width: 100%;
  }
</style>
