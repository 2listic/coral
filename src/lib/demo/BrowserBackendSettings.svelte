<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { SvelteURL, SvelteURLSearchParams } from 'svelte/reactivity'
  import { useSvelteFlow } from '@xyflow/svelte'
  import Button from '../components/layout/Button.svelte'
  import Modal, { getModal } from '../components/layout/Modal.svelte'
  import { importGraphFromProtocol } from '../graph/graphParser'
  import { getAvailableNodes } from '../stores/registryStore.svelte'
  import { workflowService } from '../stores/workflowService.svelte'
  import type { Network } from '../types/nodeTypes'
  import { browserMock } from './browserMock'
  import {
    browserMockExamples,
    type BrowserMockExample,
  } from './browserMockExamples'
  import {
    defaultLocalPythonPort,
    isLocalPythonPort,
    isLocalBrowser,
    isPagesDemo,
    localPython,
    remotePython,
  } from './browserTransport'

  const modalId = 'settings-modal'
  const { onConfigure }: { onConfigure: () => void } = $props()
  const labels = {
    mock: 'Browser mock (synthetic results)',
    local: 'Local Python',
    remote: 'Remote Python',
  }
  type Backend = keyof typeof labels
  const allowLocal = isLocalBrowser(window.location)
  const allowPairing = isPagesDemo(window.location)
  const { fitView } = useSvelteFlow()
  let pendingHandoff: { token: string; port: number } | undefined
  let active = $state<Backend>('mock')
  let mockExample = $state<BrowserMockExample>('starter')
  let selection = $state<Backend>('mock')
  let activeEndpoint = ''
  let activeLocalPort = defaultLocalPythonPort
  let endpoint = $state('')
  let port = $state<number | undefined>()
  let token = $state('')
  let pairing = $state(false)
  let busy = $state(true)
  let error = $state('')

  export function open() {
    if (busy) return
    selection = active === 'local' && !allowLocal ? 'mock' : active
    endpoint = activeEndpoint
    port =
      activeLocalPort === defaultLocalPythonPort ? undefined : activeLocalPort
    error = ''
    getModal(modalId)?.open()
  }

  async function activate(
    backend: Backend,
    {
      address = '',
      credential = '',
      pagesPairing = false,
      demo = mockExample,
    } = {}
  ) {
    const { exchange, example } =
      backend === 'remote'
        ? remotePython(address, credential)
        : backend === 'local'
          ? localPython(
              credential,
              port ?? defaultLocalPythonPort,
              pagesPairing
            )
          : browserMock(demo)
    await workflowService.useBrowserBackend(exchange)
    active = backend
    if (backend === 'mock') mockExample = demo
    activeEndpoint = backend === 'remote' ? address : ''
    if (backend === 'local') activeLocalPort = port ?? defaultLocalPythonPort
    const available = getAvailableNodes()
    if (
      backend === 'mock' ||
      Object.values(example.workflow.nodes).every(
        (node) =>
          node &&
          typeof node === 'object' &&
          'type' in node &&
          available.some(({ type }) => type === node.type)
      )
    ) {
      await importGraphFromProtocol(
        workflowService.openDocument(example) as Network
      )
      await tick()
      await fitView({ maxZoom: 1 })
    }
  }

  export async function loadExample(demo: BrowserMockExample) {
    if (busy) return
    busy = true
    try {
      await activate('mock', { demo })
    } finally {
      busy = false
      openHandoff()
    }
  }

  async function apply() {
    const backend = pairing ? 'local' : selection
    const credential = token.trim()
    if (busy || (backend !== 'mock' && !credential)) return
    busy = true
    error = ''
    try {
      await activate(backend, {
        address: endpoint.trim(),
        credential,
        pagesPairing: pairing,
      })
      getModal(modalId)?.close()
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    } finally {
      busy = false
      openHandoff()
    }
  }

  function clearTokens() {
    token = ''
    pairing = false
  }

  function startPairing(credential = '') {
    pairing = true
    token = credential
    error = ''
  }

  function configure() {
    getModal(modalId)?.close()
    onConfigure()
  }

  function readHandoff() {
    const url = new SvelteURL(window.location.href)
    const fragment = new SvelteURLSearchParams(url.hash.slice(1))
    const tokens = fragment.getAll('coral-demo-token')
    const ports = fragment.getAll('coral-demo-port')
    if (tokens.length || ports.length) {
      fragment.delete('coral-demo-token')
      fragment.delete('coral-demo-port')
      url.hash = fragment.toString()
      window.history.replaceState(window.history.state, '', url)
    }
    const handoff = tokens.length === 1 ? tokens[0].trim() : ''
    const handoffPort =
      ports.length === 0
        ? defaultLocalPythonPort
        : ports.length === 1 && /^\d{1,5}$/.test(ports[0])
          ? Number(ports[0])
          : NaN
    if (
      handoff &&
      isLocalPythonPort(handoffPort) &&
      (allowLocal || allowPairing)
    )
      pendingHandoff = { token: handoff, port: handoffPort }
    if (!busy) openHandoff()
  }

  function openHandoff() {
    if (!pendingHandoff) return
    port = pendingHandoff.port
    if (allowLocal) {
      selection = 'local'
      token = pendingHandoff.token
    } else {
      startPairing(pendingHandoff.token)
    }
    pendingHandoff = undefined
    getModal(modalId)?.open()
  }

  onMount(() => {
    readHandoff()
    window.addEventListener('hashchange', readHandoff)
    void activate('mock')
      .catch((cause) => {
        error = cause instanceof Error ? cause.message : String(cause)
      })
      .finally(() => {
        busy = false
        openHandoff()
      })
    return () => window.removeEventListener('hashchange', readHandoff)
  })
