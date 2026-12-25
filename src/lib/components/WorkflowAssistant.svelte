<script lang="ts">
  import AssistantMarkdown from './AssistantMarkdown.svelte'
  import { tick } from 'svelte'
  import { workflowAssistant as assistant } from '../stores/workflowAssistant.svelte'
  import Button from './layout/Button.svelte'
  import { openNativePi } from './NativePiPanel.svelte'

  let {
    expanded = true,
    panelSize = $bindable('normal'),
    togglePalette,
    label = 'AI Assistant',
  }: {
    expanded?: boolean
    panelSize?: 'normal' | 'minimized' | 'maximized'
    togglePalette?: () => void
    label?: string
  } = $props()

  let message = $state('')
  let log = $state<HTMLDivElement>()
  const minimized = $derived(panelSize === 'minimized')
  const maximized = $derived(panelSize === 'maximized')
  const working = $derived(Boolean(assistant.activity || assistant.streaming))

  $effect(() => {
    if (
      log &&
      (assistant.messages.length ||
        assistant.error ||
        assistant.streaming ||
        assistant.proposal ||
        assistant.activity)
    ) {
      void tick().then(() => log?.scrollTo(0, log.scrollHeight))
    }
  })

  function send(event: SubmitEvent) {
    event.preventDefault()
    if (!message.trim() || assistant.busy) return
    void assistant.send(message)
    message = ''
  }
</script>

<section
  class="assistant"
  class:expanded
  class:maximized={expanded && maximized}
  aria-label={label}
  data-testid="workflow-assistant"
