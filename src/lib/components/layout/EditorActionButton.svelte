<script lang="ts">
  import type { Snippet } from 'svelte'

  let {
    title,
    icon,
    onclick,
    onkeydown,
    disabled = false,
    expanded,
  }: {
    title: string
    icon: Snippet
    onclick: () => void
    onkeydown?: (_event: KeyboardEvent) => void
    disabled?: boolean
    expanded?: boolean
  } = $props()
</script>

<button
  type="button"
  class="element-label"
  aria-label={title}
  aria-expanded={expanded}
  aria-haspopup={expanded === undefined ? undefined : 'menu'}
  {onclick}
  {onkeydown}
  {title}
  {disabled}
>
  {@render icon()}
  {#if expanded !== undefined}
    <span class="menu-marker" aria-hidden="true">▸</span>
  {/if}
</button>

<style>
  .element-label {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: var(--btn-size);
    height: var(--btn-size);
    background-color: transparent;
    border: 0;
    border-radius: inherit;
    cursor: pointer;
    margin: 0;
    padding: 0;
    color: var(--ternary-color);
  }
  .element-label:hover:not(:disabled) {
    color: var(--border-color-hover);
  }
  .element-label:focus-visible {
    outline: 2px solid var(--border-color-hover);
    outline-offset: -3px;
  }
  .element-label:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .menu-marker {
    position: absolute;
    inset-inline-end: 0.2rem;
    inset-block-end: 0.08rem;
    font-size: 0.7rem;
    line-height: 1;
  }
</style>
