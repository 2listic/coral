<script lang="ts">
  import DashboardIcon from '../icons/DashboardIcon.svelte'
  import DashboardEditorIcon from '../icons/DashboardEditorIcon.svelte'
  import GraphEditorIcon from '../icons/GraphEditorIcon.svelte'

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

  const views = [
    { view: 'dashboard', label: 'Dashboard', Icon: DashboardIcon },
    {
      view: 'dashboard-editor',
      label: 'Dashboard editor',
      Icon: DashboardEditorIcon,
    },
    { view: 'graph-editor', label: 'Graph editor', Icon: GraphEditorIcon },
  ] as const
</script>

<nav class="editor-views" aria-label="Editor views">
  {#each views as { view, label, Icon } (view)}
    <button
      type="button"
      class="view"
      class:current={current === view}
      aria-current={current === view ? 'page' : undefined}
      aria-label={label}
      title={label}
      disabled={current !== view && disabled}
      onclick={() => {
        if (current !== view) navigate(view)
      }}
    >
      <Icon width="24px" height="24px" />
    </button>
  {/each}
</nav>

<style>
  .editor-views {
    display: flex;
    flex-direction: column;
    align-items: center;
    /* Keeps the views at the bottom of the action column */
    margin-block-start: auto;
  }
  .view {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: var(--btn-size);
    height: var(--btn-size);
    /* The action buttons' container padding (0.3rem) plus their margin */
    margin: 0.8rem 0.5rem;
    border: 1px solid grey;
    border-radius: 10px;
    background-color: var(--background-color-secondary);
    color: var(--ternary-color);
    cursor: pointer;
  }
  .view:hover:not(:disabled):not(.current) {
    border-color: var(--border-color-hover);
  }
  .view:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .view.current {
    border: 2px solid var(--border-color-hover);
    cursor: default;
  }
</style>
