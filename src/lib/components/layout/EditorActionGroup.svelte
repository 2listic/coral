<script lang="ts">
  import type { Snippet } from 'svelte'

  let { label, children }: { label?: string; children: Snippet } = $props()
</script>

<div class="action-group" role={label ? 'group' : undefined} aria-label={label}>
  {@render children()}
</div>

<style>
  .action-group {
    display: flex;
    flex: none;
    flex-direction: column;
    margin: 0.4rem calc(0.5rem - 1px);
    border: 1px solid grey;
    border-radius: 10px;
    background-color: var(--background-color-secondary);
  }
  /* Both direct buttons and popover anchors are one same-size section. */
  .action-group > :global(* + *) {
    border-block-start: 1px solid grey;
  }
  .action-group > :global(:first-child) {
    border-start-start-radius: inherit;
    border-start-end-radius: inherit;
  }
  .action-group > :global(:last-child) {
    border-end-start-radius: inherit;
    border-end-end-radius: inherit;
  }
</style>
