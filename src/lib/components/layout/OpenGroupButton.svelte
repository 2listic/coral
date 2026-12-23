<script lang="ts">
  import type { Snippet } from 'svelte'
  import OpenIcon from '../icons/OpenIcon.svelte'
  import { nodeColors } from '../colors'
  import { NodeType } from '../../types/nodeTypes'
  import './editor-node-card.css'

  let {
    label,
    title,
    disabled = false,
    fullWidth = false,
    onclick,
    actions,
  }: {
    label?: string
    title: string
    disabled?: boolean
    fullWidth?: boolean
    onclick: () => void
    actions?: Snippet
  } = $props()
</script>

{#if actions && label}
  <div
    class="editor-node-card group-card"
    style:--border-color={nodeColors[NodeType.NETWORK]}
  >
    <span>{label}</span>
    <div class="group-actions">
      <button
        type="button"
        class="open-control nodrag"
        {title}
        aria-label={label}
        {disabled}
        {onclick}
      >
        <OpenIcon width="20px" height="20px" />
      </button>
      {@render actions()}
    </div>
  </div>
{:else}
  <button
    type="button"
    {title}
    {disabled}
    {onclick}
    class="nodrag"
    class:editor-node-card={label}
    class:group-card={label}
    class:full-width={fullWidth && label}
    class:open-control={!label}
    style:--border-color={label ? nodeColors[NodeType.NETWORK] : undefined}
  >
    {#if label}
      <span>{label}</span>
      <span class="open-control" aria-hidden="true"
        ><OpenIcon width="20px" height="20px" /></span
      >
    {:else}
      <OpenIcon width="20px" height="20px" />
    {/if}
  </button>
{/if}

<style>
  button {
    color: inherit;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .group-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    min-width: min(200px, 100%);
    max-width: 100%;
    font: inherit;
    font-weight: bold;
    text-align: left;
  }
  .group-card.full-width {
    box-sizing: border-box;
    display: grid;
    grid-template-columns: 1.5rem minmax(0, 1fr) 1.5rem;
    gap: 0.5rem;
    width: 100%;
    text-align: center;
  }
  .full-width > span:first-child {
    grid-column: 2;
  }
  .full-width > .open-control {
    justify-self: end;
  }
  div.group-card {
    align-items: flex-start;
  }
  .group-actions {
    display: flex;
    gap: 0.4vw;
  }
  .group-card span:first-child {
    overflow-wrap: anywhere;
  }
  .open-control {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    border: 1px solid var(--border-color);
    border-radius: 3px;
    padding: 1px;
    background: var(--secondary-color);
  }
  button:hover:not(:disabled) {
    border-color: var(--border-color-hover);
  }
</style>
