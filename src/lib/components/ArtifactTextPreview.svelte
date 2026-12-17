<script lang="ts">
  import { onDestroy } from 'svelte'
  import { workflowService } from '../stores/workflowService.svelte'
  import {
    copyRunArtifactSource,
    executionVersion,
    type RunArtifact,
    type RunArtifactSource,
  } from '../types/executionService'
  import Button from './layout/Button.svelte'

  const previewBytes = 128 * 1024
  let dialog: HTMLDialogElement
  let abort: AbortController | undefined
  let file = $state<{
    artifact: RunArtifact
    runId: string
    source: RunArtifactSource
  }>()
  let content = $state<{ text: string; truncated: boolean }>()
  let loading = $state(false)
  let downloading = $state(false)
  let error = $state('')

  export function open(
    artifact: RunArtifact,
    runId: string,
    source: RunArtifactSource
  ) {
    abort?.abort()
    const request = new AbortController()
    abort = request
    file = { artifact, runId, source }
    content = undefined
    error = ''
    loading = true
    if (!dialog.open) dialog.showModal()
    void workflowService
      .artifactBytes(
        runId,
        source,
        artifact.artifact_revision,
        request.signal,
        previewBytes
      )
      .then(({ chunks, truncated }) => {
        if (request.signal.aborted) return
        const decoder = new TextDecoder()
        const text = chunks
          .map((chunk) => decoder.decode(chunk, { stream: true }))
          .join('')
        content = {
          text: text + (truncated ? '' : decoder.decode()),
          truncated,
        }
      })
      .catch((reason) => {
        if (!request.signal.aborted)
          error = reason instanceof Error ? reason.message : String(reason)
      })
      .finally(() => {
        if (!request.signal.aborted) loading = false
      })
    return true
  }

  async function download() {
    const current = file
    if (!current || downloading) return
    downloading = true
    try {
      await window.electron.workflow.downloadArtifact({
        version: executionVersion,
        operation: 'artifact',
        run_id: current.runId,
        offset: 0,
        artifact_revision: current.artifact.artifact_revision,
        ...copyRunArtifactSource(current.source),
      })
    } catch (reason) {
      if (current === file)
        error = reason instanceof Error ? reason.message : String(reason)
    } finally {
      downloading = false
    }
  }

  const stop = () => abort?.abort()
  onDestroy(stop)
</script>

<dialog
  bind:this={dialog}
  aria-label="Text result preview"
  onclose={() => {
    if (!dialog.open) stop()
  }}
  onkeydown={(event) => {
    if (event.key === 'Escape') event.stopPropagation()
  }}
>
  {#if file}
    <h2>{file.artifact.name}</h2>
    {#if loading}<p role="status">Loading preview…</p>{/if}
    {#if content}
      {#if content.truncated}<p>Showing the first 128 KiB.</p>{/if}
      {#if content.text}
        <pre data-testid="text-artifact-content">{content.text}</pre>
      {:else}
        <p>This file is empty.</p>
      {/if}
    {/if}
    {#if error}<p role="alert">{error}</p>{/if}
    <div class="actions">
      <Button onclick={download} disabled={downloading}>Download</Button>
      <Button onclick={() => dialog.close()}>Close</Button>
    </div>
  {/if}
</dialog>

<style>
  dialog {
    width: min(52rem, 90vw);
    max-height: 85vh;
    background: var(--background-color);
    color: var(--ternary-color);
    border: 1px solid var(--border-color);
    border-radius: 0.5rem;
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 40%);
  }
  h2 {
    margin-top: 0;
    overflow-wrap: anywhere;
  }
  pre {
    max-height: 55vh;
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    padding: 0.75rem;
    background: var(--surface-color);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
</style>
