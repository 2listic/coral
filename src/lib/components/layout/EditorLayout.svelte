<script lang="ts">
  import type { Snippet } from 'svelte'
  import { sideBarState } from '../../stores/sidebar.svelte'
  import ButtonToggleMenu from './ButtonToggleMenu.svelte'

  let {
    palette,
    actions,
    children,
  }: {
    palette: Snippet<[boolean]>
    actions: Snippet
    children: Snippet
  } = $props()

  let pointerInside = $state(false)
  let focusInside = $state(false)
  const pinned = $derived(sideBarState.isExpanded)
  const expanded = $derived(pinned || pointerInside || focusInside)
</script>

<div class="editor-layout">
  <div
    class="palette"
    class:pinned
    class:expanded
    role="group"
    onmouseleave={() => (pointerInside = false)}
    onfocusin={() => (focusInside = true)}
    onfocusout={(event) => {
      if (
        !(event.relatedTarget instanceof Node) ||
        !event.currentTarget.contains(event.relatedTarget)
      )
        focusInside = false
    }}
  >
    <ButtonToggleMenu
      onclick={() => {
        // Unpin immediately so the floating palette cannot cover the view controls.
        if (pinned) pointerInside = false
        focusInside = false
        sideBarState.toggle()
      }}
    />
    <div
      class="palette-body"
      role="group"
      onmouseenter={() => (pointerInside = true)}
    >
      {@render palette(expanded)}
    </div>
  </div>
  {#if !pinned}<div class="palette-gutter"></div>{/if}
  {@render actions()}
  <div class="editor-canvas">
    {@render children()}
  </div>
</div>

<style>
  .editor-layout {
    --sidebar-wrapper-min-width: 50px;
    --sidebar-wrapper-width: 3vw;
    --sidebar-expanded-width: 25vw;
    position: relative;
    display: flex;
    width: 100%;
    height: 100%;
    min-height: 0;
  }
  .palette-body {
    flex: 1;
    min-height: 0;
  }
  .palette {
    display: flex;
    flex-direction: column;
    background: var(--background-color-secondary);
    position: absolute;
    top: 0;
    left: 0;
    z-index: 100;
    width: var(--sidebar-wrapper-width);
    min-width: var(--sidebar-wrapper-min-width);
    height: 100%;
    transition: width 0.5s 0.1s ease-in-out;
  }
  .palette.expanded {
    width: var(--sidebar-expanded-width);
  }
  .palette.pinned {
    position: static;
    flex: none;
  }
  .palette-gutter {
    width: var(--sidebar-wrapper-width);
    min-width: var(--sidebar-wrapper-min-width);
    flex: none;
  }
  .editor-canvas {
    position: relative;
    flex: 1;
    min-width: 0;
    overflow: hidden;
  }
</style>
