<script lang="ts">
  import { onMount } from 'svelte'
  import coralLogo from '../electron/assets/coral-orange.png'
  import { SvelteFlowProvider } from '@xyflow/svelte'
  import FlowCanvas from './lib/components/FlowCanvas.svelte'
  import CanvasSearch from './lib/components/CanvasSearch.svelte'
  import Sidebar from './lib/components/layout/Sidebar.svelte'
  import SidebarButtons from './lib/components/layout/SidebarButtons.svelte'
  import JobsTable from './lib/components/layout/JobsTable.svelte'
  import ButtonToggleDarkMode from './lib/components/layout/ButtonToggleDarkMode.svelte'
  import { sideBarState } from './lib/stores/sidebar.svelte'
  import ButtonToggleMenu from './lib/components/layout/ButtonToggleMenu.svelte'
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
  import { workflowService } from './lib/stores/workflowService.svelte'

  const canvasSearchScope = $derived(
    JSON.stringify([
      graphStackState.generation,
      graphStackState.nodePath('', ''),
    ])
  )
  const runId = $derived(canvasRunState.runId(graphStackState.generation))
  const activity = $derived(
    canvasActivityState.label ??
      (runId && workflowService.isRunPending(runId)
        ? 'Running workflow'
        : undefined)
  )

  onMount(() => {
    let closed = false
    let unsubscribe: (() => void) | undefined
    void workflowService.initialize().then((dispose) => {
      if (closed) dispose()
      else unsubscribe = dispose
    })
    return () => {
      closed = true
      unsubscribe?.()
    }
  })

  // Undo: Ctrl/Cmd+Z — Redo: Ctrl/Cmd+Shift+Z or Ctrl+Y
  // Skip when focus is inside a text field so normal editing shortcuts are unaffected.
  const handleKeyDown = (e: KeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey
    // The node configuration modal covers the canvas; its history must not change underneath.
    if (!mod || parameterNodeEditorState.isOpen) return
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    )
      return
    const key = e.key.toLowerCase()
    if (key === 'z' && !e.shiftKey) {
      e.preventDefault()
      graphHistoryState.undo()
    } else if ((key === 'z' && e.shiftKey) || key === 'y') {
      e.preventDefault()
      graphHistoryState.redo()
    }
  }

  let isExpanded = $derived(sideBarState.isExpanded)
  let sidebarWrapperElem = $state<HTMLDivElement>()
  let sidebarPositionHolderElem = $state<HTMLDivElement>()
  var style = window.getComputedStyle(document.body)
  const sidebarWrapperWidth = style.getPropertyValue('--sidebar-wrapper-width')
  $effect(() => {
    if (!sidebarWrapperElem || !sidebarPositionHolderElem) return

    if (isExpanded) {
      sidebarWrapperElem.style.position = 'static'
      sidebarWrapperElem.style.width = '25vw'
      sidebarPositionHolderElem.style.display = 'none'
    } else {
      sidebarWrapperElem.style.position = 'absolute'
      sidebarWrapperElem.style.width = sidebarWrapperWidth
      sidebarPositionHolderElem.style.display = 'block'
    }
  })
</script>

<svelte:window onkeydown={handleKeyDown} />

<main>
  <ToastsWrapper></ToastsWrapper>
  <SvelteFlowProvider>
    <div id="app-container">
      <ButtonToggleMenu />
      <div id="sidebar-wrapper" bind:this={sidebarWrapperElem}>
        <Sidebar />
      </div>
      <div
        id="sidebar-position-holder"
        bind:this={sidebarPositionHolderElem}
      ></div>
      <div id="sidebar-buttons-wrapper">
        <SidebarButtons />
      </div>
      <div class="main-content">
        <JobsTable>
          {#snippet belowTable()}
            {#if !parameterNodeEditorState.isOpen}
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
    </div>
  </SvelteFlowProvider>
  <NodeParametersView />
  <!-- Last, so the dialog stacks above any modal that asks for confirmation -->
  <ConfirmationModal />
</main>

<style>
  :root {
    --sidebar-wrapper-min-width: 50px;
    --sidebar-wrapper-width: 3vw;
  }

  #app-container {
    height: 100vh;
    width: 100vw;
    display: flex;
    flex-direction: row;
  }

  #sidebar-wrapper {
    position: absolute;
    left: 0;
    top: 0;
    z-index: 100;
    cursor: pointer;
    min-width: var(--sidebar-wrapper-min-width);
    transition: width 0.5s 0.1s ease-in-out;
  }

  #sidebar-position-holder {
    min-width: var(--sidebar-wrapper-min-width);
    width: var(--sidebar-wrapper-width);
  }

  #sidebar-wrapper:hover {
    width: 25vw !important; /* Set important to override the inline style */
  }

  #sidebar-buttons-wrapper {
    flex: 0 0 auto; /* Don't grow, don't shrink, use element's intrinsic width (fit-content) as starting size */
    width: fit-content;
  }

  .main-content {
    /* flex:1 — sole growing child in the flex row, it takes all remaining horizontal space after the sidebar. */
    flex: 1;
    height: 100vh;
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
