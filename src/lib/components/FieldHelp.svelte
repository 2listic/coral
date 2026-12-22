<script lang="ts">
  import { flushSync } from 'svelte'
  import type { ConfigurationFieldHelp } from '../parameters/configurationSchema'

  let {
    name,
    text,
    help = {},
    extra = false,
  }: {
    /** The entry's key, shown as the popover heading. */
    name: string
    /** What the entry is for: a leaf's own documentation, else the schema's. */
    text?: string
    /** The schema's form, choices and example for the entry. */
    help?: ConfigurationFieldHelp
    /** Draws the button in the colour of entries the user added. */
    extra?: boolean
  } = $props()

  const id = $props.id()
  const anchor = `--field-help-${id}`
  let button: HTMLButtonElement
  let popover: HTMLElement
  let open = $state(false)

  function show() {
    if (open) return
    // Render the content before the popover measures itself against its anchor.
    flushSync(() => (open = true))
    popover.showPopover()
  }

  function hide() {
    if (!open) return
    popover.hidePopover()
    open = false
  }
</script>

<button
  bind:this={button}
  type="button"
  class="field-help"
  class:extra
  style:anchor-name={anchor}
  aria-label={`About ${name}`}
  aria-expanded={open}
  aria-describedby={open ? `${id}-popover` : undefined}
  onmouseenter={show}
  onmouseleave={() => {
    // A focused button keeps its popover open until focus moves away.
    if (document.activeElement !== button) hide()
  }}
  onfocus={show}
  onblur={hide}
  onkeydown={(event) => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation()
      hide()
    }
  }}
  onclick={(event) => {
    event.stopPropagation()
    button.focus()
    show()
  }}>i</button
>
<span
  bind:this={popover}
  id={`${id}-popover`}
  class="field-help-popover"
  role="tooltip"
  popover="manual"
  style:position-anchor={anchor}
>
  {#if open}
    <strong>{name}</strong>
    {#if text}<span class="line">{text}</span>{/if}
    {#if help.form}
      <span class="line">{help.form}</span>
    {:else if help.choices?.length}
      <span class="line">One of: {help.choices.join(', ')}</span>
    {/if}
    {#if help.example}
      <span class="line">e.g. <code>{help.example}</code></span>
    {/if}
  {/if}
</span>

<style>
  .field-help {
    flex: 0 0 auto;
    width: 1.2rem;
    height: 1.2rem;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    background: var(--primary-color);
    border: 1px solid var(--xy-edge-stroke, #555);
    color: inherit;
    font-size: 0.7rem;
    font-weight: normal;
    cursor: help;
  }

  .field-help.extra {
    color: var(--link-color);
  }

  .field-help-popover {
    inset: auto;
    top: anchor(bottom);
    left: anchor(left);
    position-try-fallbacks: flip-block, flip-inline;
    margin: 0.3rem 0 0;
    max-width: 22rem;
    padding: 0.5rem 0.65rem;
    border: 1px solid var(--border-color);
    border-radius: 4px;
    background: var(--surface-color);
    color: var(--ternary-color);
    font-size: 0.85rem;
    font-weight: normal;
    text-align: left;
    white-space: normal;
  }

  .field-help-popover:popover-open {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  code {
    background: var(--code-surface);
    color: var(--code-text);
    padding: 0 0.2rem;
    border-radius: 2px;
  }
</style>
