<script lang="ts">
  import { onMount } from 'svelte'
  import type { DesktopMcpStatus } from '../types/frontendSettings'
  import Button from './layout/Button.svelte'

  let status = $state<DesktopMcpStatus>()
  let error = $state('')
  let copied = $state(false)

  onMount(() => {
    const bridge = window.electron?.frontendSettings
    if (!bridge?.mcpStatus) return
    let live = true
    let pending = false
    const refresh = async () => {
      if (pending) return
      pending = true
      try {
        const next = await bridge.mcpStatus()
        if (live) {
          if (
            next.platform !== status?.platform ||
            next.backend.url !== status?.backend.url
          )
            copied = false
          status = next
        }
      } catch (cause) {
        if (live) error = cause instanceof Error ? cause.message : String(cause)
      } finally {
        pending = false
      }
    }
    void refresh()
    const timer = setInterval(refresh, 500)
    return () => {
      live = false
      clearInterval(timer)
    }
  })

  async function copy() {
    copied = false
    error = ''
    try {
      await window.electron.frontendSettings.copyMcpConfiguration()
      copied = true
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    }
  }
</script>

{#if status}
  <section aria-label="MCP connection" class="mcp-connection">
    <h3>MCP connection</h3>
    {#if status.error}
      <p role="alert">{status.error}</p>
    {:else if status.platform}
      <p>Platform MCP <code>{status.platform}</code></p>
      {#if status.backend.state === 'ready'}
        <p>Backend MCP <code>{status.backend.url}</code></p>
      {:else if status.backend.state === 'searching'}
        <p role="status">Looking for the backend MCP server…</p>
      {:else if status.backend.state === 'error'}
        <p role="alert">
          Backend MCP could not start. {status.backend.message}
        </p>
      {:else if status.backend.state === 'unavailable'}
        <p>{status.backend.message}.</p>
      {/if}
      <Button onclick={copy}>Copy Codex configuration</Button>
      <p>Paste into Codex’s <code>config.toml</code> to connect locally.</p>
      {#if copied}<p role="status">Configuration copied.</p>{/if}
    {:else}
      <p>Enable MCP servers and save to start the local connection.</p>
    {/if}
    {#if error}<p role="alert">{error}</p>{/if}
  </section>
{/if}

<style>
  /* The same card as the settings fields in ParametersView. */
  .mcp-connection {
    margin: 1rem 0 0;
    padding: 0.75rem 1rem;
    border-radius: 8px;
    background: var(--surface-color);
    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.1);
  }
  h3 {
    margin: 0.25rem 0 0.5rem;
    font-size: 1rem;
  }
  p {
    margin: 0.4rem 0;
  }
  code {
    overflow-wrap: anywhere;
  }
</style>
