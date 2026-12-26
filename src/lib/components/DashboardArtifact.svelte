<script lang="ts">
  import { onMount } from 'svelte'
  import type { ArtifactSource } from '../dashboard/model'
  import type { RunArtifact } from '../types/executionService'
  import { workflowService } from '../stores/workflowService.svelte'
  import { frontendSettingsState } from '../stores/frontendSettings.svelte'
  import { readCsvPlot, type PlotSeries } from '../dashboard/csvPlot'
  import {
    artifactMediaType,
    artifactPreviewKind,
  } from '../dashboard/artifactPreview'
  import DashboardCsvPlot from './DashboardCsvPlot.svelte'
  import Button from './layout/Button.svelte'

  let {
    source,
    player = false,
    localVideo,
    localCsv,
    onopenvideo,
    onopencsv,
    runId,
    active,
    fullWidth = false,
    label,
    mode,
    onopen,
    plot,
  }: {
    player?: boolean
    source?: ArtifactSource
    localVideo?: { directory: string; path: string }
    localCsv?: { directory: string; path: string }
    onopencsv?: (_name: string, _content: string) => void
    onopenvideo?: (_name: string, _content: Blob) => void
    runId: string
    active: boolean
    fullWidth?: boolean
    label?: string
    mode: 'image' | 'video' | 'open' | 'csv'
    plot?: { xColumn: string; yColumns: string[] }
    onopen: (
      _artifact: RunArtifact,
      _runId: string,
      _source: ArtifactSource,
      _cachedMedia?: Blob
    ) => void
  } = $props()

  let root: HTMLDivElement
  let video = $state<HTMLVideoElement>()
  let loop = $state(true)
  let visible = $state(false)
  let pageVisible = $state(true)
  let artifact = $state<RunArtifact>()
  let downloading = $state(false)
  let error = $state('')
  let preparedCsv = $state<string>()
  let media = $state<{ url: string; revision: string; blob: Blob }>()
  let series = $state<{ curves: PlotSeries[]; revision: string }>()
  let mediaUrl: string | undefined
  let revision: string | undefined
  const canList = $derived(workflowService.operations.includes('outputs'))
  const canRead = $derived(workflowService.operations.includes('artifact'))

  const name = $derived(
    label ??
      source?.name ??
      (localVideo ?? localCsv)?.path.split('/').at(-1) ??
      (mode === 'csv' ? 'CSV plot' : 'Video')
  )

  onMount(() => {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    observer.observe(root)
    const updateVisibility = () => {
      pageVisible = !document.hidden
    }
    updateVisibility()
    document.addEventListener('visibilitychange', updateVisibility)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', updateVisibility)
      if (mediaUrl) URL.revokeObjectURL(mediaUrl)
    }
  })

  $effect(() => {
    if (!localVideo || !visible || !pageVisible) return
    const { directory, path } = localVideo
    const key = JSON.stringify([directory, path])
    if (revision === key) return
    const controller = new AbortController()
    void window.electron.workflow
      .readDashboardVideo(directory, path)
      .then((bytes) => {
        if (controller.signal.aborted) return
        const blob = new Blob([bytes], { type: 'video/mp4' })
        if (mediaUrl) URL.revokeObjectURL(mediaUrl)
        const url = URL.createObjectURL(blob)
        mediaUrl = url
        revision = key
        media = { url, revision, blob }
        error = ''
      })
      .catch(() => {
        if (!controller.signal.aborted)
          error = 'The prepared MP4 is unavailable.'
      })
    return () => controller.abort()
  })

  $effect(() => {
    if (!localCsv || !plot || !visible || !pageVisible) return
    const { directory, path } = localCsv
    const { xColumn, yColumns } = plot
    const key = JSON.stringify([directory, path, xColumn, yColumns])
    if (revision === key) return
    const controller = new AbortController()
    void window.electron.workflow
      .readDashboardCsv(directory, path)
      .then((text) => {
        if (controller.signal.aborted) return
        const curves = readCsvPlot(text, xColumn, yColumns)
        preparedCsv = text
        revision = key
        series = { curves, revision }
        error = ''
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          error = reason instanceof Error ? reason.message : String(reason)
      })
    return () => controller.abort()
  })

  $effect(() => {
    // A result button can leave the viewport while the writer is running.
    // Wait for the final file list before offering its revision again.
    const finalButton = mode === 'open' && !active
    if (finalButton) artifact = undefined
    if (
      !source ||
      localVideo ||
      localCsv ||
      (!finalButton && !visible) ||
      !pageVisible ||
      !runId ||
      !canList ||
      (mode !== 'open' && !canRead)
    )
      return
    const selection = source
    const id = runId
    const interval = frontendSettingsState.previewRefreshMs
    const running = active
    const kind = mode
    const columns = plot
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>

    async function refresh() {
      try {
        const outputs = await workflowService.outputs(id, true)
        const entry = outputs
          .find(({ key, path }) => {
            const producer = path ?? [key]
            return (
              producer.length === selection.node_path.length &&
              producer.every(
                (part, index) => part === selection.node_path[index]
              )
            )
          })
          ?.files.find((file) => file.name === selection.name)
        if (controller.signal.aborted) return
        artifact = entry
        if (
          kind === 'open' ||
          !entry ||
          ((kind === 'image' || kind === 'video') &&
            artifactPreviewKind(entry) !== kind) ||
          (kind === 'csv' &&
            (!columns || artifactMediaType(entry) !== 'text/csv')) ||
          (entry.artifact_revision && revision === entry.artifact_revision)
        )
          return
        const frame = await workflowService.artifactBytes(
          id,
          selection,
          entry.artifact_revision,
          controller.signal
        )
        if (controller.signal.aborted || revision === frame.revision) return
        const content = new Blob(frame.chunks, {
          type: artifactMediaType(entry),
        })
        if (kind === 'csv' && columns) {
          const csv = await content.text()
          if (controller.signal.aborted) return
          const curves = readCsvPlot(csv, columns.xColumn, columns.yColumns)
          revision = frame.revision
          series = { curves, revision }
          return
        }
        const url = URL.createObjectURL(content)
        try {
          if (kind === 'image') {
            const candidate = new Image()
            candidate.src = url
            await candidate.decode()
          }
          if (controller.signal.aborted) return
          if (mediaUrl) URL.revokeObjectURL(mediaUrl)
          mediaUrl = url
          revision = frame.revision
          media = { url, revision, blob: content }
          error = ''
        } finally {
          if (mediaUrl !== url) URL.revokeObjectURL(url)
        }
      } catch {
        // The next poll can read the replacement. Keep the last complete frame.
      } finally {
        if (running && !controller.signal.aborted)
          timer = setTimeout(refresh, interval)
      }
    }

    void refresh()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  })

  const canPreview = $derived(
    localVideo
      ? Boolean(media)
      : localCsv
        ? preparedCsv !== undefined
        : Boolean(artifact && canRead && artifactPreviewKind(artifact))
  )
  const canOpen = $derived(
    Boolean(
      canPreview ||
        artifact?.viewer_url ||
        (artifact?.view_path &&
          frontendSettingsState.visualizerUrl &&
          [
            'application/vnd.vtk',
            'application/vnd.paraview.state+xml',
          ].includes(artifact.media_type))
    )
  )

  function openPreview() {
    video?.pause()
    if (localVideo && media) {
      onopenvideo?.(localVideo.path.split('/').at(-1) ?? name, media.blob)
      return
    }
    if (localCsv && preparedCsv !== undefined) {
      onopencsv?.(localCsv.path.split('/').at(-1) ?? name, preparedCsv)
      return
    }
    if (!artifact || !source) return
    const cachedMedia =
      media?.revision === artifact.artifact_revision ? media?.blob : undefined
    onopen(artifact, runId, source, cachedMedia)
  }

  async function playVideo() {
    if (!video) return
    try {
      await video.play()
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === 'AbortError'))
        error = 'Could not play this MP4 preview.'
    }
  }

  function toggleLoop() {
    if (!video) return
    loop = !loop
    video.loop = loop
    void playVideo()
  }

  async function access() {
    if (!artifact || !source) return
    if (canOpen) {
      openPreview()
      return
    }
    error = ''
    downloading = true
    try {
      await workflowService.downloadArtifact(
        runId,
        source,
        artifact.artifact_revision
      )
    } catch (reason) {
      error = reason instanceof Error ? reason.message : String(reason)
    } finally {
      downloading = false
    }
  }
