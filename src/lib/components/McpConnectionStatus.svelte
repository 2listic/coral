<script lang="ts">
  import { onMount } from 'svelte'
  import type { DesktopMcpStatus } from '../types/frontendSettings'
  import SettingsDisclosure from './SettingsDisclosure.svelte'
  import Button from './layout/Button.svelte'

  let status = $state<DesktopMcpStatus>()
  let refreshError = $state('')
  let copyError = $state('')
  const problem = $derived(refreshError || status?.error || copyError)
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
          if (next.platform !== status?.platform) {
            copied = false
            copyError = ''
          }
          refreshError = ''
          status = next
        }
      } catch (cause) {
        if (live)
          refreshError = cause instanceof Error ? cause.message : String(cause)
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
    copyError = ''
    try {
      await window.electron.frontendSettings.copyMcpConfiguration()
      copied = true
    } catch (cause) {
      copyError = cause instanceof Error ? cause.message : String(cause)
    }
  }
</script>

{#if status || refreshError}
  <section aria-label="MCP connection" class="mcp-connection">
    <SettingsDisclosure title="MCP connection" error={problem}>
      {#if status?.platform && !status.error}
        <p>Coral MCP <code>{status.platform}</code></p>
        <Button onclick={copy}>Copy Codex configuration</Button>
        <p>Paste into Codex’s <code>config.toml</code> to connect locally.</p>
        {#if copied}<p role="status">Configuration copied.</p>{/if}
      {:else if !problem}
        <p>Enable MCP and save to start the local connection.</p>
      {/if}
    </SettingsDisclosure>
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
  p {
    margin: 0.4rem 0;
  }
  code {
    overflow-wrap: anywhere;
  }
</style>
