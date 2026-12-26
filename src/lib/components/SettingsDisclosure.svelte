<script lang="ts">
  import type { Snippet } from 'svelte'

  let {
    title,
    error,
    children,
  }: {
    title: string
    error?: string
    children: Snippet
  } = $props()
</script>

<details open>
  <summary>
    <h3>
      {title}{#if error}<span role="alert" aria-label={title + ' error'}
          >Error</span
        >{/if}
    </h3>
  </summary>
  {#if error}<p class="problem">{error}</p>{/if}
  {@render children()}
</details>

<style>
  summary {
    cursor: pointer;
  }
  h3 {
    display: inline;
    font-size: inherit;
    margin: 0;
  }
  span,
  .problem {
    border-inline-start: 3px solid var(--button-delete-bg);
    padding-inline-start: 0.5rem;
  }
  span {
    margin-inline-start: 0.75rem;
    font-weight: bold;
  }
  .problem {
    margin: 0.5rem 0;
    overflow-wrap: anywhere;
  }
  details[open] summary {
    margin-bottom: 0.5rem;
  }
</style>
