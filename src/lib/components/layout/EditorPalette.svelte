<script lang="ts">
  import type { Snippet } from 'svelte'

  let {
    label,
    testid,
    showLabels = true,
    children,
    footer,
  }: {
    label?: string
    testid?: string
    showLabels?: boolean
    children: Snippet
    footer?: Snippet
  } = $props()
</script>

<aside aria-label={label} data-testid={testid}>
  <div class="tiles" style:overflow-y={showLabels ? 'auto' : 'hidden'}>
    {@render children()}
  </div>
  {@render footer?.()}
</aside>

<style>
  aside {
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--background-color-secondary);
    font-size: 1rem;
  }

  .tiles {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    align-content: flex-start;
    overflow-x: hidden;
    gap: 1rem;
    padding: 3.5rem 1rem 2rem;
    scrollbar-width: thin;
  }
</style>
