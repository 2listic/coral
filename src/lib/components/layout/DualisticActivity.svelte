<script lang="ts">
  import dualisticMark from '../../../assets/dualistic-mark.svg'
  import { frontendSettingsState } from '../../stores/frontendSettings.svelte'

  let { size = '1rem' }: { size?: string } = $props()
</script>

<img
  src={dualisticMark}
  alt=""
  aria-hidden="true"
  class:spin={frontendSettingsState.activityAnimation === 'spin'}
  class:pulse={frontendSettingsState.activityAnimation === 'pulse'}
  style:--activity-size={size}
/>

<style>
  img {
    display: block;
    inline-size: var(--activity-size);
    block-size: var(--activity-size);
    object-fit: contain;
  }

  .pulse {
    animation: pulse 1.4s ease-in-out infinite;
  }

  .spin {
    animation: spin 1.4s linear infinite;
  }

  @keyframes pulse {
    50% {
      transform: scale(0.7);
      opacity: 0.5;
    }
  }

  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    img.pulse,
    img.spin {
      animation: none;
    }
  }
</style>
