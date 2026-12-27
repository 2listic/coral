<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { SvelteURL, SvelteURLSearchParams } from 'svelte/reactivity'
  import { useSvelteFlow } from '@xyflow/svelte'
  import Settings from './SettingsModal.svelte'
  import Button from './layout/Button.svelte'
  import {
    frontendSettingsState,
    validateBrowserSettings,
  } from '../stores/frontendSettings.svelte'
  import type { SettingsDraft } from '../types/settingsFile'
  import type { ParameterTree } from '../types/parameterTypes'
  import type {
    BackendChoice,
    BackendConnection,
  } from '../types/frontendSettings'
  import { importGraphFromProtocol } from '../graph/graphParser'
  import { getAvailableNodes } from '../stores/registryStore.svelte'
  import { workflowService } from '../stores/workflowService.svelte'
  import type { Network } from '../types/nodeTypes'
  import type { browserMock } from '../demo/browserMock'
  import type { BrowserMockExample } from '../demo/browserMockLabels'
  import {
    defaultLocalBackendPort,
    isLocalBackendPort,
    isLocalBrowser,
    isPagesDemo,
    localBackend,
    remoteBackend,
  } from '../demo/browserTransport'
  import { countLinesExample } from '../demo/countLinesExample'

  const desktop = Boolean(window.electron)
  const allowLocal = desktop || isLocalBrowser(window.location)
  const allowPairing = !desktop && isPagesDemo(window.location)
  const { fitView } = useSvelteFlow()
  const labels = {
    command: 'Local command',
    mock: 'Browser mock (synthetic results)',
    local: 'Local HTTP backend',
    remote: 'Remote HTTPS backend',
  }
  const defaultOrigin = 'https://2listic.github.io'
  let settings = $state<ReturnType<typeof Settings>>()
  let active = $state<BackendChoice>({ kind: desktop ? 'command' : 'mock' })
  let selection = $state<BackendChoice['kind']>(desktop ? 'command' : 'mock')
  let mockExample = $state<BrowserMockExample>('sampling')
  let endpoint = $state('')
  let port = $state<number | undefined>()
  let origin = $state(defaultOrigin)
  let token = $state('')
  let pairing = $state(false)
  let pendingHandoff: { token: string; port: number } | undefined
  let loading = $state(true)
  const http = $derived(selection === 'local' || selection === 'remote')
  const switching = $derived(
    active.kind !== selection ||
      (http && Boolean(token.trim())) ||
      (active.kind === 'remote' &&
        (endpoint.trim() !== active.endpoint ||
          origin.trim() !== active.origin)) ||
      (active.kind === 'local' &&
        ((port ?? defaultLocalBackendPort) !== active.port ||
          origin.trim() !== active.origin))
  )

  export async function open(draft?: SettingsDraft) {
    if (loading) return
    token = ''
    selection = active.kind
    pairing = false
    endpoint = active.kind === 'remote' ? active.endpoint : ''
    port = active.kind === 'local' ? active.port : undefined
    origin = 'origin' in active ? active.origin : defaultOrigin
    await settings?.open(draft)
  }

  async function loadGraph(
    example:
      | typeof countLinesExample
      | ReturnType<typeof browserMock>['example']
  ) {
    const available = getAvailableNodes()
    if (
      active.kind === 'mock' ||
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
    const { browserMock } = await import('../demo/browserMock')
    const { exchange, example } = browserMock(demo)
    await workflowService.useBrowserBackend(exchange)
    active = { kind: 'mock' }
    mockExample = demo
    await loadGraph(example)
  }

  async function save(draft: ParameterTree) {
    if (!switching) return frontendSettingsState.save(draft)
    const choice: BackendChoice =
      selection === 'remote'
        ? { kind: selection, endpoint: endpoint.trim(), origin: origin.trim() }
        : selection === 'local'
          ? {
              kind: selection,
              port: port ?? defaultLocalBackendPort,
              origin: origin.trim(),
            }
          : { kind: selection }
    if (desktop) {
      const connection: BackendConnection = http
        ? { ...choice, token: token.trim() }
        : choice
      await frontendSettingsState.save(draft, connection)
    } else {
      validateBrowserSettings(draft)
      if (choice.kind === 'remote' || choice.kind === 'local') {
        const backend =
          choice.kind === 'remote'
            ? remoteBackend(choice.endpoint, token.trim())
            : localBackend(token.trim(), choice.port, allowPairing)
        await workflowService.useBrowserBackend(backend.exchange)
      }
      await frontendSettingsState.save(draft)
    }
    active = choice
    token = ''
    if (choice.kind === 'mock') await loadExample(mockExample)
    else if (
      choice.kind !== 'command' &&
      workflowService.backendId === 'orchestrator'
    )
      await loadGraph(countLinesExample)
  }

  function readHandoff(accept: boolean) {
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
    if (!accept) return
    const handoff = tokens.length === 1 ? tokens[0].trim() : ''
    const handoffPort =
      ports.length === 0
        ? defaultLocalBackendPort
        : ports.length === 1 && /^\d{1,5}$/.test(ports[0])
          ? Number(ports[0])
          : NaN
    if (
      handoff &&
      isLocalBackendPort(handoffPort) &&
      (allowLocal || allowPairing)
    )
      pendingHandoff = { token: handoff, port: handoffPort }
  }

  function openHandoff() {
    if (!pendingHandoff) return
    const handoff = pendingHandoff
    pendingHandoff = undefined
    selection = 'local'
    port = handoff.port
    pairing = allowPairing
    token = handoff.token
    void settings?.open()
  }

  onMount(() => {
    if (desktop) {
      void window.electron.frontendSettings
        .get()
        .then(async (saved) => {
          active = saved.connection ?? { kind: 'command' }
          if (active.kind === 'mock') await loadExample(mockExample)
        })
        .finally(() => {
          loading = false
        })
      return
    }
    readHandoff(true)
    const clearHandoff = () => readHandoff(false)
    window.addEventListener('hashchange', clearHandoff)
    void loadExample(mockExample).finally(() => {
      loading = false
      openHandoff()
    })
    return () => window.removeEventListener('hashchange', clearHandoff)
  })
</script>

<Settings
  bind:this={settings}
  scope="frontend"
  modalId="frontend-settings-modal"
  onSaveFrontend={save}
  {switching}
  hiddenRootEntries={desktop && selection !== 'command'
    ? ['Backend command', 'Backend configuration file']
    : []}
  connecting={switching && http}
  disableSave={switching &&
    http &&
    (!token.trim() || (selection === 'remote' && !endpoint.trim()))}
  onClose={() => {
    token = ''
    pairing = false
  }}
>
  <div class="connection">
    <label for="browser-backend">Backend</label>
    <select
      id="browser-backend"
      bind:value={selection}
      onchange={() => {
        token = ''
        pairing = false
      }}
    >
      {#if desktop}
        <option value="command">{labels.command}</option>
      {/if}
      <option value="mock">{labels.mock}</option>
      {#if allowLocal || pairing || active.kind === 'local'}
        <option value="local">{labels.local}</option>
      {/if}
      <option value="remote">{labels.remote}</option>
    </select>
    {#if allowPairing && !pairing && active.kind !== 'local'}
      <Button
        onclick={() => {
          pairing = true
          selection = 'local'
          token = ''
        }}>Connect local backend</Button
      >
    {/if}
    {#if selection === 'remote'}
      <label for="browser-backend-endpoint">HTTPS exchange URL</label>
      <input
        id="browser-backend-endpoint"
        type="url"
        bind:value={endpoint}
        oninput={() => (token = '')}
      />
    {:else if selection === 'local'}
      <label for="browser-backend-port">Port on 127.0.0.1</label>
      <input
        id="browser-backend-port"
        type="number"
        min="1"
        max="65535"
        placeholder={String(defaultLocalBackendPort)}
        bind:value={port}
        oninput={() => (token = '')}
      />
      {#if allowPairing}<small
          >Connect to http://127.0.0.1:{port ??
            defaultLocalBackendPort}/exchange. Your browser may ask for
          permission to access loopback.</small
        >{/if}
    {/if}
    {#if http}
      {#if desktop}
        <label for="backend-origin">Bridge origin</label>
        <input
          id="backend-origin"
          type="url"
          bind:value={origin}
          oninput={() => (token = '')}
        />
      {/if}
      <label for="browser-backend-token">Session token</label>
      <input
        id="browser-backend-token"
        type="password"
        autocomplete="off"
        bind:value={token}
        placeholder={switching ? '' : 'Leave blank to keep this connection'}
      />
    {/if}
    {#if switching}
      <small>Switching replaces the graph and clears the run list.</small>
    {/if}
  </div>
</Settings>

<style>
  .connection {
    display: grid;
    grid-template-columns: minmax(8rem, 1fr) minmax(0, 2fr);
    gap: 0.6rem;
    align-items: center;
    padding: 0.5rem 0 1rem;
    margin-bottom: 0.5rem;
    border-bottom: 1px solid var(--border-color);
  }
  .connection :global(button),
  small {
    grid-column: 2;
  }
  input,
  select {
    min-width: 0;
  }
</style>
