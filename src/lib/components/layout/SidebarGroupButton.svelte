<script lang="ts">
  import type { Snippet } from 'svelte'
  import EditorActionButton from './EditorActionButton.svelte'

  let {
    title,
    icon,
    items,
    disabled = false,
  }: {
    title: string
    icon: Snippet
    items: Snippet
    disabled?: boolean
  } = $props()

  let isOpen = $state(false)
  let popoverEl: HTMLDivElement | undefined = $state()

  const toggle = () => {
    if (disabled) return
    isOpen = !isOpen
  }

  const handleClickOutside = (event: MouseEvent) => {
    if (popoverEl && !popoverEl.contains(event.target as Node)) {
      isOpen = false
    }
  }

  $effect(() => {
    if (isOpen) {
      document.addEventListener('click', handleClickOutside, true)
      return () =>
        document.removeEventListener('click', handleClickOutside, true)
    }
  })
</script>

<div class="popover-wrapper" bind:this={popoverEl}>
  <EditorActionButton
    {title}
    {icon}
    {disabled}
    onclick={toggle}
    expanded={isOpen}
  />
  {#if isOpen}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div
      class="popover"
      role="menu"
      tabindex="-1"
      onclick={() => (isOpen = false)}
    >
      {@render items()}
    </div>
  {/if}
</div>

<style>
  .popover-wrapper {
    position: relative;
  }

  .popover {
    position: absolute;
    left: calc(100% + 4px);
    top: 0;
    background: var(--primary-color);
    border: 1px solid grey;
    border-radius: 8px;
    padding: 0.4rem;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    z-index: 200;
    min-width: 140px;
    box-shadow: 2px 2px 8px rgba(0, 0, 0, 0.3);
  }
</style>