</script>

<div class="artifact" bind:this={root}>
  {#if mode === 'image'}
    {#if media}
      <img src={media.url} alt={name} data-revision={media.revision} />
    {:else}
      <p>
        {runId ? 'Waiting for preview…' : 'Start a run to see the preview.'}
      </p>
    {/if}
  {:else if mode === 'video'}
    {#if media}
      <div class="video-preview">
        <video
          bind:this={video}
          src={media.url}
          aria-label={name}
          data-revision={media.revision}
          {loop}
          autoplay
          muted
          playsinline
          preload="metadata"
          onerror={() => {
            error = 'Could not play this MP4 preview.'
          }}
        ></video>
        <div class="playback" role="group" aria-label="Video playback">
          <button
            type="button"
            class="playback-button"
            aria-label={loop ? 'Loop play' : 'Play'}
            aria-pressed={loop}
            aria-keyshortcuts="Shift+Enter"
            title={loop
              ? 'Loop play (double-click to turn off looping)'
              : 'Play (double-click to loop)'}
            onclick={playVideo}
            ondblclick={toggleLoop}
            onkeydown={(event) => {
              if (event.shiftKey && event.key === 'Enter') {
                event.preventDefault()
                toggleLoop()
              }
            }}
          >
            {#if loop}
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path
                  d="m17 2 4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4m14-1v3a2 2 0 0 1-2 2H3"
                />
              </svg>
            {:else}
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            {/if}
          </button>
          <button
            type="button"
            class="playback-button"
            aria-label="Pause"
            title="Pause"
            onclick={() => video?.pause()}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
              <path d="M7 5h4v14H7zm6 0h4v14h-4z" />
            </svg>
          </button>
        </div>
      </div>
      {#if error}<p role="alert">{error}</p>{/if}
    {:else if localVideo}
      {#if error}<p role="alert">{error}</p>{:else}<p>
          Loading prepared video…
        </p>{/if}
    {:else}
      <p>{runId ? 'Waiting for video…' : 'Start a run to see the video.'}</p>
    {/if}
  {:else if mode === 'csv' && plot}
    {#if series}
      <DashboardCsvPlot
        {player}
        series={series.curves}
        revision={series.revision}
        xColumn={plot.xColumn}
        label={name}
      />
    {:else if error}
      <p role="alert">{error}</p>
    {:else if localCsv}
      <p>Loading prepared CSV…</p>
    {:else}
      <p>{runId ? 'Waiting for CSV…' : 'Start a run to see the plot.'}</p>
    {/if}
  {:else}
    <Button
      {fullWidth}
      disabled={!artifact || (!canOpen && !canRead) || downloading}
      title={canPreview ? 'Preview file' : undefined}
      onclick={access}
    >
      {label ?? (canOpen ? 'Open result' : 'Save result')}
    </Button>
    {#if error}<p role="alert">{error}</p>{/if}
  {/if}
  {#if mode !== 'open'}
    <div class="preview-actions">
      <Button size="small" onclick={openPreview} disabled={!canPreview}
        >Preview file</Button
      >
    </div>
  {/if}
</div>

<style>
  .artifact {
    min-height: 2rem;
  }
  img,
  video {
    display: block;
    width: 100%;
    max-height: 30rem;
    object-fit: contain;
    border-radius: 0.35rem;
  }
  .preview-actions {
    margin-top: 0.5rem;
  }
  .video-preview {
    position: relative;
  }
  .playback {
    position: absolute;
    inset: auto 0 0.75rem;
    display: flex;
    justify-content: center;
    gap: 0.4rem;
    opacity: 0;
    pointer-events: none;
  }
  .video-preview:hover .playback,
  .video-preview:focus-within .playback {
    opacity: 1;
    pointer-events: auto;
  }
  @media (hover: none) {
    .playback {
      opacity: 1;
      pointer-events: auto;
    }
  }
  .playback-button {
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    padding: 0;
    border: 1px solid rgb(255 255 255 / 55%);
    border-radius: 50%;
    background: rgb(0 0 0 / 75%);
    color: white;
    cursor: pointer;
  }
  .playback-button:hover,
  .playback-button[aria-pressed='true'] {
    background: #3730a3;
  }
  .playback-button svg {
    width: 1.4rem;
    height: 1.4rem;
  }
</style>
