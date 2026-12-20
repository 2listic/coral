<script lang="ts">
  import { ConfigurationValidationError } from '../parameters/configurationSchema'

  let { error, id }: { error: Error; id?: string } = $props()
</script>

<p {id} role="alert">
  {error.message}
  {#if error instanceof ConfigurationValidationError && error.documentationUrl}
    <a href={error.documentationUrl} target="_blank" rel="noopener noreferrer">
      Schema documentation
    </a>
  {/if}
</p>

<style>
  p {
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
</style>