</script>

<Modal
  id={modalId}
  closeOnBackdrop={!busy}
  beforeClose={() => !busy}
  onClose={clearTokens}
>
  <form
    onsubmit={(event) => {
      event.preventDefault()
      void apply()
    }}
  >
    <h2>Backend Settings</h2>
    <p>
      {active === 'mock' && mockExample === 'immersx'
        ? browserMockExamples.immersx
        : labels[active]} is active.
    </p>
    {#if pairing}
      <p>Your browser may ask for permission to access loopback.</p>
    {:else}
      <label for="browser-backend">Backend</label>
      <select
        id="browser-backend"
        bind:value={selection}
        onchange={() => (token = '')}
        disabled={busy}
      >
        <option value="mock">{labels.mock}</option>
        {#if allowLocal}
          <option value="local">{labels.local}</option>
        {/if}
        <option value="remote">{labels.remote}</option>
      </select>
      {#if selection === 'remote'}
        <label for="browser-backend-endpoint">HTTPS exchange URL</label>
        <input
          id="browser-backend-endpoint"
          type="url"
          required
          bind:value={endpoint}
          oninput={() => (token = '')}
          disabled={busy}
        />
      {/if}
    {/if}
    {#if pairing || selection === 'local'}
      <label for="browser-backend-port">Port on 127.0.0.1</label>
      <input
        id="browser-backend-port"
        type="number"
        min="1"
        max="65535"
        placeholder={String(defaultLocalPythonPort)}
        bind:value={port}
        oninput={() => (token = '')}
        disabled={busy}
      />
    {/if}
    {#if pairing || selection !== 'mock'}
      <label for="browser-backend-token">Session token</label>
      <input
        id="browser-backend-token"
        type="password"
        autocomplete="off"
        required
        bind:value={token}
        disabled={busy}
      />
    {/if}
    <small>Switching replaces the graph and clears the run list.</small>
    {#if error}<p role="alert">{error}</p>{:else if busy}<p role="status">
        Loading backend registry…
      </p>{/if}
    <div class="actions">
      <Button onclick={() => getModal(modalId)?.close()} disabled={busy}
        >Cancel</Button
      >
      {#if allowPairing && !pairing}
        <Button onclick={() => startPairing()} disabled={busy}
          >Connect local backend</Button
        >
      {/if}
      {#if !pairing && workflowService.operations.includes('configure') && workflowService.getConfiguration()}
        <Button onclick={configure} disabled={busy}
          >Configure executables</Button
        >
      {/if}
      <Button
        type="submit"
        variant="action"
        disabled={busy || ((pairing || selection !== 'mock') && !token.trim())}
      >
        {pairing || selection !== 'mock' ? 'Connect' : 'Use mock'}
      </Button>
    </div>
  </form>
</Modal>

<style>
  form {
    display: grid;
    gap: 0.6rem;
    width: min(26rem, calc(100vw - 4rem));
  }

  h2,
  p {
    margin: 0;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.75rem;
  }
</style>
