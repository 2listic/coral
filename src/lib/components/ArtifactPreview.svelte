<script lang="ts">
  import { onDestroy } from 'svelte'
  import { workflowService } from '../stores/workflowService.svelte'
  import {
    artifactMediaType,
    artifactPreviewKind,
  } from '../dashboard/artifactPreview'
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
  let file = $state.raw<{
    artifact: RunArtifact
    runId: string
    source: RunArtifactSource
    kind: NonNullable<ReturnType<typeof artifactPreviewKind>>
  }>()
  let content = $state<{ text: string; truncated: boolean }>()
  let mediaUrl = $state('')
  let localCsv = $state<{ name: string; text: string }>()
  let localVideoName = $state<string>()
  let loading = $state(false)
  let downloading = $state(false)
  let error = $state('')

  export function open(
    artifact: RunArtifact,
    runId: string,
    source: RunArtifactSource,
    cachedMedia?: Blob
  ) {
    const kind = artifactPreviewKind(artifact)
    if (!kind) return false
    release()
    localVideoName = undefined
    localCsv = undefined
    const request = new AbortController()
    abort = request
    file = { artifact, runId, source, kind }
    content = undefined
    error = ''
    loading = !cachedMedia
    if (!dialog.open) dialog.showModal()
    if (cachedMedia) {
      mediaUrl = URL.createObjectURL(cachedMedia)
      return true
    }
    void workflowService
      .artifactBytes(
        runId,
        source,
        artifact.artifact_revision,
        request.signal,
        kind === 'text' ? previewBytes : undefined
      )
      .then(({ chunks, truncated }) => {
        if (request.signal.aborted) return
        if (kind !== 'text') {
          const blob = new Blob(chunks, { type: artifactMediaType(artifact) })
          mediaUrl = URL.createObjectURL(blob)
          return
        }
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

  export function openLocalVideo(name: string, content: Blob) {
    release()
    file = undefined
    localVideoName = name
    localCsv = undefined
    mediaUrl = URL.createObjectURL(content)
    if (!dialog.open) dialog.showModal()
  }

  export function openLocalCsv(name: string, text: string) {
    release()
    file = undefined
    localVideoName = undefined
    localCsv = { name, text }
    mediaUrl = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
    if (!dialog.open) dialog.showModal()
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

  function release() {
    abort?.abort()
    if (mediaUrl) URL.revokeObjectURL(mediaUrl)
    mediaUrl = ''
  }
  onDestroy(release)
</script>

<dialog
  bind:this={dialog}
  aria-label={file?.kind === 'image'
    ? 'Image result preview'
    : localVideoName || file?.kind === 'video'
      ? 'Video result preview'
      : 'Text result preview'}
  onclose={() => {
    if (!dialog.open) release()
  }}
  onkeydown={(event) => {
    if (event.key === 'Escape') event.stopPropagation()
  }}
>
  {#if localVideoName}
    <h2>{localVideoName}</h2>
    <!-- svelte-ignore a11y_media_has_caption -->
    <video
      src={mediaUrl}
      aria-label={localVideoName}
      controls
      playsinline
      preload="metadata"
    ></video>
    <div class="actions">
      <a href={mediaUrl} download={localVideoName}>Download</a>
      <Button onclick={() => dialog.close()}>Close</Button>
    </div>
  {:else if localCsv}
    <h2>{localCsv.name}</h2>
    {#if localCsv.text.length > previewBytes}<p>
        Showing the first 128 KiB.
      </p>{/if}
    <pre data-testid="text-artifact-content">{localCsv.text.slice(
        0,
        previewBytes
      )}</pre>
    <div class="actions">
      <a href={mediaUrl} download={localCsv.name}>Download</a>
      <Button onclick={() => dialog.close()}>Close</Button>
    </div>
  {:else if file}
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
    {#if mediaUrl && file.kind === 'image'}
      <img
        src={mediaUrl}
        alt={file.artifact.name}
        onerror={() => {
          error = 'Could not display this image.'
        }}
      />
    {:else if mediaUrl && file.kind === 'video'}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video
        src={mediaUrl}
        aria-label={file.artifact.name}
        controls
        playsinline
        preload="metadata"
        onerror={() => {
          error = 'Could not play this MP4 preview.'
        }}
      ></video>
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
  img,
  video {
    display: block;
    width: 100%;
    max-height: 65vh;
    margin-bottom: 0.75rem;
    object-fit: contain;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
</style>
