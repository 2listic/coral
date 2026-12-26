<script lang="ts">
  import { tick, type Snippet } from 'svelte'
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

  function enabledItems() {
    return Array.from(
      menu?.querySelectorAll<HTMLButtonElement>('button:enabled') ?? []
    )
  }

  async function openMenu(last = false) {
    if (disabled) return
    isOpen = true
    await tick()
    if (!isOpen) return
    const target = enabledItems().at(last ? -1 : 0) ?? menu
    target?.focus()
  }

  function handleKey(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const { key } = event
    const arrow = key === 'ArrowDown' || key === 'ArrowUp'
    if (!isOpen && !arrow) return
    if (!arrow && key !== 'Escape' && key !== 'Home' && key !== 'End') return
    event.preventDefault()
    event.stopPropagation()
    if (!isOpen) {
      void openMenu(key === 'ArrowUp')
      return
    }
    if (key === 'Escape') {
      isOpen = false
      wrapper?.querySelector('button')?.focus()
      return
    }
    const buttons = enabledItems()
    if (!buttons.length) return
    const current = buttons.findIndex(
      (button) => button === document.activeElement
    )
    let next = (current + 1) % buttons.length
    if (key === 'Home') next = 0
    if (key === 'End') next = buttons.length - 1
    if (key === 'ArrowUp')
      next = current <= 0 ? buttons.length - 1 : current - 1
    buttons[next].focus()
  }

  const handleOutside = (event: Event) => {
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
    document.addEventListener('click', handleOutside, true)
    document.addEventListener('focusin', handleOutside, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', positionMenu)
      document.removeEventListener('click', handleOutside, true)
      document.removeEventListener('focusin', handleOutside, true)
    }
  })
</script>

<div class="popover-wrapper" bind:this={wrapper}>
  <EditorActionButton
    {title}
    {icon}
    {disabled}
    onclick={() => {
      if (isOpen) isOpen = false
      else void openMenu()
    }}
    onkeydown={handleKey}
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
        if (!(event.target as Element).closest('button')) return
        // Respect actions that already moved focus into a dialog.
        if (event.currentTarget.contains(document.activeElement))
          wrapper?.querySelector('button')?.focus()
        isOpen = false
      }}
      onkeydown={handleKey}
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
