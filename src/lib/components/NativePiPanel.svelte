<script module lang="ts">
  let visible = $state(false)

  export function openNativePi() {
    visible = true
  }
</script>

<script lang="ts">
  import { onMount, tick } from 'svelte'
  import type { Terminal } from '@xterm/xterm'
  import type { FitAddon } from '@xterm/addon-fit'
  import { linkedWorkflows } from '../stores/linkedWorkflows.svelte'
  import Button from './layout/Button.svelte'

  let dialog = $state<HTMLDialogElement>()
  let surface = $state<HTMLDivElement>()
  let terminal: Terminal | undefined
  let fit: FitAddon | undefined
  let starting = $state(false)
  let running = $state(false)
  let error = $state('')
  let exitCode = $state<number>()
  let cwd = $state('')
  let disposed = false

  const api = window.electron?.nativePi

  function showError(reason: unknown) {
    const message = reason instanceof Error ? reason.message : String(reason)
    if (!disposed)
      error = message.replace(
        /^Error invoking remote method '[^']+': Error: /,
        ''
      )
  }

  onMount(() => {
    if (!api || !surface) return
    const resize = new ResizeObserver(() => {
      if (visible && dialog?.open) fit?.fit()
    })
    resize.observe(surface)
    const unsubscribe = api.subscribe((event) => {
      if (event.kind === 'data') terminal?.write(event.text)
      else {
        running = false
        exitCode = event.code
      }
    })
    return () => {
      disposed = true
      resize.disconnect()
      unsubscribe()
      terminal?.dispose()
      void api.stop().catch(() => {})
    }
  })

  $effect(() => {
    if (!dialog || !api) return
    if (visible && !dialog.open) {
      dialog.showModal()
      void tick().then(() => {
        if (!visible) return
        if (terminal && running) {
          fit?.fit()
          terminal.focus()
        } else if (!terminal && !starting) {
          void start()
        }
      })
    } else if (!visible && dialog.open) {
      dialog.close()
    }
  })

  async function start() {
    if (!api || !surface || starting || running) return
    starting = true
    error = ''
    exitCode = undefined
    cwd = ''
    const directory = linkedWorkflows.directory
    try {
      if (!terminal) {
        const [{ Terminal }, { FitAddon }] = await Promise.all([
          import('@xterm/xterm'),
          import('@xterm/addon-fit'),
          import('@xterm/xterm/css/xterm.css'),
        ])
        if (!visible || disposed) return
        terminal = new Terminal({
          fontSize: 14,
          fontFamily: 'Menlo, Consolas, monospace',
          scrollback: 3000,
          theme: { background: '#171a21', foreground: '#e5e9f1' },
        })
        fit = new FitAddon()
        terminal.loadAddon(fit)
        terminal.open(surface)
        terminal.textarea?.setAttribute('aria-label', 'Pi terminal input')
        terminal.onData((text) => {
          if (running) void api.input(text).catch(showError)
        })
        terminal.onResize((size) => {
          if (running) void api.resize(size).catch(showError)
        })
      }
      if (!visible || disposed) return
      terminal.reset()
      fit?.fit()
      running = true
      const result = await api.start({
        rows: terminal.rows,
        cols: terminal.cols,
        directory,
      })
      if (disposed) return
      cwd = result.cwd
      if (visible) terminal.focus()
    } catch (reason) {
      running = false
      showError(reason)
    } finally {
      starting = false
    }
  }

  async function stop() {
    try {
      await api?.stop()
      running = false
    } catch (reason) {
      showError(reason)
    }
  }
</script>

{#if api}
  <dialog
    class="pi-panel"
    aria-labelledby="native-pi-title"
    bind:this={dialog}
    oncancel={(event) => event.preventDefault()}
  >
    <header>
      <h2 id="native-pi-title">Pi</h2>
      {#if running}
        <Button size="small" onclick={stop}>End session</Button>
      {/if}
      <Button size="small" onclick={() => (visible = false)}>Hide Pi</Button>
    </header>
    {#if cwd}<p class="directory" title={cwd}>{cwd}</p>{/if}
    <div class="terminal" bind:this={surface}></div>
    {#if error}<p role="alert">{error}</p>{/if}
    {#if starting}
      <p role="status">Starting Pi…</p>
    {:else if !running}
      {#if exitCode !== undefined}
        <p role="status">
          {exitCode === 0
            ? 'Pi session ended.'
            : `Pi exited with code ${exitCode}.`}
        </p>
      {/if}
      <div class="actions">
        <Button size="small" variant="action" onclick={start}>Start Pi</Button>
      </div>
    {/if}
  </dialog>
{/if}

<style>
  .pi-panel {
    position: fixed;
    inset: 0 0 0 auto;
    box-sizing: border-box;
    inline-size: min(54rem, 100%);
    max-inline-size: 100%;
    block-size: 100%;
    max-block-size: 100%;
    margin: 0;
    padding: 1rem;
    border: 0;
    border-inline-start: 1px solid var(--border-color);
    background: var(--primary-color);
    color: var(--ternary-color);
  }
  .pi-panel[open] {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .pi-panel::backdrop {
    background: rgb(0 0 0 / 22%);
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  h2 {
    margin: 0 auto 0 0;
    font-size: 1rem;
  }
  p {
    margin: 0;
  }
  .directory {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.8rem;
  }
  .terminal {
    flex: 1;
    min-block-size: 0;
    padding: 0.5rem;
    overflow: hidden;
    border-radius: 0.4rem;
    background: #171a21;
  }
</style>
