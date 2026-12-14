<script lang="ts">
  import EditIcon from '../icons/EditIcon.svelte'
  import SettingsIcon from '../icons/SettingsIcon.svelte'
  import TrashIcon from '../icons/TrashIcon.svelte'

  let {
    action,
    title,
    label,
    disabled = false,
    onclick,
    ondragstart,
    ondragend,
  }: {
    action: 'configure' | 'edit' | 'delete' | 'move'
    title: string
    label?: string
    disabled?: boolean
    onclick: () => void
    ondragstart?: (_event: DragEvent) => void
    ondragend?: (_event: DragEvent) => void
  } = $props()
</script>

<button
  type="button"
  class="nodrag"
  {title}
  aria-label={label ?? title}
  {disabled}
  {onclick}
  draggable={ondragstart && !disabled}
  {ondragstart}
  {ondragend}
>
  {#if action === 'configure'}
    <SettingsIcon width="20px" height="20px" />
  {:else if action === 'edit'}
    <EditIcon width="20px" height="20px" />
  {:else if action === 'move'}
    <span class="grip" aria-hidden="true">⠿</span>
  {:else}
    <TrashIcon width="20px" height="20px" />
  {/if}
</button>

<style>
  button {
    cursor: pointer;
    border: 1px solid var(--border-color);
    border-radius: 3px;
    padding: 1px;
    display: flex;
    align-items: center;
    align-self: flex-start;
    background-color: var(--secondary-color);
  }
  .grip {
    display: grid;
    place-items: center;
    font-size: 1.15rem;
    line-height: 1;
    width: 20px;
    height: 20px;
    color: var(--ternary-color);
  }
  button[draggable='true'] {
    cursor: grab;
  }
  button:hover:not(:disabled) {
    border-color: var(--border-color-hover);
  }
  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
