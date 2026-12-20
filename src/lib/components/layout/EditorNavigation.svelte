<script lang="ts">
  import type { Snippet } from 'svelte'

  let { label, children }: { label: string; children: Snippet } = $props()
</script>

<nav aria-label={label}>
  {@render children()}
</nav>

<style>
  nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 1rem;
    border-radius: 5px;
    background-color: var(--surface-color);
  }

  nav :global([aria-current='location']) {
    font-weight: 600;
  }

  nav :global(.editor-navigation-button) {
    border: 1px solid var(--ternary-color);
    border-radius: 62rem;
    padding: 0.2rem 0.75rem;
    background: var(--secondary-color);
    cursor: pointer;
  }

  nav :global(.editor-navigation-button:disabled) {
    opacity: 0.45;
    cursor: not-allowed;
  }
</style>
