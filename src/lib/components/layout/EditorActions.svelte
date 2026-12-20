<script lang="ts">
  import type { Snippet } from 'svelte'

  let { label, children }: { label: string; children: Snippet } = $props()
</script>

<aside aria-label={label}>
  {@render children()}
</aside>

<style>
  aside {
    --btn-size: clamp(36px, 5.5vh, 50px);
    height: 100%;
    flex: none;
    background: var(--primary-color);
    display: flex;
    flex-direction: column;
    flex-wrap: wrap;
    justify-content: flex-start;
    align-items: center;
    align-content: center;
    padding-inline: 0.5rem;
  }
</style>