>
  <header>
    {#if togglePalette}
      <button
        type="button"
        class="icon"
        aria-label="Toggle AI Assistant sidebar"
        title={label}
        onclick={togglePalette}
      >
        {@render icon()}
      </button>
    {:else}
      <span class="icon">{@render icon()}</span>
    {/if}
    {#if expanded}<h2>{label}</h2>{/if}
    {#if expanded && togglePalette}
      <button
        type="button"
        class="icon size"
        aria-label={minimized ? 'Restore assistant' : 'Minimize assistant'}
        title={minimized ? 'Restore assistant' : 'Minimize assistant'}
        onclick={() => (panelSize = minimized ? 'normal' : 'minimized')}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path d="M3 8h10" />
          {#if minimized}<path d="M8 3v10" />{/if}
        </svg>
      </button>
      <button
        type="button"
        class="icon size"
        aria-label={maximized ? 'Restore assistant' : 'Expand assistant'}
        title={maximized ? 'Restore assistant' : 'Expand assistant'}
        onclick={() => (panelSize = maximized ? 'normal' : 'maximized')}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            d={maximized
              ? 'M2 6h4V2m4 0v4h4m0 4h-4v4m-4 0v-4H2'
              : 'M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4'}
          />
        </svg>
      </button>
    {/if}
    {#if expanded && !minimized && assistant.messages.length}
      <Button
        size="xsmall"
        disabled={assistant.busy}
        onclick={() => assistant.reset()}>New chat</Button
      >
    {/if}
    {#if expanded && !minimized && window.electron?.nativePi}
      <Button size="xsmall" onclick={openNativePi}>Open Pi</Button>
    {/if}
    {#if minimized && expanded && (assistant.proposal || assistant.busy || assistant.error)}
      <div class="summary">
        <span role="status"
          >{assistant.proposal
            ? 'Review proposed changes'
            : assistant.busy
              ? 'Working…'
              : ''}</span
        >
        {#if assistant.error}<span class="error" role="alert"
            >Assistant error</span
          >{/if}
        {#if working}<Button size="xsmall" onclick={() => assistant.stop()}
            >Stop</Button
          >{/if}
      </div>
    {/if}
  </header>
  {#if expanded && !minimized}
    {#if assistant.status?.model}
      <div class="log" role="log" aria-label="Conversation" bind:this={log}>
        {#if !assistant.messages.length}
          <p class="hint">Ask about this workflow or describe a change.</p>
        {/if}
        {#each assistant.messages as entry (entry)}
          <article class:user={entry.role === 'You'}>
            <strong>{entry.role}</strong>
            {#if entry.role === 'Assistant'}
              <AssistantMarkdown text={entry.text} />
            {:else}
              <p>{entry.text}</p>
            {/if}
          </article>
        {/each}
        {#if assistant.streaming}
          <article>
            <strong>Assistant</strong>
            <p>{assistant.streaming}</p>
          </article>
        {/if}
        {#if assistant.activity}<p class="hint">{assistant.activity}</p>{/if}
        {#if assistant.error}{@render error(assistant.error)}{/if}
      </div>
      {#if assistant.proposal}
        <div class="proposal">
          <strong>Proposed changes</strong>
          <ul>
            {#each assistant.proposal.changes as change, index (index)}<li>
                {change}
              </li>{/each}
          </ul>
          <div class="buttons">
            <Button
              size="small"
              variant="action"
              onclick={() => assistant.resolveProposal(true)}
              >Apply to workflow</Button
            >
            <Button
              size="small"
              onclick={() => assistant.resolveProposal(false)}>Discard</Button
            >
          </div>
        </div>
      {/if}
      <form class="composer" onsubmit={send}>
        <input
          bind:value={message}
          maxlength="8000"
          aria-label="Message"
          placeholder="Ask the assistant…"
        />
        {#if working}
          <Button size="small" onclick={() => assistant.stop()}>Stop</Button>
        {:else}
          <Button
            size="small"
            variant="action"
            type="submit"
            disabled={assistant.busy ||
              assistant.loadingProfile ||
              !message.trim()}>Send</Button
          >
        {/if}
      </form>
    {:else}
      {#if assistant.error}{@render error(assistant.error)}{/if}
      {#if assistant.status}
        <p class="hint">
          Configure a model in Pi, then reload the profile in Frontend Settings.
        </p>
      {:else if !assistant.error}
        <p class="hint" role="status">Loading Pi…</p>
      {/if}
    {/if}
  {/if}
</section>

{#snippet error(message: string)}
  <p class="error" role="alert">{message}</p>
{/snippet}

{#snippet icon()}
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path
      d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3.1a7.5 7.5 0 1 1 13.5-4.4Z"
    />
    <path d="M9 11.5h7m-7 3h4" />
  </svg>
{/snippet}

<style>
  .assistant {
    background: var(--primary-color);
    color: var(--ternary-color);
    border-top: 1px solid var(--border-color);
    min-width: 0;
  }
  .expanded {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.65rem;
  }
  header,
  .buttons {
    display: flex;
    gap: 0.35rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .summary {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-wrap: wrap;
    width: 100%;
    font-size: 0.8rem;
  }
  .summary span:empty {
    display: none;
  }
  header h2 {
    font-size: 0.9rem;
    flex: 1;
    margin: 0;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    color: inherit;
    border: 0;
    border-radius: 0.4rem;
    background: transparent;
  }
  .icon.size {
    width: 1.5rem;
    height: 1.5rem;
    padding: 0;
  }
  .maximized {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  .maximized .log {
    max-height: none;
    min-height: 4rem;
    flex: 1;
    align-content: start;
  }
  button.icon {
    cursor: pointer;
  }
  button.icon:hover {
    background: var(--surface-color);
  }
  .assistant:not(.expanded) header {
    justify-content: center;
    padding: 0.25rem 0;
  }
  .log {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    max-height: min(23vh, 12rem);
    overflow: auto;
    scrollbar-width: thin;
    overscroll-behavior: contain;
  }
  article,
  .proposal {
    padding: 0.4rem 0.5rem;
    background: var(--surface-color);
    border-radius: 0.4rem;
    font-size: 0.82rem;
    overflow-wrap: anywhere;
  }
  article.user {
    background: var(--secondary-color);
  }
  article p {
    white-space: pre-wrap;
    margin: 0.25rem 0 0;
  }
  .hint,
  .error {
    margin: 0;
    font-size: 0.8rem;
    overflow-wrap: anywhere;
  }
  .hint {
    opacity: 0.8;
  }
  .error {
    border-inline-start: 2px solid var(--button-delete-bg);
    padding-inline-start: 0.5rem;
  }
  .proposal ul {
    max-height: 5rem;
    overflow: auto;
    margin: 0.4rem 0;
    padding-inline-start: 1rem;
  }
  .composer {
    display: flex;
    gap: 0.35rem;
    align-items: end;
  }
  input {
    flex: 1;
    min-width: 0;
    font-size: 0.8rem;
  }
</style>
