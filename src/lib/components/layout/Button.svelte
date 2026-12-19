<script lang="ts">
  type ButtonVariant = 'default' | 'action' | 'delete'
  type ButtonType = 'button' | 'submit' | 'reset'
  type ButtonSize = 'xsmall' | 'small' | 'medium' | 'large'

  let {
    variant = 'default',
    type = 'button',
    size = 'medium',
    onclick,
    disabled = false,
    fullWidth = false,
    title,
    ariaLabel,
    children,
  }: {
    variant?: ButtonVariant
    type?: ButtonType
    size?: ButtonSize
    onclick?: () => any
    disabled?: boolean
    fullWidth?: boolean
    title?: string
    /** Accessible name when the visible content is shortened, e.g. an icon and a noun. */
    ariaLabel?: string
    children?: () => any
  } = $props()
</script>

<button
  {type}
  class="btn btn-{variant} btn-{size}"
  class:full-width={fullWidth}
  {onclick}
  {disabled}
  {title}
  aria-label={ariaLabel}
>
  {@render children?.()}
</button>

<style>
  .btn {
    cursor: pointer;
    border-radius: 8px;
    font-size: 1rem;
    border: 1px solid;
    transition: all 0.2s ease;
  }

  .btn-xsmall {
    padding: 0.2vh 0.5vh;
    font-size: 0.8rem;
  }

  .btn-small {
    padding: 0.5vh 1vh;
    font-size: 0.8rem;
  }

  .btn-medium {
    padding: 1vh 1.5vh;
    font-size: 1rem;
  }

  .btn-large {
    padding: 1.5vh 2vh;
    font-size: 1.2rem;
  }

  .full-width {
    box-sizing: border-box;
    display: block;
    width: 100%;
    text-align: center;
  }

  .btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-default {
    background-color: var(--secondary-color);
    border-color: var(--ternary-color);
    color: var(--ternary-color);
  }

  .btn-default:hover:not(:disabled) {
    border-color: var(--border-color-hover);
  }

  .btn-action {
    background-color: var(--button-action-bg);
    border-color: var(--button-action-bg);
    color: white;
  }

  .btn-action:hover:not(:disabled) {
    background-color: var(--button-action-hover);
  }

  .btn-delete {
    background-color: var(--button-delete-bg);
    border-color: var(--button-delete-bg);
    color: white;
  }

  .btn-delete:hover:not(:disabled) {
    background-color: var(--button-delete-hover);
  }
</style>
