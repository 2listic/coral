<script lang="ts">
  import type { Snippet } from 'svelte'

  import { fallbackColor } from '../colors'

  let {
    borderColor = fallbackColor,
    testid,
    label,
    nodeType,
    disabled = false,
    onclick,
    ondragstart,
    ondragend,
    children,
  }: {
    borderColor?: string
    testid?: string
    label?: string
    nodeType?: string
    disabled?: boolean
    onclick?: () => void
    ondragstart: (_event: DragEvent) => void
    ondragend?: () => void
    children?: Snippet
  } = $props()
</script>

{#if onclick}
  <button
    type="button"
    aria-label={label}
    class="tile"
    style:--tile-color={borderColor}
    {disabled}
    draggable={!disabled}
    {onclick}
    {ondragstart}
    {ondragend}
  >
    {@render children?.()}
  </button>
{:else}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="tile"
    style:--tile-color={borderColor}
    data-testid={testid}
    data-node-type={nodeType}
    draggable="true"
    {ondragstart}
    {ondragend}
  >
    {@render children?.()}
  </div>
{/if}

<style>
  .tile {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 1rem;
    margin: 0;
    border-radius: 5px;
    cursor: grab;
    border: 2px solid var(--tile-color);
    color: inherit;
    background: transparent;
    font: inherit;
  }

  .tile:hover:not(:disabled) {
    border-color: var(--border-color-hover);
  }

  .tile:disabled {
    opacity: 0.5;
    cursor: default;
  }
</style>
