<script lang="ts">
  import { ConfigurationValidationError } from '../parameters/configurationSchema'
  import { webUrl } from '../execution/webUrl'
  import { openWebLink } from '../execution/openWebLink'

  let { error, id }: { error: Error; id?: string } = $props()
  const url = $derived(
    error instanceof ConfigurationValidationError
      ? webUrl(error.documentationUrl)
      : undefined
  )
</script>

<p {id} role="alert">
  {error.message}
  {#if url}
    <a
      href={url.href}
      onclick={(event) => openWebLink(event, url.href)}
      target="_blank"
      rel="noopener noreferrer"
    >
      Schema documentation <bdi dir="ltr">({url.origin})</bdi>
    </a>
  {/if}
</p>

<style>
  p {
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
</style>
