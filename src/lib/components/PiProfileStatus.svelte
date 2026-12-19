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
    size="small"
    disabled={assistant.busy || assistant.loadingProfile}
    onclick={() => assistant.reload()}
  >
    Reload Pi profile
  </Button>
</section>

<style>
  section {
    border-block-start: 1px solid var(--border-color);
    padding-block-start: 0.6rem;
    margin-block-start: 0.6rem;
    overflow-wrap: anywhere;
  }
  h3,
  p {
    margin: 0 0 0.5rem;
  }
</style>
