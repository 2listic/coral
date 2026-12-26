<script lang="ts">
  import { workflowAssistant as assistant } from '../stores/workflowAssistant.svelte'
  import SettingsDisclosure from './SettingsDisclosure.svelte'
  import Button from './layout/Button.svelte'
</script>

<section aria-label="Pi profile">
  <SettingsDisclosure title="AI Assistant" error={assistant.error}>
    {#if assistant.loadingProfile}
      <p role="status">Loading Pi profile…</p>
    {:else if assistant.status}
      <p>Profile <code>{assistant.status.profile}</code></p>
      <p>
        Model <code>{assistant.status.model ?? 'No model configured'}</code>
      </p>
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
  </SettingsDisclosure>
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
  p {
    margin: 0 0 0.5rem;
  }
</style>
