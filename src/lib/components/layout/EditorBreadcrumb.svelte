<script lang="ts">
  import DashboardIcon from '../icons/DashboardIcon.svelte'
  import DashboardEditorIcon from '../icons/DashboardEditorIcon.svelte'
  import GraphEditorIcon from '../icons/GraphEditorIcon.svelte'

  type View = 'dashboard' | 'dashboard-editor' | 'graph-editor'

  let {
    current,
    navigate,
    disabledReason,
  }: {
    current: View
    navigate: (_view: View) => void
    /** Disables the other views and is shown in their tooltip. */
    disabledReason?: string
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
    {@const disabled = current !== view && disabledReason !== undefined}
    <button
      type="button"
      class="view"
      class:current={current === view}
      aria-current={current === view ? 'page' : undefined}
      aria-label={label}
      title={disabled ? `${label}: ${disabledReason}` : label}
      {disabled}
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
    /* Keeps the views at the bottom of the action column; the inline margin
       aligns them with the action buttons (container padding plus margin) */
    margin: auto 0.5rem 0.8rem;
  }
  /* Separates the views from the actions above them */
  .editor-views:not(:first-child) {
    padding-block-start: 0.8rem;
    border-block-start: 1px solid grey;
  }
  /* One control in three sections: each draws its sides and its bottom, the
     first also its top, so the sections stay square and do not overlap */
  .view {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: var(--btn-size);
    height: var(--btn-size);
    margin: 0;
    border: 1px solid grey;
    border-block-start: none;
    border-radius: 0;
    background-color: var(--background-color-secondary);
    color: var(--ternary-color);
    cursor: pointer;
  }
  .view:first-child {
    border-block-start: 1px solid grey;
    border-start-start-radius: 10px;
    border-start-end-radius: 10px;
  }
  .view:last-child {
    border-end-start-radius: 10px;
    border-end-end-radius: 10px;
  }
  .view:hover:not(:disabled):not(.current) {
    color: var(--border-color-hover);
  }
  .view:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .view.current {
    background: color-mix(in srgb, var(--border-color-hover) 30%, transparent);
    cursor: default;
  }
</style>
