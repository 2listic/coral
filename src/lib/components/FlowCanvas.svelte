<script module>
  import EditorNavigation from './layout/EditorNavigation.svelte'
  import UnifiedNode from './nodes/UnifiedNode.svelte'
</script>

<script lang="ts">
  import { widgetHandle, canvasHandle, mapHandles } from '../graph/handleIds'
  import { untrack } from 'svelte'
  import {
    SvelteFlow,
    Background,
    MiniMap,
    type NodeTypes,
    type Edge,
    Panel,
    useSvelteFlow,
    useStore,
    type OnConnectEnd,
  } from '@xyflow/svelte'

  import '@xyflow/svelte/dist/base.css'
  import {
    getEdgesSnapshot,
    getNextNodeId,
    getNodes,
    getEdges,
    setNodes,
    setEdges,
    addEdge,
    addNode,
    removeNodes,
  } from '../stores/nodes.svelte'
  import {
    getAvailableNodes,
    getStoredNetworkNodes,
  } from '../stores/registryStore.svelte'
  import { modifierKey } from '../shortcuts'
  import { frontendSettingsState } from '../stores/frontendSettings.svelte'
  import { parameterNodeEditorState } from '../stores/parameterNodeEditor.svelte'
  import { colorModeState } from '../stores/colorModeStore.svelte'
  import {
    clearConnectedExposures,
    groupPortLock,
    groupPortUses,
  } from '../graph/groupExposure'
  import {
    createNetworkNodeDefinition,
    isShareableGroupOutput,
  } from '../graph/networkNode'
  import { dndNodeDataState } from '../stores/dndStore.svelte'
  import {
    graphStackState,
    graphHistoryState,
  } from '../stores/graphStack.svelte'
  import {
    loadParentGraph,
    renameCurrentSubnetwork,
  } from '../stores/graphNavigation.svelte'
  import {
    clearConnectionCache,
    isValidConnection,
    isTargetHandleConnected,
  } from '../graph/connectionsValidation'
  import { onDragOver, onDrop } from '../graph/dragAndDrop'
  import { NodeType, type NodeDefinitions } from '../types/nodeTypes'
  import { returnNodeName } from '../graph/canvasNodeUtils'
  import EditIcon from './icons/EditIcon.svelte'
  import Button from './layout/Button.svelte'
  import CreateNetworkNodeModal from './nodes/CreateNetworkNodeModal.svelte'
  import { toastState } from '../stores/toastsStore.svelte'
  import { getModal } from './layout/Modal.svelte'
  import { collapseSelectionToSubnetwork } from '../graph/networkNodeCanvas'
  import {
    createCanvasNode,
    buildEdgeForNewNode,
    resolveConnectionAndCompatibleNodes,
    type CompatibleNodeOption,
    type ConnectedNodeDraft,
    type ConnectStartParams,
  } from '../graph/canvasNodeUtils'
  import { formatSuggestedNodeName } from '../registry/nodePalette'
  import { createOverloadFamilies } from '../registry/overloadResolution'
  import CreateConnectedNodeModal from './nodes/CreateConnectedNodeModal.svelte'
  import { graphViewportState } from '../stores/graphViewport'

  const {
    fitView,
    screenToFlowPosition,
    getNode,
    getIntersectingNodes,
    getViewport,
    setViewport,
  } = useSvelteFlow()
  const flow = $derived(useStore())
  const viewportScope = $derived(JSON.stringify(graphStackState.path))
  let activeScope = untrack(() => viewportScope)
  let activeGeneration = untrack(() => graphStackState.generation)
  const initialViewport = graphViewportState.get(activeScope)

  const saveViewport = () => {
    if (activeGeneration !== graphStackState.generation) return
    graphViewportState.save(activeScope, getViewport())
  }

  const fitFromMinimap = (event: MouseEvent | KeyboardEvent) => {
    event.preventDefault()
    event.stopPropagation()
    void fitView({ maxZoom: 1 })
  }

  $effect.pre(() => {
    const scope = viewportScope
    const generation = graphStackState.generation
    if (scope === activeScope && generation === activeGeneration) return
    activeScope = scope
    activeGeneration = generation
    const saved = graphViewportState.get(scope)
    untrack(() => {
      if (saved) void setViewport(saved)
      else saveViewport()
    })
  })

  let isEditingBreadcrumb = $state(false)
  let breadcrumbNameDraft = $state('')
  let canvasElement = $state<HTMLDivElement>()
  let connectStartParams: ConnectStartParams | null = null
  let connectedNodeDraft = $state<ConnectedNodeDraft | null>(null)
  type SelectionSubgraphMode = 'empty' | 'create' | 'merge'
  let selectionSubgraphMode = $state<SelectionSubgraphMode>('create')

  const createNetworkNodeModalId = 'create-network-node'
  const createConnectedNodeModalId = 'create-connected-node'

  const nodeTypes: NodeTypes = {
    [NodeType.ELEMENTARY_CONSTRUCTOR]: UnifiedNode,
    [NodeType.EMPTY_CONSTRUCTOR]: UnifiedNode,
    [NodeType.CONSTRUCTOR]: UnifiedNode,
    [NodeType.ABSTRACT]: UnifiedNode,
    [NodeType.VOID_METHOD]: UnifiedNode,
    [NodeType.VOID_CONST_METHOD]: UnifiedNode,
    [NodeType.METHOD]: UnifiedNode,
    [NodeType.CONST_METHOD]: UnifiedNode,
    [NodeType.VOID_FUNCTION]: UnifiedNode,
    [NodeType.FUNCTION]: UnifiedNode,
    [NodeType.NETWORK]: UnifiedNode,
    [NodeType.PRIMITIVE]: UnifiedNode,
    [NodeType.OVERLOAD]: UnifiedNode,
  }

  let selectedNodes = $derived(getNodes().filter((node) => node.selected))
  let hasMultiSelection = $derived(selectedNodes.length > 1)
  let canMergeSubgraphsFromSelection = $derived(
    selectedNodes.some((node) => node.data.node_type === NodeType.NETWORK)
  )

  /**
   * Handles node/edge deletion events from @xyflow/svelte.
   * Clears the connection validation cache for any deleted edges so that
   * subsequent connection attempts don't get blocked by stale type-check
   * results referencing handles that no longer exist.
   * @param deletedEdges - The edges that were removed from the canvas.
   */
  const ondelete = ({ edges: deletedEdges }: { edges: Edge[] }) => {
    if (deletedEdges && deletedEdges.length > 0) {
      clearConnectionCache()
    }
  }

  // At every node drag/move, snapshot to history.
  const onnodedragstart = () => graphHistoryState.begin()
  const onnodedragstop = () => graphHistoryState.commit()

  // Intercept @xyflow's native keyboard delete completes, snapshot to history.
  const onbeforedelete = async () => {
    if (
      parameterNodeEditorState.isOpen ||
      // A closing modal is inert during its exit transition and no longer blocks deletion.
      document.querySelector(
        'dialog[open], .modal-backdrop.visible:not([inert])'
      )
    )
      return false
    graphHistoryState.checkpoint()
    return true
  }

  $effect(() => {
    if (!graphStackState.canGoBack) {
      isEditingBreadcrumb = false
      breadcrumbNameDraft = ''
    }
  })

  const startEditingBreadcrumb = () => {
    breadcrumbNameDraft = graphStackState.currentLabel
    isEditingBreadcrumb = true
  }

  const cancelEditingBreadcrumb = () => {
    isEditingBreadcrumb = false
    breadcrumbNameDraft = graphStackState.currentLabel
  }

  const submitBreadcrumbRename = async () => {
    try {
      await renameCurrentSubnetwork(breadcrumbNameDraft)
      isEditingBreadcrumb = false
      toastState.add({
        message: `Renamed subnetwork to "${graphStackState.currentLabel}"`,
        timeout: 2000,
      })
    } catch (error) {
      toastState.add({
        message:
          error instanceof Error
            ? error.message
            : 'Failed to rename subnetwork',
        type: 'error',
      })
    }
  }

  const deleteSelectedNodes = () => {
    graphHistoryState.checkpoint()
    removeNodes(selectedNodes.map((n) => n.id))
    clearConnectionCache()
  }

  const openCreateSelectionNetworkModal = (
    mode: SelectionSubgraphMode = 'create'
  ) => {
    selectionSubgraphMode = mode
    getModal(createNetworkNodeModalId)?.open()
  }

  const createSubnetwork = async (
    name: string,
    mode: SelectionSubgraphMode = 'create'
  ) => {
    if (mode === 'empty') {
      const bounds = canvasElement!.getBoundingClientRect()
      const position = screenToFlowPosition({
        x: bounds.left + bounds.width / 2,
        y: bounds.top + bounds.height / 2,
      })
      const data = createNetworkNodeDefinition(name, [], [], new Map())
      graphHistoryState.checkpoint()
      addNode({
        id: String(getNextNodeId()),
        type: NodeType.NETWORK,
        position,
        data,
      })
      return
    }
    const result = await collapseSelectionToSubnetwork(name, mode)
    if (!result) return
    graphHistoryState.checkpoint()
    // The marquee belongs to the old selection. Leaving it in nodes mode
    // intercepts clicks on the replacement node even after the dialog closes.
    flow.selectionRect = null
    flow.selectionRectMode = null
    setNodes(result.newNodes)
    setEdges(result.newEdges)
    graphStackState.remapGroupLocks(result.movedGroupPorts)
    clearConnectionCache()
  }

  const widgetEdges = $derived(
    getEdges().map((edge) => mapHandles(edge, widgetHandle))
  )
  const setWidgetEdges = (edges: Edge[]) =>
    setEdges(edges.map((edge) => mapHandles(edge, canvasHandle)))

  // Records which handle the user started dragging from so it is available
  // when the drag ends on empty canvas space.
  const handleConnectStart = (
    _: MouseEvent | TouchEvent,
    params: {
      nodeId: string | null
      handleId: string | null
      handleType: string | null
    }
  ) => {
    if (
      (params.handleType !== 'source' && params.handleType !== 'target') ||
      !params.nodeId ||
      !params.handleId
    ) {
      connectStartParams = null
      return
    }
    connectStartParams = {
      nodeId: params.nodeId,
      handleId: canvasHandle(params.handleId),
      handleType: params.handleType,
    }
  }

  /**
   * Handles a connection drag release on empty canvas space.
   * Uses `event` for drop coordinates and module-level `connectStartParams` for the
   * originating handle. Resolves compatible node options, then either auto-creates a node
   * (single match) or opens the selection modal (multiple matches).
   * @see https://svelteflow.dev/api-reference/types/on-connect-end
   * @param event - The `MouseEvent | TouchEvent` that ended the connection drag.
   */
  const handleConnectEnd: OnConnectEnd = (event) => {
    if (!connectStartParams) return

    const clientPosition = getClientPosition(event)
    if (!clientPosition || !canvasElement) return

    // Guard: drop must land inside the canvas element (not on a UI panel).
    if (!isClientPositionInsideElement(clientPosition, canvasElement)) {
      connectStartParams = null
      return
    }

    const position = screenToFlowPosition(clientPosition)
    // Guard: drop must land on empty space, not on an existing node.
    const overlappingNodes = getIntersectingNodes(
      { x: position.x - 1, y: position.y - 1, width: 2, height: 2 },
      true
    )
    if (overlappingNodes.length > 0) {
      connectStartParams = null
      return
    }

    const node = getNode(connectStartParams.nodeId)
    if (!node) {
      console.warn('onconnectend: could not find node', connectStartParams)
      connectStartParams = null
      return
    }
    const handle = connectStartParams.handleId
    if (handle) {
      const direction =
        connectStartParams.handleType === 'source' ? 'outputs' : 'inputs'
      const locked = groupPortLock(
        graphStackState.getTopContext()?.lockedGroupPorts,
        node,
        handle,
        direction
      )
      const used =
        groupPortUses(getEdgesSnapshot(), node.id, handle, direction) +
        (locked?.reserved ?? 0)
      if (
        direction === 'inputs'
          ? Boolean(locked)
          : !isShareableGroupOutput(node.data as NodeDefinitions, handle, used)
      ) {
        connectStartParams = null
        return
      }
    }

    // Guard: target handles only accept one incoming edge.
    if (
      connectStartParams.handleType === 'target' &&
      isTargetHandleConnected(
        getEdgesSnapshot(),
        node.id,
        connectStartParams.handleId as string
      )
    ) {
      console.warn(
        `Handle ${connectStartParams.handleId} on node ${node.id} already connected`
      )
      connectStartParams = null
      return
    }

    // Resolve connection type and name plus compatible nodes for the originating handle.
    const availableNodes = [
      ...getStoredNetworkNodes(),
      ...createOverloadFamilies(getAvailableNodes()),
    ]
    const resolved = resolveConnectionAndCompatibleNodes(
      connectStartParams,
      node,
      availableNodes
    )
    if (!resolved) {
      console.warn(
        'handleConnectEnd: could not resolve handle metadata',
        connectStartParams
      )
      connectStartParams = null
      return
    }
    const { connectionType, connectionName, compatibleOptions, suggestedName } =
      resolved

    if (compatibleOptions.length === 0) {
      connectStartParams = null
      toastState.add({
        message: `No compatible nodes found for type "${connectionType}"`,
        type: 'error',
      })
      return
    }

    connectedNodeDraft = {
      options: compatibleOptions,
      sourceType: connectionType,
      suggestedName,
      position,
      connectStartParams,
    }
    connectStartParams = null

    if (compatibleOptions.length === 1) {
      // For ELEMENTARY_CONSTRUCTOR source handles use the node definition's default name
      // instead of the connection/argument name (which would be confusing).
      const autoCreateName =
        connectedNodeDraft.connectStartParams.handleType === 'source' &&
        node.data.node_type === NodeType.ELEMENTARY_CONSTRUCTOR
          ? returnNodeName(compatibleOptions[0].nodeDefinition)
          : (suggestedName ?? formatSuggestedNodeName(connectionName))
      createConnectedNode(compatibleOptions[0], autoCreateName)
      return
    }

    getModal(createConnectedNodeModalId)?.open()
  }

  /**
   * Creates a new canvas node and wires it to the originating handle.
   * Called either automatically (single compatible option) or from the modal.
   * @param option - The chosen compatible node option.
   * @param name - Display name for the new node.
   */
  const createConnectedNode = (option: CompatibleNodeOption, name: string) => {
    if (!connectedNodeDraft) {
      return
    }

    try {
      graphHistoryState.checkpoint()
      const newNode = createCanvasNode(
        option.nodeDefinition,
        connectedNodeDraft.position,
        { name }
      )

      addNode(newNode)
      const edge = buildEdgeForNewNode(
        connectedNodeDraft.connectStartParams,
        newNode.id,
        option.handleId
      )
      addEdge(edge)
      if (marksBoundaryPorts())
        setNodes(clearConnectedExposures(getNodes(), edge, getEdges()))
      clearConnectionCache()

      connectedNodeDraft = null
      getModal(createConnectedNodeModalId)?.close()
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'unknown create-node error'
      console.error('Create connected node failed:', error)
      toastState.add({
        message: `Create connected node failed: ${message}`,
        type: 'error',
      })
    }
  }

  // Explicit groups and CORAL stages mark ports exposed to the parent; a connection inside clears the mark.
  const marksBoundaryPorts = () => {
    const context = graphStackState.getTopContext()
    return Boolean(
      context?.explicitGroup || context?.forwardsConfigurationInputs
    )
  }

  const getClientPosition = (event: MouseEvent | TouchEvent) => {
    if ('changedTouches' in event && event.changedTouches.length > 0) {
      const touch = event.changedTouches[0]
      return { x: touch.clientX, y: touch.clientY }
    }

    if ('clientX' in event) {
      return { x: event.clientX, y: event.clientY }
    }

    return null
  }

  const isClientPositionInsideElement = (
    clientPos: { x: number; y: number },
    element: HTMLElement
  ): boolean => {
    const bounds = element.getBoundingClientRect()
    return (
      clientPos.x >= bounds.left &&
      clientPos.x <= bounds.right &&
      clientPos.y >= bounds.top &&
      clientPos.y <= bounds.bottom
    )
  }
