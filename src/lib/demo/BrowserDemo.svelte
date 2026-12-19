<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { SvelteURL, SvelteURLSearchParams } from 'svelte/reactivity'
  import { useSvelteFlow } from '@xyflow/svelte'
  import { importGraphFromProtocol } from '../graph/graphParser'
  import { getAvailableNodes } from '../stores/registryStore.svelte'
  import { workflowService } from '../stores/workflowService.svelte'
  import type { Network } from '../types/nodeTypes'
  import { browserMock, localPython } from './browserTransport'

  let { visible }: { visible: boolean } = $props()

  const { fitView } = useSvelteFlow()
  let python = $state(false)
  let switching = $state(false)
  let token = $state('')
  let message = $state('')

  async function switchBackend(usePython: boolean) {
    if (switching) return
    switching = true
    message = ''
    try {
      const { exchange, example } = usePython
        ? localPython(token.trim())
        : browserMock()
      await workflowService.useBrowserBackend(exchange)
      python = usePython
      if (usePython) token = ''
      const available = getAvailableNodes()
      if (
        Object.values(example.workflow.nodes).some(
          (node) => !available.some(({ type }) => type === node.type)
        )
      ) {
        message =
          'Connected. The selected profile does not provide the demo nodes.'
        return
      }
      await importGraphFromProtocol(
        workflowService.openDocument(example) as Network
      )
      await tick()
      await fitView({ maxZoom: 1 })
    } catch (error) {
      message = error instanceof Error ? error.message : String(error)
    } finally {
      switching = false
    }
  }

  onMount(() => {
    const url = new SvelteURL(window.location.href)
    const fragment = new SvelteURLSearchParams(url.hash.slice(1))
    if (fragment.has('coral-demo-token')) {
      token = fragment.get('coral-demo-token') ?? ''
      fragment.delete('coral-demo-token')
      url.hash = fragment.toString()
      window.history.replaceState(window.history.state, '', url)
    }
    void switchBackend(false)
  })
</script>

{#if visible}
  <section aria-label="Browser demo backend">
    <strong
      >{python ? 'Local Python' : 'Browser mock · synthetic results'}</strong
    >
    {#if python}
      <button disabled={switching} onclick={() => switchBackend(false)}>
        Switch to mock
      </button>
    {:else}
      <form
        onsubmit={(event) => {
          event.preventDefault()
          void switchBackend(true)
        }}
      >
        <label for="demo-token">Local Python session token</label>
        <input
          id="demo-token"
          type="password"
          autocomplete="off"
          bind:value={token}
          required
        />
        <button disabled={switching || !token.trim()}>Connect to Python</button>
      </form>
    {/if}
    <small>Switching replaces the graph and clears the run list.</small>
    {#if switching || message}
      <small role="status"
        >{switching ? 'Loading backend registry…' : message}</small
      >
    {/if}
  </section>
{/if}

<style>
  section {
    display: grid;
    box-sizing: border-box;
    gap: 0.4rem;
    width: 100%;
    min-width: 0;
    padding: 0.75rem;
    background: var(--background-color-secondary);
    border: 1px solid grey;
    border-radius: 0.5rem;
  }

  form {
    display: grid;
    gap: 0.35rem;
  }

  input {
    min-width: 0;
  }
</style>
