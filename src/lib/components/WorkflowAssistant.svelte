<script lang="ts">
  import { tick } from 'svelte'
  import { workflowAssistant as assistant } from '../stores/workflowAssistant.svelte'
  import Button from './layout/Button.svelte'

  let {
    expanded = true,
    togglePalette,
    label = 'AI Assistant',
  }: {
    expanded?: boolean
    togglePalette?: () => void
    label?: string
  } = $props()

  let message = $state('')
  let key = $state('')
  let log = $state<HTMLDivElement>()
  const working = $derived(Boolean(assistant.activity || assistant.streaming))

  $effect(() => {
    if (
      log &&
      (assistant.messages.length ||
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

  async function connect(event: SubmitEvent) {
    event.preventDefault()
    if (await assistant.connect(key)) key = ''
  }
</script>

<section
  class="assistant"
  class:expanded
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
    {#if expanded && assistant.messages.length}
      <Button
        size="xsmall"
        disabled={assistant.busy}
        onclick={() => assistant.reset()}>New chat</Button
      >
    {/if}
  </header>
  {#if expanded}
    {#if assistant.error}<p class="error" role="alert">
        {assistant.error}
      </p>{/if}
    {#if assistant.status?.configured}
      <div class="log" role="log" aria-label="Conversation" bind:this={log}>
        {#if !assistant.messages.length}
          <p class="hint">Ask about this workflow or describe a change.</p>
        {/if}
        {#each assistant.messages as entry (entry)}
          <article class:user={entry.role === 'You'}>
            <strong>{entry.role}</strong>
            <p>{entry.text}</p>
          </article>
        {/each}
        {#if assistant.streaming}
          <article>
            <strong>Assistant</strong>
            <p>{assistant.streaming}</p>
          </article>
        {/if}
        {#if assistant.activity}<p class="hint">{assistant.activity}</p>{/if}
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
            disabled={assistant.busy || !message.trim()}>Send</Button
          >
        {/if}
      </form>
    {:else if assistant.status}
      <form class="connection" onsubmit={connect}>
        <label
          >OpenAI API key<input
            bind:value={key}
            type="password"
            maxlength="1024"
            autocomplete="off"
          /></label
        >
        <Button
          size="small"
          type="submit"
          disabled={assistant.busy || !key.trim()}>Connect</Button
        >
      </form>
    {:else if !assistant.error}
      <p class="hint" role="status">Loading Pi…</p>
    {/if}
  {/if}
</section>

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
  .composer,
  .connection {
    display: flex;
    gap: 0.35rem;
    align-items: end;
  }
  .connection label {
    display: grid;
    flex: 1;
    min-width: 0;
    font-size: 0.8rem;
    gap: 0.2rem;
  }
  input {
    flex: 1;
    min-width: 0;
    padding: 0.35rem 0.45rem;
    color: inherit;
    background: var(--primary-color);
    border: 1px solid var(--border-color);
    border-radius: 0.35rem;
    font: inherit;
    font-size: 0.8rem;
  }
</style>
