<script lang="ts">
  import { fade } from 'svelte/transition'
  import CloseIcon from './icons/CloseIcon.svelte'
  import ErrorIcon from './icons/ErrorIcon.svelte'
  import InfoIcon from './icons/InfoIcon.svelte'
  import SuccessIcon from './icons/SuccessIcon.svelte'

  let {
    type = 'error',
    dismissible = true,
    dismiss,
    message,
    timeout,
  } = $props()
  const fadeDuration = $derived(
    timeout > 0 ? Math.min(400, Math.floor(timeout / 4)) : 400
  )
</script>

<article class={type} role="alert" transition:fade={{ duration: fadeDuration }}>
  <div style="width: 2rem">
    {#if type === 'success'}
      <SuccessIcon width="2rem" />
    {:else if type === 'error' || type === 'warning'}
      <ErrorIcon width="2rem" />
    {:else}
      <InfoIcon width="2rem" />
    {/if}
  </div>

  <div class="message">
    {message}
  </div>

  {#if dismissible}
    <button
      class="close"
      aria-label="Dismiss notification"
      onclick={() => dismiss()}
    >
      <CloseIcon width="0.8em" />
    </button>
  {/if}
</article>

<style>
  article {
    pointer-events: auto;
    color: white;
    padding: 0.75rem 1.5rem;
    border-radius: 0.2rem;
    display: flex;
    gap: 1.5rem;
    align-items: center;
    margin: 0 auto 0.5rem auto;
    width: 20rem;
  }
  /* Paths and C++ types have no spaces to break at. */
  .message {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .error {
    background: IndianRed;
  }
  .success {
    background: MediumSeaGreen;
  }
  .warning {
    background: DarkOrange;
  }
  .info {
    /* Keep the editor usable during the first-start notice. */
    pointer-events: none;
    background: #24577d;
  }
  button {
    pointer-events: auto;
    color: white;
    background: transparent;
    border: 0 none;
    padding: 0;
    margin: 0 0 0 auto;
    line-height: 1;
    font-size: 1rem;
    cursor: pointer;
  }
</style>
