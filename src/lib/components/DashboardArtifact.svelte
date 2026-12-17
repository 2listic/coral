<script lang="ts">
  import { onMount } from 'svelte'
  import type { ArtifactSource } from '../dashboard/model'
  import { executionVersion, type RunArtifact } from '../types/executionService'
  import { workflowService } from '../stores/workflowService.svelte'
  import { frontendSettingsState } from '../stores/frontendSettings.svelte'
  import { readCsvPlot, type PlotSeries } from '../dashboard/csvPlot'
  import { isTextArtifact } from '../dashboard/artifactPreview'
  import DashboardCsvPlot from './DashboardCsvPlot.svelte'
  import Button from './layout/Button.svelte'

  let {
    source,
    runId,
    active,
    fullWidth = false,
    label,
    mode,
    onopen,
    plot,
  }: {
    source: ArtifactSource
    runId: string
    active: boolean
    fullWidth?: boolean
    label?: string
    mode: 'image' | 'open' | 'csv'
    plot?: { xColumn: string; yColumns: string[] }
    onopen: (
      _artifact: RunArtifact,
      _runId: string,
      _source: ArtifactSource
    ) => void
  } = $props()

  let root: HTMLDivElement
  let visible = $state(false)
  let pageVisible = $state(true)
  let artifact = $state<RunArtifact>()
  let downloading = $state(false)
  let error = $state('')
  let image = $state<{ url: string; revision: string }>()
  let series = $state<{ curves: PlotSeries[]; revision: string }>()
  let imageUrl: string | undefined
  let revision: string | undefined
  const canList = $derived(workflowService.operations.includes('outputs'))
  const canRead = $derived(workflowService.operations.includes('artifact'))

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
      if (imageUrl) URL.revokeObjectURL(imageUrl)
    }
  })

  $effect(() => {
    if (
      !visible ||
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
          (kind === 'image' &&
            !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(
              entry.media_type
            )) ||
          (kind === 'csv' && (!columns || entry.media_type !== 'text/csv')) ||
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
        const content = new Blob(frame.chunks, { type: entry.media_type })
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
          const candidate = new Image()
          candidate.src = url
          await candidate.decode()
          if (controller.signal.aborted) return
          if (imageUrl) URL.revokeObjectURL(imageUrl)
          imageUrl = url
          revision = frame.revision
          image = { url, revision }
        } finally {
          if (imageUrl !== url) URL.revokeObjectURL(url)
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

  const canOpen = $derived(
    Boolean(
      (artifact && canRead && isTextArtifact(artifact)) ||
        artifact?.viewer_url ||
        (artifact?.view_path &&
          frontendSettingsState.visualizerUrl &&
          [
            'application/vnd.vtk',
            'application/vnd.paraview.state+xml',
          ].includes(artifact.media_type))
    )
  )

  async function access() {
    if (!artifact) return
    if (canOpen) {
      onopen(artifact, runId, source)
      return
    }
    error = ''
    downloading = true
    try {
      await window.electron.workflow.downloadArtifact({
        version: executionVersion,
        operation: 'artifact',
        run_id: runId,
        name: source.name,
        node_path: [...source.node_path],
        offset: 0,
        artifact_revision: artifact.artifact_revision,
      })
    } catch (reason) {
      error = reason instanceof Error ? reason.message : String(reason)
    } finally {
      downloading = false
    }
  }
</script>

<div class="artifact" bind:this={root}>
  {#if mode === 'image'}
    {#if image}
      <img
        src={image.url}
        alt={label ?? source.name}
        data-revision={image.revision}
      />
    {:else}
      <p>
        {runId ? 'Waiting for preview…' : 'Start a run to see the preview.'}
      </p>
    {/if}
  {:else if mode === 'csv' && plot}
    {#if series}
      <DashboardCsvPlot
        series={series.curves}
        revision={series.revision}
        xColumn={plot.xColumn}
        label={label ?? source.name}
      />
    {:else}
      <p>{runId ? 'Waiting for CSV…' : 'Start a run to see the plot.'}</p>
    {/if}
  {:else}
    <Button
      {fullWidth}
      disabled={!artifact || (!canOpen && !canRead) || downloading}
      onclick={access}
    >
      {label ?? (canOpen ? 'Open result' : 'Save result')}
    </Button>
    {#if error}<p role="alert">{error}</p>{/if}
  {/if}
</div>

<style>
  .artifact {
    min-height: 2rem;
  }
  img {
    display: block;
    width: 100%;
    max-height: 30rem;
    object-fit: contain;
    border-radius: 0.35rem;
  }
</style>
