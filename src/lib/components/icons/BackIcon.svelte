<script lang="ts">
  let { width, height }: { width: string; height: string } = $props()
</script>

<svg {width} {height} viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <path
    d="M20 12H4m0 0 6-6m-6 6 6 6"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
</svg>
