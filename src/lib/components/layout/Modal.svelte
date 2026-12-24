<script module lang="ts">
  /**
   * @fileoverview Modal component registry and public API helpers (Svelte 5).
   *
   * This component registers each modal instance by a unique `id` so it can be
   * controlled imperatively from elsewhere in your app via `getModal(id)`.
   * Original example here: https://svelte.dev/playground/b95ce66b0ef34064a34afc5c0249f313
   *
   * Usage example:
   *   import Modal, { getModal } from '$lib/components/layout/Modal.svelte';
   *
   *   // In a component or module where you want to control the modal:
   *   const modal = getModal('modal-id')
   *   modal?.open()
   *
   *   // In your markup:
   *   // <Modal id="modal-id" closeOnBackdrop=true>
   *   //   <h2>Modal title</h2>
   *   //   <!-- ... -->
   *   // </Modal>
   */

  /** Tracks the DOM element for the modal that is currently on top (last opened). */
  let onTop: HTMLDivElement | null = null

  /** Global in-memory registry of modal APIs keyed by modal `id`. */
  const modals: Record<string, ModalAPI> = {}

  type ModalAPI = {
    /**
     * Open the modal.
     */
    open: () => void
    /**
     * Close the modal.
     */
    close: () => void
    /**
     * Whether the modal is currently visible.
     */
    isVisible: () => boolean
  }

  /**
   * Retrieve the imperative API for a modal by `id`.
   *
   * @param id Unique id used by the modal instance.
   * @returns The modal API if the instance is registered, otherwise `undefined`.
   *
   * @example
   * const modalApi = getModal('modal-id');
   * modalApi?.open();
   */
  export function getModal(id: string): ModalAPI | undefined {
    return modals[id]
  }
</script>

