<script lang="ts">
  import { workflowAssistant as assistant } from '../stores/workflowAssistant.svelte'
  import Button from './layout/Button.svelte'
</script>

<section aria-label="Pi profile">
  <h3>AI Assistant</h3>
  {#if assistant.loadingProfile}
    <p role="status">Loading Pi profile…</p>
  {:else if assistant.status}
    <p>Profile <code>{assistant.status.profile}</code></p>
    <p>Model <code>{assistant.status.model ?? 'No model configured'}</code></p>
  {:else if assistant.error}
    <p role="alert">{assistant.error}</p>
  {/if}
  <p>
    Use <code>/login</code> and <code>/model</code> in Pi to configure this profile.
  </p>
  <Button
    disabled={assistant.busy || assistant.loadingProfile}
    onclick={() => assistant.reload()}
  >
    Reload Pi profile
  </Button>
</section>

<style>
  /* The same card as the settings fields in ParametersView. */
  section {
    margin: 1rem 0 0;
    padding: 0.75rem 1rem;
    border-radius: 8px;
    background: var(--surface-color);
    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.1);
    overflow-wrap: anywhere;
  }
  h3 {
    margin: 0.25rem 0 0.5rem;
    font-size: 1rem;
  }
  p {
    margin: 0 0 0.5rem;
  }
</style>
