<script lang="ts">
  import {
    defaultShortcuts,
    shortcutLabel,
    type Shortcuts,
    type ShortcutAction,
  } from '../shortcuts'
  import { graphStackState } from '../stores/graphStack.svelte'
  import Button from './layout/Button.svelte'

  let {
    bindings = $bindable(),
    conflict,
  }: { bindings: Shortcuts; conflict: string | undefined } = $props()
  let expanded = $state(false)
  $effect(() => {
    if (conflict) expanded = true
  })
  const historyKeys = ['Mod+', 'Mod+Shift+'].flatMap((prefix) =>
    Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', (letter) => prefix + letter)
  )
  const modifiers = ['Mod', 'Alt', 'Shift']
  const choices: Record<ShortcutAction, string[]> = {
    Undo: historyKeys,
    Redo: historyKeys,
    Delete: ['Backspace', 'Delete'],
    'Multi-select': modifiers,
    'Selection box': modifiers,
  }
</script>

<details bind:open={expanded}>
  <summary>Shortcuts</summary>
  <div class="bindings">
    <strong>Canvas · {graphStackState.breadcrumbs.join(' / ')}</strong>
    <Button size="small" onclick={() => (bindings = { ...defaultShortcuts })}
      >Reset shortcuts</Button
    >
    <small class="scope">
      Undo and Redo follow the active graph or dashboard editor. Selection and
      deletion apply to the graph only.
    </small>
    {#each Object.keys(choices) as key (key)}
      {@const action = key as ShortcutAction}
      <label>
        <span>{action}</span>
        <select bind:value={bindings[action]} aria-label="{action} shortcut">
          {#each choices[action] as value (value)}
            <option {value}>{shortcutLabel(value)}</option>
          {/each}
        </select>
        <small>
          {#if action === 'Redo' && bindings.Redo === defaultShortcuts.Redo}
            Also {shortcutLabel('Mod+Y')}
          {:else if action === 'Multi-select'}
            Hold while clicking nodes
          {:else if action === 'Selection box'}
            Hold while dragging
          {/if}
        </small>
      </label>
    {/each}
    {#if conflict}<p role="alert">{conflict}</p>{/if}
  </div>
</details>

<style>
  /* The same card as the settings fields in ParametersView. */
  details {
    margin: 1rem 0 0;
    border-radius: 8px;
    background: var(--surface-color);
    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.1);
  }
  summary {
    cursor: pointer;
    font-weight: bold;
    padding: 0.75rem 1rem;
  }
  .bindings {
    padding: 0 1rem 0.75rem;
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 0.6rem;
  }
  strong {
    overflow-wrap: anywhere;
  }
  .scope {
    grid-column: 1/-1;
  }
  label {
    grid-column: 1/-1;
    display: grid;
    grid-template-columns: 1fr minmax(10rem, 1fr) 1.5fr;
    align-items: center;
    gap: 0.5rem;
  }
  /* The same look as the settings fields in ParametersView. */
  select {
    padding: 0.35rem 0.5rem;
    background: var(--background-color);
    color: var(--ternary-color);
    border: 1px solid var(--border-color);
    border-radius: 4px;
  }
  p {
    grid-column: 1/-1;
    color: var(--problem-color);
    margin: 0;
  }
</style>
