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
  let wrapper: HTMLDivElement | undefined = $state()
  let menu: HTMLDivElement | undefined = $state()
  let offset = $state(0)

  function positionMenu() {
    if (!wrapper || !menu) return
    const { top } = wrapper.getBoundingClientRect()
    // Menus still open next to their button when groups wrap in a short view.
    const bottom = window.innerHeight - 8 - menu.offsetHeight
    offset = Math.max(8, Math.min(top, bottom)) - top
  }

  const toggle = () => {
    if (disabled) return
    isOpen = !isOpen
  }

  const handleClickOutside = (event: MouseEvent) => {
    if (wrapper && !wrapper.contains(event.target as Node)) {
      isOpen = false
    }
  }

  $effect(() => {
    if (!menu || !wrapper || !isOpen) return
    positionMenu()
    const observer = new ResizeObserver(positionMenu)
    observer.observe(menu)
    observer.observe(wrapper)
    window.addEventListener('resize', positionMenu)
    document.addEventListener('click', handleClickOutside, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', positionMenu)
      document.removeEventListener('click', handleClickOutside, true)
    }
  })
</script>

<div class="popover-wrapper" bind:this={wrapper}>
  <EditorActionButton
    {title}
    {icon}
    {disabled}
    onclick={toggle}
    expanded={isOpen}
  />
  {#if isOpen}
    <div
      class="popover"
      role="menu"
      tabindex="-1"
      bind:this={menu}
      style:top={`${offset}px`}
      onclick={(event) => {
        if ((event.target as Element).closest('button')) isOpen = false
      }}
      onkeydown={(event) => {
        if (event.key === 'Escape') {
          isOpen = false
          wrapper?.querySelector('button')?.focus()
        }
      }}
    >
      {@render items()}
    </div>
  {/if}
</div>

<style>
  .popover-wrapper {
    border-radius: inherit;
    position: relative;
  }

  .popover {
    position: absolute;
    left: calc(100% + 4px);
    top: 0;
    box-sizing: border-box;
    max-height: calc(100dvh - 16px);
    overflow: auto;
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
