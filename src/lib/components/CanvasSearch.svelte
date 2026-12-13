<script lang="ts">
  import { tick, untrack } from 'svelte'
  import { useSvelteFlow } from '@xyflow/svelte'
  import { returnNodeName } from '../graph/canvasNodeUtils'
  import { getNodes } from '../stores/nodes.svelte'
  import type { NodeDefinitions } from '../types/nodeTypes'
  import CloseIcon from './icons/CloseIcon.svelte'

  const { getInternalNode, getNodesBounds, getViewport, setCenter } =
    useSvelteFlow()
  let open = $state(false)
  let input = $state<HTMLInputElement>()
  let query = $state('')
  let selected = $state(0)
  let previousFocus: HTMLElement | null = null

  const matches = $derived.by(() => {
    const term = query.trim().toLowerCase()
    if (!term) return []
    return getNodes().flatMap((node) => {
      if (node.hidden) return []
      const definition = node.data as NodeDefinitions
      const label = returnNodeName(definition)
      return [label, definition.name, definition.type].some((value) =>
        value?.toLowerCase().includes(term)
      )
        ? [{ id: node.id, label }]
        : []
    })
  })
  const index = $derived(Math.min(selected, Math.max(matches.length - 1, 0)))
  const current = $derived(matches[index])
  const matchId = $derived(current?.id)

  $effect(() => {
    if (!matchId) return
    const id = matchId
    untrack(() => {
      const match = getInternalNode(id)
      if (!match) return
      const bounds = getNodesBounds([match])
      void setCenter(
        bounds.x + bounds.width / 2,
        bounds.y + bounds.height / 2,
        { zoom: getViewport().zoom }
      )
    })
  })

  async function show() {
    if (!open) {
      previousFocus =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
      open = true
    }
    await tick()
    input?.focus()
    input?.select()
  }

  function dismiss() {
    open = false
    query = ''
    selected = 0
    previousFocus?.focus()
    previousFocus = null
  }

  function move(direction: number) {
    if (!matches.length) return
    selected = (index + direction + matches.length) % matches.length
  }

  function handleShortcut(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      document.querySelector('dialog[open]')
    )
      return

    if (
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === 'f'
    ) {
      event.preventDefault()
      void show()
    } else if (open && event.key === 'Escape') {
      event.preventDefault()
      dismiss()
    }
  }

  function handleInputKeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.isComposing) return
    event.preventDefault()
    move(event.shiftKey ? -1 : 1)
  }
</script>

<svelte:window onkeydown={handleShortcut} />

{#if open}
  <div class="search-panel" role="search" aria-label="Canvas search">
    <div class="search-controls">
      <input
        bind:this={input}
        bind:value={query}
        oninput={() => (selected = 0)}
        onkeydown={handleInputKeydown}
        type="search"
        placeholder="Find canvas nodes…"
        aria-label="Find canvas nodes"
        aria-keyshortcuts="Control+F Meta+F Enter Shift+Enter Escape"
      />
      <button
        type="button"
        title="Previous match"
        aria-label="Previous match"
        disabled={matches.length < 2}
        onclick={() => move(-1)}>‹</button
      >
      <button
        type="button"
        title="Next match"
        aria-label="Next match"
        disabled={matches.length < 2}
        onclick={() => move(1)}>›</button
      >
      <button
        type="button"
        title="Close search"
        aria-label="Close search"
        onclick={dismiss}
      >
        <CloseIcon width="14px" />
      </button>
    </div>
    {#if query.trim()}
      <p role="status">
        {#if current}
          <span>{index + 1} of {matches.length}</span>
          <span class="match-label">{current.label}</span>
        {:else}
          No matching nodes
        {/if}
      </p>
    {/if}
  </div>
{/if}

<style>
  .search-panel {
    width: min(19rem, 55vw);
    padding: 0.4rem;
    color: var(--text-color);
    background: var(--primary-color);
    border: 1px solid grey;
    border-radius: 8px;
    box-shadow: 2px 2px 8px rgba(0, 0, 0, 0.3);
  }

  .search-controls {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 0.35rem;
    color: inherit;
    background: var(--background-color-secondary);
    border: 1px solid grey;
    border-radius: 4px;
  }

  button {
    display: grid;
    place-items: center;
    width: 1.55rem;
    height: 1.55rem;
    padding: 0;
    border: 1px solid grey;
    border-radius: 4px;
    color: inherit;
    background: var(--background-color-secondary);
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.45;
    cursor: default;
  }

  p {
    display: flex;
    gap: 0.55rem;
    margin: 0.3rem 0 0;
    font-size: 0.85rem;
    white-space: nowrap;
  }

  .match-label {
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