</script>

<div class="flow-canvas" data-testid="flow-canvas" bind:this={canvasElement}>
  <SvelteFlow
    deleteKey={frontendSettingsState.shortcuts.Delete}
    multiSelectionKey={modifierKey(
      frontendSettingsState.shortcuts['Multi-select']
    )}
    selectionKey={modifierKey(frontendSettingsState.shortcuts['Selection box'])}
    bind:nodes={getNodes, setNodes}
    bind:edges={() => widgetEdges, setWidgetEdges}
    {nodeTypes}
    minZoom={0.05}
    fitView={!initialViewport}
    fitViewOptions={{ maxZoom: 1 }}
    initialViewport={initialViewport ?? undefined}
    isValidConnection={(connection) =>
      isValidConnection(mapHandles(connection, canvasHandle))}
    oninit={saveViewport}
    onmove={saveViewport}
    onconnectstart={handleConnectStart}
    onbeforeconnect={(connection) => {
      graphHistoryState.checkpoint()
      return connection
    }}
    onconnect={(connection) => {
      if (marksBoundaryPorts())
        setNodes(
          clearConnectedExposures(
            getNodes(),
            mapHandles(connection, canvasHandle),
            getEdges()
          )
        )
      clearConnectionCache()
      connectStartParams = null
    }}
    onconnectend={handleConnectEnd}
    ondragover={onDragOver}
    ondrop={(event) =>
      onDrop(
        event,
        screenToFlowPosition,
        $state.snapshot(dndNodeDataState.current)
      )}
    colorMode={colorModeState.value}
    {ondelete}
    {onnodedragstart}
    {onnodedragstop}
    {onbeforedelete}
  >
    <Panel position="bottom-left" class="graph-navigation-panel">
      <EditorNavigation label="Workflow path">
        <div class="graph-breadcrumbs">
          {#if graphStackState.canGoBack}
            <span>{graphStackState.breadcrumbs.slice(0, -1).join(' › ')}</span>
            <span aria-hidden="true">›</span>
          {/if}
          {#if isEditingBreadcrumb}
            <input
              class="breadcrumb-input"
              bind:value={breadcrumbNameDraft}
              onkeydown={(event) => {
                if (event.key === 'Enter') {
                  submitBreadcrumbRename()
                } else if (event.key === 'Escape') {
                  cancelEditingBreadcrumb()
                }
              }}
            />
            <button class="breadcrumb-action" onclick={submitBreadcrumbRename}>
              Save
            </button>
            <button class="breadcrumb-action" onclick={cancelEditingBreadcrumb}>
              Cancel
            </button>
          {:else}
            <span class="current-crumb">{graphStackState.currentLabel}</span>
            {#if graphStackState.canGoBack}
              <button
                class="breadcrumb-icon-button"
                title="Rename subnetwork"
                onclick={startEditingBreadcrumb}
              >
                <EditIcon width="14px" height="14px" />
              </button>
            {/if}
          {/if}
        </div>
        <button
          class="editor-navigation-button"
          onclick={() => openCreateSelectionNetworkModal('empty')}
          >Add empty group</button
        >
        {#if graphStackState.canGoBack}
          <button
            class="editor-navigation-button"
            onclick={() => loadParentGraph()}
          >
            Back
          </button>
        {/if}
      </EditorNavigation>
    </Panel>
    {#if hasMultiSelection}
      <Panel position="bottom-center">
        <div class="selection-actions">
          <Button
            variant="action"
            size="small"
            onclick={() => openCreateSelectionNetworkModal('create')}
          >
            Create Subnetwork
          </Button>
          {#if canMergeSubgraphsFromSelection}
            <Button
              variant="default"
              size="small"
              onclick={() => openCreateSelectionNetworkModal('merge')}
            >
              Merge Subgraphs
            </Button>
          {/if}
          <Button variant="delete" size="small" onclick={deleteSelectedNodes}>
            Delete Selected
          </Button>
        </div>
      </Panel>
    {/if}
    <MiniMap
      role="button"
      tabindex={0}
      aria-label="Mini Map · Fit workflow to canvas"
      title="Double-click to fit the workflow to the canvas"
      ondblclickcapture={fitFromMinimap}
      onkeydown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') fitFromMinimap(event)
      }}
    />
    <Background />
  </SvelteFlow>
</div>

<CreateConnectedNodeModal
  modalId={createConnectedNodeModalId}
  options={connectedNodeDraft?.options ?? []}
  sourceType={connectedNodeDraft?.sourceType ?? ''}
  suggestedName={connectedNodeDraft?.suggestedName}
  onCreate={createConnectedNode}
  onCancel={() => {
    connectedNodeDraft = null
  }}
/>

<CreateNetworkNodeModal
  modalId={createNetworkNodeModalId}
  title={selectionSubgraphMode === 'merge'
    ? 'Merge Subgraphs'
    : selectionSubgraphMode === 'empty'
      ? 'Add empty group'
      : 'Create Subgraph'}
  registerName={selectionSubgraphMode !== 'empty'}
  submitText={selectionSubgraphMode === 'merge' ? 'Merge' : 'Create'}
  onCreate={(name) => createSubnetwork(name, selectionSubgraphMode)}
/>

<style>
  .flow-canvas {
    position: relative;
    width: 100%;
    height: 100%;
    container: graph-canvas / inline-size;
  }

  .flow-canvas :global(.graph-navigation-panel) {
    /* The 200px minimap and both panel margins occupy the right-hand 230px. */
    max-width: calc(100% - 230px);
  }

  @container graph-canvas (max-width: 480px) {
    .flow-canvas :global(.svelte-flow__minimap) {
      display: none;
    }

    .flow-canvas :global(.graph-navigation-panel) {
      max-width: calc(100% - 30px);
    }
  }

  .graph-breadcrumbs {
    display: flex;
    flex-wrap: wrap;
    min-width: 0;
    align-items: center;
    gap: 0.4rem;
    overflow-wrap: anywhere;
  }

  .current-crumb {
    font-weight: 600;
  }

  .breadcrumb-input {
    min-width: 14rem;
    padding: 0.2rem 0.5rem;
    border: 1px solid var(--ternary-color);
    border-radius: 62rem;
    background: var(--secondary-color);
  }

  .breadcrumb-action,
  .breadcrumb-icon-button {
    border: 1px solid var(--ternary-color);
    border-radius: 62rem;
    padding: 0.15rem 0.5rem;
    background: var(--secondary-color);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .selection-actions {
    padding: 0.5rem 0.75rem;
    background: var(--surface-color);
    border-radius: 62rem;
    box-shadow: 0 0.2rem 0.8rem
      color-mix(in srgb, var(--ternary-color) 8%, transparent);
    /* Lift visually above the Controls bar (26px tall + 15px margin = ~43px from bottom).
       transform does not affect layout so the panel's empty area below stays transparent
       and pointer events on the Controls pass through unobstructed. */
    transform: translateY(-44px);
  }
</style>
