<script lang="ts">
  import type { Snippet } from 'svelte'

  let {
    title,
    icon,
    onclick,
    disabled = false,
    expanded,
  }: {
    title: string
    icon: Snippet
    onclick: () => void
    disabled?: boolean
    expanded?: boolean
  } = $props()
</script>

<div class="button-container">
  <button
    type="button"
    class="element-label"
    aria-label={title}
    aria-expanded={expanded}
    {onclick}
    {title}
    {disabled}
  >
    {@render icon()}
  </button>
</div>

<style>
  .button-container {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 0.3rem 0.3rem;
  }
  .element-label {
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--btn-size);
    height: var(--btn-size);
    background-color: var(--background-color-secondary);
    border: 1px solid grey;
    border-radius: 10px;
    cursor: pointer;
    margin: 0.5rem 0.2rem;
    color: inherit;
  }
  .element-label:hover:not(:disabled) {
    border-color: var(--border-color-hover);
  }
  .element-label:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
</style>