<script lang="ts">
  import { onDestroy } from 'svelte'
  import { fade, scale } from 'svelte/transition'

  /** Root element of this modal instance (bound via `bind:this`). */
  let topDiv = $state<HTMLDivElement>()
  /** Internal reactive visibility state for this instance. */
  let visible = $state(false)
  /** Previous topmost modal root, restored on close. */
  let prevOnTop: HTMLDivElement | null = null

  interface Props {
    /** Unique identifier used to register this modal in the global registry. */
    id: string

    /**
     * Optional renderable content snippet for the modal body.
     * Provide via the `children` prop, or use Svelte 5 snippets/slots as desired.
     */
    children?: import('svelte').Snippet

    /**
     * Whether clicking the backdrop closes the modal.
     * @default true
     */
    closeOnBackdrop?: boolean

    /**
     * Modal width size. Default is width adapts to content.
     * @optional
     */
    size?: 'sm' | 'md' | 'lg'

    /** Confine the backdrop and dialog to the nearest positioned ancestor. */
    withinParent?: boolean

    /**
     * Callback invoked whenever the modal closes (backdrop, X button, ESC, or programmatic).
     * @optional
     */
    onClose?: () => void

    /**
     * Asked before the backdrop, the X button or ESC closes the modal; false keeps it open.
     * Programmatic `close()` does not ask.
     * @optional
     */
    beforeClose?: () => boolean | Promise<boolean>
  }

  /** Destructure props with default values. */
  let {
    id,
    children,
    closeOnBackdrop = true,
    size,
    withinParent = false,
    onClose: onCloseProp,
    beforeClose,
  }: Props = $props()

  function keyPress(ev: KeyboardEvent) {
    // only respond if the current modal is the top one (and pressing ESC)
    if (ev.key === 'Escape' && onTop === topDiv) {
      requestClose()
    }
  }

  async function requestClose() {
    if (beforeClose && !(await beforeClose())) return
    close()
  }

  function open() {
    if (visible) return
    prevOnTop = onTop
    onTop = topDiv ?? null

    window.addEventListener('keydown', keyPress)

    // prevent scrolling of the main window on larger screens
    document.body.style.overflow = 'hidden'

    visible = true
  }

  function close() {
    if (!visible) return

    window.removeEventListener('keydown', keyPress)
    onTop = prevOnTop

    if (onTop === null) document.body.style.overflow = ''

    visible = false
    onCloseProp?.()
  }

  function isVisible() {
    return visible
  }

  /**
   * Backdrop click handler: closes the modal when `closeOnBackdrop` is true.
   */
  function handleBackdropClick() {
    if (closeOnBackdrop) {
      requestClose()
    }
  }

  /**
   * Register this instance in the global registry and expose its API.
   * Wrapped in $effect so the key stays correct if `id` ever changes.
   */
  $effect(() => {
    modals[id] = { open, close, isVisible }
    return () => {
      delete modals[id]
    }
  })

  /**
   * Cleanup on component destroy: detach event listeners.
   */
  onDestroy(() => {
    window.removeEventListener('keydown', keyPress)
  })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
{#if visible}
  <div
    {id}
    class="modal-backdrop"
    class:visible
    class:within-parent={withinParent}
    bind:this={topDiv}
    onclick={handleBackdropClick}
    transition:fade={{ duration: 150 }}
  >
    <!-- A modal declared inside a canvas node stays in the node's DOM: nodrag/nopan/nowheel stop xyflow from dragging, panning or zooming through it. -->
    <div
      class="modal nodrag nopan nowheel {size ?? ''}"
      transition:scale={{ duration: 200, start: 0.95 }}
      onclick={(e) => e.stopPropagation()}
      onwheel={(e) => e.stopPropagation()}
    >
      <svg class="close" onclick={() => requestClose()} viewBox="0 0 12 12">
        <circle cx="6" cy="6" r="6" />
        <line x1="3" y1="3" x2="9" y2="9" />
        <line x1="9" y1="3" x2="3" y2="9" />
      </svg>
      <div class="modal-content">
        {@render children?.()}
      </div>
    </div>
  </div>
{/if}

<style>
  .modal-backdrop {
    /* visibility: hidden; */
    display: none;
    z-index: 9998;
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: #4448;
    align-items: center;
    justify-content: center;
  }

  .modal-backdrop.visible {
    /* visibility: visible !important; */
    display: flex;
  }

  .modal {
    position: relative;
    border-radius: 6px;
    background: var(--background-color-secondary);
    border: 1px solid var(--primary-color);
    /* filter: drop-shadow(1px 1px var(--primary-color)); */
    --modal-padding: 1.5em;
    min-width: 300px;
    overscroll-behavior: contain;
    /* Canvas nodes set user-select: none, which a modal inside a node inherits. */
    user-select: text;
    /*min-height: 50vh; */
  }

  /* The sizes are the width of the contents, without the padding. */
  .modal.sm {
    width: calc(30vw + 2 * var(--modal-padding));
  }

  .modal.md {
    width: calc(50vw + 2 * var(--modal-padding));
  }

  .modal.lg {
    width: calc(80vw + 2 * var(--modal-padding));
  }

  .modal-backdrop.within-parent {
    position: absolute;
  }

  .within-parent .modal {
    box-sizing: border-box;
    min-width: 0;
    max-width: calc(100% - 2rem);
    max-height: calc(100% - 2rem);
    display: flex;
    flex-direction: column;
  }

  .within-parent .modal.lg {
    width: 90%;
  }

  .close {
    position: absolute;
    top: -12px;
    right: -12px;
    width: 24px;
    height: 24px;
    cursor: pointer;
    fill: var(--button-delete-bg);
    transition: transform 0.3s ease;
  }

  .close:hover {
    transform: scale(1.5);
  }

  .close line {
    stroke: #fff;
    stroke-width: 2;
  }

  /* The padding is inside the scrolling box, which would otherwise cut off the
     focus outline of a field at its edge. */
  .modal-content {
    box-sizing: border-box;
    padding: var(--modal-padding);
    max-width: calc(100vw - 20px);
    max-height: calc(100vh - 20px);
    overflow: auto;
  }
</style>
