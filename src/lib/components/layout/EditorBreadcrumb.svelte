<script lang="ts">
  type View = 'dashboard' | 'dashboard-editor' | 'graph-editor'

  let {
    current,
    navigate,
    disabled = false,
  }: {
    current: View
    navigate: (_view: View) => void
    disabled?: boolean
  } = $props()

  const views: { view: View; label: string }[] = [
    { view: 'dashboard', label: 'Dashboard' },
    { view: 'dashboard-editor', label: 'Dashboard editor' },
    { view: 'graph-editor', label: 'Graph editor' },
  ]
</script>

{#each views as { view, label }, index (view)}
  {#if index > 0}<span aria-hidden="true">/</span>{/if}
  {#if current === view}
    <span aria-current="page">{label}</span>
  {:else}
    <button
      type="button"
      class="editor-navigation-button"
      {disabled}
      onclick={() => navigate(view)}>{label}</button
    >
  {/if}
{/each}
