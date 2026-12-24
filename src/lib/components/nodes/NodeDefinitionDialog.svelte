<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import Button from '../layout/Button.svelte'
  import CloseIcon from '../icons/CloseIcon.svelte'
  import { definitionLines, definitionMatches } from './definitionJson'

  let {
    name,
    json,
    anchor,
    onclose,
  }: {
    name: string
    json: string
    anchor: DOMRect
    onclose: () => void
  } = $props()

  let dialog: HTMLDialogElement
  let search: HTMLInputElement
  let query = $state('')
  let selected = $state(0)
  let copyStatus = $state('')
  const lines = $derived(definitionLines(json))
  const folded = $derived(
    new SvelteSet(
      lines
        .filter((line) => line.section === 'workflow')
        .map((line) => line.index)
    )
  )
  const matches = $derived(definitionMatches(lines, query))
  const current = $derived(matches[selected])
  const visible = $derived.by(() => {
    const rows = []
    for (let i = 0; i < lines.length; i++) {
      const row = lines[i]
      rows.push(row)
      if (row.end && folded.has(i)) i = row.end
    }
    return rows
  })

  // The native top layer keeps the viewer readable even on a zoomed-out canvas.
  onMount(() => {
    dialog.showModal()
    search.focus()
  })

  function toggle(index: number) {
    if (!folded.delete(index)) folded.add(index)
  }

  async function find(index: number) {
    selected = matches.length ? (index + matches.length) % matches.length : 0
    if (!current) return
    for (const start of folded) {
      if (start < current.line && current.line <= (lines[start].end ?? start))
        folded.delete(start)
    }
    await tick()
    dialog?.querySelector('mark')?.scrollIntoView({ block: 'center' })
  }

  function keydown(event: KeyboardEvent) {
    event.stopPropagation()
    if (event.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      dialog.close()
    } else if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === 'f'
    ) {
      event.preventDefault()
      search.select()
    } else if (event.target === search && event.key === 'Enter') {
      event.preventDefault()
      void find(selected + (event.shiftKey ? -1 : 1))
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(json)
      copyStatus = 'Copied'
    } catch {
      copyStatus = 'Could not copy JSON'
    }
  }
</script>

<dialog
  bind:this={dialog}
  class="node-info-modal nodrag nopan nowheel"
  style:--node-x="{anchor.x}px"
  style:--node-y="{anchor.y}px"
  aria-label="Node definition for {name}"
  closedby="any"
  {onclose}
  onkeydown={keydown}
  onclick={(event) => event.stopPropagation()}
  onwheel={(event) => event.stopPropagation()}
>
  <header>
    <h2>{name}</h2>
    <span role="status">{copyStatus}</span>
    <Button size="small" onclick={copy}>Copy JSON</Button>
    <Button
      size="small"
      ariaLabel="Close definition"
      onclick={() => dialog.close()}
    >
      <CloseIcon width="12px" />
    </Button>
  </header>
  <div class="search">
    <input
      bind:this={search}
      type="search"
      aria-label="Find in definition"
      aria-keyshortcuts="Control+F Meta+F Enter Shift+Enter"
      placeholder="Find in definition…"
      oninput={(event) => {
        query = event.currentTarget.value
        void find(0)
      }}
    />
    <span role="status">
      {#if query}
        {current ? `${selected + 1} of ${matches.length}` : 'No matches'}
      {/if}
    </span>
    <Button
      size="small"
      ariaLabel="Previous match"
      disabled={!current}
      onclick={() => find(selected - 1)}>‹</Button
    >
    <Button
      size="small"
      ariaLabel="Next match"
      disabled={!current}
      onclick={() => find(selected + 1)}>›</Button
    >
  </div>
  <div class="definition">
    {#each visible as line (line.index)}
      {@const collapsed = folded.has(line.index)}
      {@const match = current?.line === line.index ? current : undefined}
      <div class="row">
        {#if line.end && line.index > 0}
          <button
            class="fold"
            aria-label="{collapsed ? 'Expand' : 'Collapse'} {line.section}"
            aria-expanded={!collapsed}
            onclick={() => toggle(line.index)}
          ></button>
        {/if}
        <code
          >{#each line.tokens as token (token.offset)}
            {@const start = match ? Math.max(0, match.start - token.offset) : 0}
            {@const end = match
              ? Math.min(token.text.length, match.end - token.offset)
              : 0}
            <span class={token.kind}
              >{#if start < end}{token.text.slice(0, start)}<mark
                  >{token.text.slice(start, end)}</mark
                >{token.text.slice(end)}{:else}{token.text}{/if}</span
            >
          {/each}{#if collapsed && line.end}
            … {lines[line.end].text.trim()}{/if}</code
        >
      </div>
    {/each}
  </div>
</dialog>

<style>
  dialog {
    /* As wide as the medium Modal. */
    --width: max(50vw, min(24rem, 90vw));
    --height: max(65vh, min(14rem, 90vh));
    /* Anchor the upper left corner so dragging the grip never shifts it. */
    --left: clamp(
      1rem,
      var(--node-x) - var(--width) / 2,
      100vw - var(--width) - 1rem
    );
    --top: clamp(
      1rem,
      var(--node-y) - var(--height) / 2,
      100vh - var(--height) - 1rem
    );
    margin: 0;
    left: var(--left);
    top: var(--top);
    width: var(--width);
    height: var(--height);
    max-width: calc(100vw - var(--left) - 1rem);
    max-height: calc(100vh - var(--top) - 1rem);
    min-width: min(24rem, 90vw);
    min-height: min(14rem, 90vh);
    resize: both;
    overflow: auto;
    box-sizing: border-box;
    background: var(--background-color-secondary);
    color: var(--ternary-color);
    border: 1px solid var(--primary-color);
    border-radius: 6px;
    user-select: text;
    text-align: left;
    font-size: 0.9rem;
  }

  dialog[open] {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  dialog::backdrop {
    background: #4448;
  }

  header,
  .search {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  h2 {
    flex: 1;
    margin: 0;
    overflow-wrap: anywhere;
  }

  input,
  .definition {
    flex: 1;
    min-width: 0;
  }

  .definition {
    border: 1px solid var(--border-color);
    border-radius: 6px;
    background: var(--primary-color);
    overflow: auto;
    overscroll-behavior: contain;
    padding: 0.75rem 0.75rem 0.75rem 2rem;
    line-height: 1.5;
  }

  .row {
    position: relative;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .fold {
    position: absolute;
    left: -1.65rem;
    width: 1.4rem;
    height: 1.4rem;
    padding: 0;
    cursor: pointer;
    background: none;
    border: none;
    user-select: none;
  }

  .fold::before {
    content: '▸';
  }
  .fold[aria-expanded='true']::before {
    content: '▾';
  }
  .fold:hover {
    background: var(--secondary-color);
  }

  .key {
    color: var(--json-key);
  }
  .string {
    color: var(--json-string);
  }
  .number {
    color: var(--json-number);
  }
  .boolean {
    color: var(--json-boolean);
  }
  .null {
    color: var(--json-null);
  }
</style>
