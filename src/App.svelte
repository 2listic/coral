<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import coralLogo from '../electron/assets/coral-orange.png'
  import { SvelteFlowProvider } from '@xyflow/svelte'
  import FlowCanvas from './lib/components/FlowCanvas.svelte'
  import { historyShortcut } from './lib/shortcuts'
  import { frontendSettingsState } from './lib/stores/frontendSettings.svelte'
  import CanvasSearch from './lib/components/CanvasSearch.svelte'
  import EditorLayout from './lib/components/layout/EditorLayout.svelte'
  import Sidebar from './lib/components/layout/Sidebar.svelte'
  import SidebarButtons from './lib/components/layout/SidebarButtons.svelte'
  import JobsTable from './lib/components/layout/JobsTable.svelte'
  import ButtonToggleDarkMode from './lib/components/layout/ButtonToggleDarkMode.svelte'
  import ToastsWrapper from './lib/components/ToastsWrapper.svelte'
  import ConfirmationModal from './lib/components/layout/ConfirmationModal.svelte'
  import {
    graphHistoryState,
    graphStackState,
  } from './lib/stores/graphStack.svelte'
  import { canvasActivityState } from './lib/stores/canvasActivity.svelte'
  import { canvasRunState } from './lib/stores/canvasRun.svelte'
  import NodeParametersView from './lib/components/NodeParametersView.svelte'
  import { parameterNodeEditorState } from './lib/stores/parameterNodeEditor.svelte'
  import { serveDesktopSession } from './lib/stores/workflowDesktopSession'
  import { workflowService } from './lib/stores/workflowService.svelte'
  import { workflowAssistant } from './lib/stores/workflowAssistant.svelte'
  import NativePiPanel from './lib/components/NativePiPanel.svelte'
  import { sideBarState } from './lib/stores/sidebar.svelte'

  // Reserve the palette width before the demo fits the graph to the canvas.
  if (!window.electron && window.matchMedia('(min-width: 900px)').matches)
    sideBarState.expand()

  const canvasSearchScope = $derived(
    JSON.stringify([graphStackState.generation, graphStackState.path])
  )
  let dashboardOpen = $state(false)
  const runId = $derived(canvasRunState.runId(graphStackState.generation))
  const activity = $derived(
    canvasActivityState.label ??
      (runId && workflowService.isRunPending(runId)
        ? 'Running workflow'
        : undefined)
  )

  onMount(() => {
    const stopAssistant = workflowAssistant.initialize()
    const stopDesktop =
      window.electron?.workflow?.serveDesktopSession?.(serveDesktopSession)
    let closed = false
    let unsubscribe: (() => void) | undefined
    void workflowService.initialize().then((dispose) => {
      if (closed) dispose()
      else unsubscribe = dispose
    })
    return () => {
      closed = true
      unsubscribe?.()
      stopDesktop?.()
      stopAssistant?.()
    }
  })

  $effect(() => {
    if (graphStackState.generation) untrack(() => workflowAssistant.reset())
  })

  const handleKeyDown = (event: KeyboardEvent) => {
    const action = historyShortcut(event, frontendSettingsState.shortcuts)
    if (
      !action ||
      parameterNodeEditorState.isOpen ||
      // A closing modal is inert during its exit transition and no longer blocks shortcuts.
      document.querySelector(
        'dialog[open], .modal-backdrop.visible:not([inert])'
      )
    )
      return
    event.preventDefault()
    graphHistoryState[action]()
  }
</script>

<svelte:window onkeydown={handleKeyDown} />

<main>
  <ToastsWrapper></ToastsWrapper>
  <SvelteFlowProvider>
    <EditorLayout>
      {#snippet palette(expanded)}
        <Sidebar showNodeNames={expanded} showAssistant={!dashboardOpen} />
      {/snippet}
      {#snippet actions()}
        <SidebarButtons bind:dashboardOpen />
      {/snippet}
      <div class="main-content">
        <JobsTable>
          {#snippet belowTable()}
            {#if !dashboardOpen && !parameterNodeEditorState.isOpen}
              {#key canvasSearchScope}
                <CanvasSearch />
              {/key}
            {/if}
          {/snippet}
        </JobsTable>
        <div class="top-right-overlay">
          <ButtonToggleDarkMode />
        </div>
        <div class="flow-wrapper">
          <FlowCanvas />
          {#if activity}
            <div class="canvas-activity" role="status" aria-label={activity}>
              <img src={coralLogo} alt="" />
            </div>
          {/if}
        </div>
      </div>
    </EditorLayout>
  </SvelteFlowProvider>
  <NodeParametersView />
  <NativePiPanel />
  {#if !dashboardOpen}
    <ConfirmationModal />
  {/if}
</main>

<style>
  main {
    height: 100vh;
  }

  .main-content {
    height: 100%;
    /* position: relative - makes it the anchor for the absolutely-positioned overlays. */
    position: relative;
    overflow: hidden;
  }

  .top-right-overlay {
    position: absolute;
    top: 1rem;
    right: 1rem;
    z-index: 10;
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 1rem;
  }

  .flow-wrapper {
    width: 100%;
    height: 100%;
    position: relative;
  }

  .canvas-activity {
    position: absolute;
    inset: 0;
    z-index: 9999;
    display: grid;
    place-items: center;
    pointer-events: none;
  }

  .canvas-activity img {
    width: clamp(4rem, 10%, 7rem);
    animation: coral-pulse 1.4s ease-in-out infinite;
  }

  @keyframes coral-pulse {
    50% {
      transform: scale(0.78);
      opacity: 0.55;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .canvas-activity img {
      animation: none;
    }
  }
</style>
