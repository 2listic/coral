<script lang="ts">
  import { onDestroy, tick } from 'svelte'
  import { GridStack } from 'gridstack'
  import 'gridstack/dist/gridstack.min.css'
  import {
    canLinkDashboard,
    dashboardKey,
    type DashboardInputSource,
    declaredArtifacts,
    readDashboards,
    validGridPosition,
    type ArtifactSource,
    type DashboardDocument,
    type DashboardItem,
    type DashboardPanel,
    type DashboardTextStyle,
    type GridPosition,
  } from '../dashboard/model'
  import {
    dashboardTemplates,
    templateDashboard,
    type DashboardTemplate,
  } from '../dashboard/templates'
  import type { RunArtifact, WorkflowDocument } from '../types/executionService'
  import { workflowService } from '../stores/workflowService.svelte'
  import { dashboardFields } from '../parameters/dashboardFields'
  import { confirmAction } from '../stores/confirmation.svelte'
  import { NodeType, nodeColors } from '../types/nodeTypes'
  import Button from './layout/Button.svelte'
  import EditorLayout from './layout/EditorLayout.svelte'
  import EditorActions from './layout/EditorActions.svelte'
  import EditorActionButton from './layout/EditorActionButton.svelte'
  import BackIcon from './icons/BackIcon.svelte'
  import DownloadIcon from './icons/DownloadIcon.svelte'
  import OpenIcon from './icons/OpenIcon.svelte'
  import EditorPalette from './layout/EditorPalette.svelte'
  import EditorNavigation from './layout/EditorNavigation.svelte'
  import NodeActionButton from './layout/NodeActionButton.svelte'
  import OpenGroupButton from './layout/OpenGroupButton.svelte'
  import EditIcon from './icons/EditIcon.svelte'
  import Modal, { getModal } from './layout/Modal.svelte'
  import PaletteTile from './layout/PaletteTile.svelte'
  import DashboardArtifact from './DashboardArtifact.svelte'
  import DashboardRunStages from './DashboardRunStages.svelte'
  import WorkflowAssistant from './WorkflowAssistant.svelte'

  let {
    onsave,
    onopen,
    onvisibilitychange,
  }: {
    onsave: (_dashboard: DashboardDocument) => Promise<boolean>
    onopen: (_artifact: RunArtifact) => void
    onvisibilitychange: (_visible: boolean) => void
  } = $props()

  let dialog: HTMLDialogElement
  let gridElement: HTMLDivElement
  let canvas = $state<HTMLDivElement>()
  let canvasHeight = $state(0)
  let errorHeight = $state(0)
  const minimumCellHeight = 52
  let grid = $state.raw<GridStack | null>(null)
  let editing = $state(false)
  let shown = $state(false)
  let narrow = $state(false)
  let workflow = $state.raw<WorkflowDocument>()
  let title = $state('')
  let config = $state(readDashboards(undefined))
  let viewId = $state('')
  type ItemKind = DashboardItem['kind']
  type FileDisplay = 'open_artifact' | 'image' | 'csv_plot'
  type GenericItem = Exclude<ItemKind, 'image' | 'csv_plot' | 'dashboard_link'>
  type PaletteTool =
    | { kind: 'panel' }
    | { kind: 'template'; template: DashboardTemplate }
    | { kind: 'dashboard_link'; viewId: string }
    | { kind: 'file'; source: ArtifactSource }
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
  let draggedTool = $state.raw<PaletteTool>()
  let dropPanelId = $state<string>()
  let viewTrail = $state<string[]>([])
  let nameDraft = $state<string>()
  let nameInput = $state<HTMLInputElement>()
  const settingsModalId = 'dashboard-item-settings'
  const editModalId = 'dashboard-edit'
  type EditDraft = {
    panelId: string
    label: string
    title: string
  } & (
    | { kind: 'panel'; order: number }
    | { kind: 'item'; itemId: string; destinationId: string }
  )
  let editDraft = $state<EditDraft>()
  const dragType = 'application/x-dealiix-dashboard'
  let artifactIndex = $state(-1)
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
  let error = $state('')
  const view = $derived(config.views[viewId])
  const declared = $derived(
    workflow ? declaredArtifacts(workflow.workflow) : []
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
    inputs: 'Exposed inputs',
    run_controls: 'Run controls',
    run_status: 'Run status',
    stages: 'Run stages',
    ai_assistant: 'AI Assistant',
    text: 'Text',
    open_artifact: 'Open result',
  }
  const genericKinds = Object.keys(genericLabels) as GenericItem[]

  function artifactKey({ node_path, name }: ArtifactSource) {
    return JSON.stringify([node_path, name])
  }

  function displayForFile(name = '') {
    if (/\.(png|jpe?g|gif|webp)$/i.test(name)) return 'image'
    if (/\.csv$/i.test(name)) return 'csv_plot'
  }

  function toolLabel(tool: PaletteTool) {
    switch (tool.kind) {
      case 'panel':
        return 'Panel'
      case 'template':
        return dashboardTemplates[tool.template]
      case 'dashboard_link':
        return config.views[tool.viewId]?.name ?? 'Dashboard'
      case 'file':
        return artifactNames.get(artifactKey(tool.source)) ?? tool.source.name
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
    if (item.kind === 'image' || item.kind === 'csv_plot')
      return item.source.name
    return genericLabels[item.kind]
  }

  /** Open the authoring view or player using the saved default dashboard. */
  export async function open(
    source: WorkflowDocument,
    label: string,
    configure = false,
    initialView?: string,
    selectedRun?: string
  ) {
    const next = readDashboards(source.extensions?.[dashboardKey])
    if (initialView && !Object.hasOwn(next.views, initialView))
      throw new Error(`Unknown dashboard page ${initialView}`)
    destroyGrid()
    workflow = { ...source, workflow: structuredClone(source.workflow) }
    sourceGraph = JSON.stringify(source.workflow)
    if (selectedRun) selectRun(selectedRun)
    title = label
    editing = configure
    config = next
    viewId = initialView ?? config.default_view
    viewTrail =
      viewId === config.default_view ? [viewId] : [config.default_view, viewId]
    nameDraft = undefined
    placement = undefined
    endDrag()
    error = ''
    shown = true
    onvisibilitychange(true)
    await tick()
    if (!dialog.open) dialog.showModal()
    initializeGrid()
  }

  export function draftOpen() {
    return shown && editing
  }

  export async function refreshWorkflow(source: WorkflowDocument) {
    if (!shown || editing) return
    const graph = JSON.stringify(source.workflow)
    if (graph !== sourceGraph) {
      sourceGraph = graph
      workflow = { ...source, workflow: structuredClone(source.workflow) }
    }
    const next = readDashboards(source.extensions?.[dashboardKey])
    if (JSON.stringify(config) === JSON.stringify(next)) return
    await editGrid(() => {
      config = next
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
      Math.max(minimumCellHeight, (availableHeight - errorHeight) / rows)
    )
  }

  function initializeGrid() {
    if (!shown || !view || !gridElement) return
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
    fitGridHeight()
    restoreReadingOrder()
  }

  function destroyGrid() {
    grid?.destroy(false)
    grid = null
  }

  function close() {
    destroyGrid()
    shown = false
    onvisibilitychange(false)
  }

  onDestroy(() => {
    if (shown) close()
  })

  $effect(() => {
    grid?.setStatic(!editing || narrow)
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

  const toggleMode = () =>
    editGrid(() => {
      editing = !editing
      nameDraft = undefined
      error = ''
    })

  async function goToView(path: string[]) {
    await editGrid(() => {
      viewTrail = path
      viewId = path[path.length - 1]
      nameDraft = undefined
      error = ''
    })
    dialog.scrollTop = 0
    canvas?.scrollTo(0, 0)
  }

  function navigate(id: string) {
    if (!Object.hasOwn(config.views, id) || viewTrail.includes(id)) return
    void goToView([...viewTrail, id])
  }

  function createView(template: DashboardTemplate) {
    const id = crypto.randomUUID()
    config.views[id] = templateDashboard(template)
    return id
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
    view.name = name
    nameDraft = undefined
  }

  function addPanel(position?: GridPosition, item?: DashboardItem) {
    if (!view) return
    const id = crypto.randomUUID()
    const label = 'Panel ' + (view.panels.length + 1)
    void editGrid(() => {
      view.panels.push({ id, label, grid: position, items: item ? [item] : [] })
    })
  }

  function removePanel(panel: DashboardPanel) {
    void editGrid(() => {
      view.panels = view.panels.filter((item) => item.id !== panel.id)
      if (placement?.panelId === panel.id) getModal(settingsModalId)?.close()
    })
  }

  function movePanel(index: number, delta: number) {
    void editGrid(() => {
      const panels = [...view.panels]
      const [panel] = panels.splice(index, 1)
      panels.splice(index + delta, 0, panel)
      view.panels = panels
    })
  }

  function startDrag(event: DragEvent, tool: PaletteTool) {
    if (!event.dataTransfer || saving) return
    event.dataTransfer.setData(dragType, tool.kind)
    event.dataTransfer.effectAllowed = 'copy'
    draggedTool = tool
  }

  function endDrag() {
    draggedTool = undefined
    dropPanelId = undefined
  }

  function panelUnderPointer(event: DragEvent) {
    return event.target instanceof Element
      ? event.target.closest<HTMLElement>('[data-panel]')?.dataset.panel
      : undefined
  }

  function dragOver(event: DragEvent) {
    if (
      !editing ||
      !draggedTool ||
      !event.dataTransfer?.types.includes(dragType)
    )
      return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    dropPanelId =
      draggedTool.kind === 'panel' ? undefined : panelUnderPointer(event)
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

  function dropTool(event: DragEvent) {
    if (
      !editing ||
      !draggedTool ||
      event.dataTransfer?.getData(dragType) !== draggedTool.kind
    )
      return
    event.preventDefault()
    const tool = draggedTool
    endDrag()
    const panelId = tool.kind === 'panel' ? undefined : panelUnderPointer(event)
    const position = panelId ? undefined : dropPosition(event)
    if (tool.kind === 'panel') addPanel(position)
    else beginPlacement({ tool, panelId, grid: position })
  }

  const yColumns = $derived([
    ...new Set(
      csvY
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean)
    ),
  ])

  function insertItem(item: DashboardItem, destination: Placement) {
    const panel = view.panels.find(({ id }) => id === destination.panelId)
    if (panel && destination.itemId) {
      const index = panel.items.findIndex(({ id }) => id === destination.itemId)
      if (index >= 0) panel.items[index] = item
    } else if (panel) panel.items.push(item)
    else addPanel(destination.grid, item)
    getModal(settingsModalId)?.close()
  }

  function beginPlacement(destination: Placement) {
    const { tool, choosePanel } = destination
    if (tool.kind === 'template' && !view.panels.length) {
      void editGrid(() => {
        view.panels = templateDashboard(tool.template).panels
        error = ''
      })
      getModal(settingsModalId)?.close()
      return
    }

    const id = crypto.randomUUID()

    if (!choosePanel) {
      switch (tool.kind) {
        case 'template':
          insertItem(
            { id, kind: 'dashboard_link', view_id: createView(tool.template) },
            destination
          )
          return
        case 'dashboard_link':
          if (canLinkDashboard(config.views, viewId, tool.viewId))
            insertItem(
              { id, kind: 'dashboard_link', view_id: tool.viewId },
              destination
            )
          return
        case 'file':
          insertItem(
            { id, kind: 'open_artifact', source: tool.source },
            destination
          )
          return
        case 'inputs':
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
      item.kind === 'text'
        ? { kind: 'text' as const }
        : { kind: 'open_artifact' as const }

    placement = {
      tool,
      panelId: panel.id,
      itemId: item.id,
      itemName: itemLabel(item),
    }
    text = item.kind === 'text' ? item.text : ''
    textStyle = item.kind === 'text' ? { ...item.style } : {}
    csvX = item.kind === 'csv_plot' ? item.x_column : ''
    csvY = item.kind === 'csv_plot' ? item.y_columns.join(', ') : ''
    fileDisplay =
      item.kind === 'image' || item.kind === 'csv_plot'
        ? item.kind
        : 'open_artifact'
    artifactIndex =
      'source' in item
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
      tool.kind !== 'open_artifact'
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
      label: item.label ?? '',
      title: 'Edit ' + itemLabel(item),
    }
    getModal(editModalId)?.open()
  }

  function removeItem(panel: DashboardPanel, item: DashboardItem) {
    panel.items = panel.items.filter(({ id }) => id !== item.id)
  }

  function saveEdit(event: SubmitEvent) {
    event.preventDefault()
    if (!editDraft) return
    const index = view.panels.findIndex(({ id }) => id === editDraft?.panelId)
    if (index < 0) return
    const panel = view.panels[index]
    const label = editDraft.label.trim() || undefined
    if (editDraft.kind === 'panel') {
      panel.label = label
      if (editDraft.order !== index) movePanel(index, editDraft.order - index)
    } else {
      const itemId = editDraft.itemId
      const item = panel.items.find(({ id }) => id === itemId)
      if (!item) return
      item.label = label
      const destinationId = editDraft.destinationId
      const destination = view.panels.find(({ id }) => id === destinationId)
      if (destination && destination.id !== panel.id) {
        destination.items.push(
          destination.items.some(({ id }) => id === itemId)
            ? { ...item, id: crypto.randomUUID() }
            : item
        )
        removeItem(panel, item)
      }
    }
    getModal(editModalId)?.close()
  }

  async function save() {
    if (saving) return
    capturePositions()
    if (
      Object.values(config.views).some(
        ({ name, panels }) =>
          !name.trim() || panels.some((panel) => !panel.items.length)
      )
    ) {
      error =
        'Name each dashboard and add an item to every panel before saving.'
      return
    }
    if (
      Object.values(config.views).some(({ panels }) =>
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
      return
    }
    error = ''
    saving = true
    try {
      await onsave($state.snapshot(config))
    } finally {
      saving = false
    }
  }

  function selectRun(id: string) {
    runId = id
    if (!runIds.includes(id)) runIds = [id, ...runIds]
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (
      editing ||
      !workflow ||
      pending ||
      !workflowService.operations.includes('submit')
    )
      return
    pending = true
    error = ''
    try {
      const result = await workflowService.submit(workflow)
      selectRun(result.run_id)
    } catch (reason) {
      error = reason instanceof Error ? reason.message : String(reason)
    } finally {
      pending = false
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

<dialog
  bind:this={dialog}
  onclose={close}
  oncancel={(event) => {
    const modal = [settingsModalId, editModalId]
      .map(getModal)
      .find((entry) => entry?.isVisible())
    if (modal) {
      event.preventDefault()
      modal.close()
    } else if (saving) event.preventDefault()
  }}
  aria-label={title}
  onkeydown={(event) => event.stopPropagation()}
>
  {#if editing}
    <EditorLayout>
      {#snippet palette(expanded)}
        <EditorPalette label="Dashboard palette" showLabels={expanded}>
          <PaletteTile
            borderColor={nodeColors[NodeType.NETWORK]}
            label="Panel"
            disabled={saving}
            onclick={() => addPanel()}
            ondragstart={(event) => startDrag(event, { kind: 'panel' })}
            ondragend={endDrag}
            >{#if expanded}Panel{/if}</PaletteTile
          >
          {#each genericKinds as kind (kind)}
            {@render paletteTile(
              { kind },
              genericLabels[kind],
              nodeColors[NodeType.FUNCTION],
              expanded
            )}
          {/each}
          {#if expanded && declared.length}<strong>Exposed files</strong>{/if}
          {#each declared as entry (artifactKey(entry.source))}
            {@render paletteTile(
              { kind: 'file', source: entry.source },
              entry.nodeName === entry.source.name
                ? entry.nodeName
                : entry.nodeName + ' · ' + entry.source.name,
              nodeColors[NodeType.FUNCTION],
              expanded
            )}
          {/each}
          {#if expanded && unlinkedViews.length}<strong
              >Unlinked dashboards</strong
            >{/if}
          {#each unlinkedViews as [id, layout] (id)}
            {@render paletteTile(
              { kind: 'dashboard_link', viewId: id },
              layout.name,
              nodeColors[NodeType.NETWORK],
              expanded
            )}
          {/each}
          {#if expanded}<strong>Templates</strong>{/if}
          {#each templateKeys as template (template)}
            {@render paletteTile(
              { kind: 'template', template },
              dashboardTemplates[template],
              nodeColors[NodeType.NETWORK],
              expanded
            )}
          {/each}
        </EditorPalette>
      {/snippet}
      {#snippet actions()}
        <EditorActions label="Dashboard actions">
          <EditorActionButton
            title="Save dashboard"
            label="Save"
            onclick={save}
            disabled={saving ||
              Boolean(placement || editDraft) ||
              nameDraft !== undefined}
          >
            {#snippet icon()}<DownloadIcon
                width="30px"
                height="30px"
              />{/snippet}
          </EditorActionButton>
          <EditorActionButton
            title="Open dashboard"
            label="Open"
            onclick={toggleMode}
            disabled={saving}
          >
            {#snippet icon()}<OpenIcon width="30px" height="30px" />{/snippet}
          </EditorActionButton>
          <EditorActionButton
            title="Back to editor"
            label="Back to editor"
            onclick={() => dialog.close()}
            disabled={saving}
          >
            {#snippet icon()}<BackIcon width="30px" height="30px" />{/snippet}
          </EditorActionButton>
        </EditorActions>
      {/snippet}
      {@render canvasContent()}
    </EditorLayout>
  {:else}
    <div class="dashboard-player">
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
          disabled={placement.tool.kind === 'open_artifact' &&
            (artifactIndex < 0 ||
              (fileDisplay === 'csv_plot' &&
                (!csvX.trim() || !yColumns.length)))}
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
          <label>Item label <input bind:value={editDraft.label} /></label>
          {#if view.panels.length > 1}
            <label
              >Move item to
              <select bind:value={editDraft.destinationId}>
                {#each view.panels as panel (panel.id)}
                  <option value={panel.id}>{panel.label ?? panel.id}</option>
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
    ondragstart={(event) => startDrag(event, tool)}
    ondragend={endDrag}
    >{#if expanded}{label}{/if}</PaletteTile
  >
{/snippet}

{#snippet canvasContent()}
  <div class="dashboard-workspace">
    <div
      class="dashboard-canvas"
      bind:this={canvas}
      bind:clientHeight={canvasHeight}
    >
      <div bind:clientHeight={errorHeight}>
        {#if error}<p class="board" role="alert">{error}</p>{/if}
      </div>
      {@render board()}
    </div>
    {@render breadcrumbs()}
  </div>
{/snippet}

{#snippet breadcrumbs()}
  {#if viewTrail.length}
    <footer class="dashboard-breadcrumbs">
      <EditorNavigation label="Dashboard breadcrumb">
        {#if !editing}
          <button type="button" onclick={toggleMode}
            >Back to dashboard editor</button
          >
          <span aria-hidden="true">/</span>
        {/if}
        {#each viewTrail as id, index (id)}
          {#if index > 0}<span aria-hidden="true">/</span>{/if}
          {#if id === viewId}
            {#if nameDraft !== undefined}
              <form class="rename-dashboard" onsubmit={saveName}>
                <input
                  aria-label="Dashboard name"
                  bind:this={nameInput}
                  bind:value={nameDraft}
                  required
                />
                <button type="submit" disabled={!nameDraft.trim()}
                  >Save name</button
                >
                <button type="button" onclick={() => (nameDraft = undefined)}
                  >Cancel</button
                >
              </form>
            {:else}
              <span aria-current="page">{config.views[id].name}</span>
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
    {#if 'source' in item || item.kind === 'text'}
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
  <form class="board" onsubmit={submit}>
    {#if !editing && !view?.panels.length}<p>
        This dashboard has no panels.
      </p>{/if}
    <div
      class="grid-stack"
      class:editing
      class:dragging={draggedTool}
      role="region"
      aria-label="Dashboard grid"
      ondragover={dragOver}
      ondrop={dropTool}
      ondragleave={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        )
          dropPanelId = undefined
      }}
      bind:this={gridElement}
      bind:clientWidth={null, (width) => (narrow = (width ?? 0) <= 660)}
    >
      {#each view?.panels ?? [] as panel, index (JSON.stringify( [viewId, panel.id] ))}
        <section
          class="grid-stack-item"
          class:drop-target={dropPanelId === panel.id}
          data-panel={panel.id}
        >
          <div class="grid-stack-item-content">
            <div class="panel-header">
              <h2 class="panel-handle">{panel.label ?? 'Panel'}</h2>
              {#if editing}
                <div
                  class="node-actions"
                  role="group"
                  aria-label="Panel actions"
                >
                  <NodeActionButton
                    action="edit"
                    title="Edit panel"
                    onclick={() => editPanel(panel, index)}
                  />
                  <NodeActionButton
                    action="delete"
                    title="Delete panel"
                    onclick={() => removePanel(panel)}
                  />
                </div>
              {/if}
            </div>
            {#each panel.items as item (item.id)}
              <div class="dashboard-item" data-dashboard-item={item.id}>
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
                  {:else if item.kind === 'run_controls'}
                    {#if workflowService.operations.includes('submit')}
                      <Button type="submit" variant="action" disabled={pending}
                        >{pending ? 'Working…' : 'Start run'}</Button
                      >
                    {/if}
                    {#if active && run?.scheduling && workflowService.operations.includes(schedulingOperation)}
                      <Button
                        disabled={pending || scheduling === 'resuming'}
                        onclick={() => updateRun(schedulingOperation)}
                        >{schedulingOperation === 'pause'
                          ? 'Pause'
                          : 'Resume'}</Button
                      >
                    {/if}
                    {#if active && workflowService.operations.includes('cancel')}
                      <Button
                        disabled={pending || run?.cancellation_requested}
                        onclick={() => updateRun('cancel')}>Cancel run</Button
                      >
                    {/if}
                  {:else if item.kind === 'run_status'}
                    <div role="status">
                      {#if run}
                        <strong>{run.state}</strong>
                        <p><code>{run.run_id}</code></p>
                        {#if states.length}
                          <progress
                            value={finished}
                            max={states.length}
                            aria-label="Nodes finished"
                          ></progress>
                          <p>{finished} of {states.length} nodes finished</p>
                        {/if}
                        {#if run.error}<p>{run.error.message}</p>{/if}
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
                  {:else if shown && (item.kind === 'image' || item.kind === 'open_artifact')}
                    {#key runId}
                      <DashboardArtifact
                        source={item.source}
                        {runId}
                        {active}
                        label={itemLabel(item)}
                        mode={item.kind === 'image' ? 'image' : 'open'}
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
            {/each}
          </div>
        </section>
      {/each}
    </div>
  </form>
{/snippet}

{#snippet inputFields(fields?: DashboardInputSource[])}
  {@const groups = workflow ? dashboardFields(workflow, fields) : []}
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
  dialog {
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
  .dashboard-player {
    position: relative;
    height: 100%;
  }
  .dashboard-workspace,
  .dashboard-canvas,
  form.board {
    display: flex;
    flex-direction: column;
  }
  .dashboard-workspace {
    height: 100%;
  }
  .dashboard-canvas {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  form.board {
    flex: 1 0 auto;
    width: 100%;
  }
  .dashboard-player .board {
    max-width: 76rem;
    margin-inline: auto;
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
    align-self: flex-start;
    flex: 0 0 auto;
    margin: 0 0.75rem 0.75rem;
    max-width: calc(100% - 1.5rem);
  }
  .dashboard-breadcrumbs button {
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
    background: var(--primary-color);
    border: 1px solid var(--border-color);
    border-radius: 0.3rem;
    padding: 0.35rem;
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
