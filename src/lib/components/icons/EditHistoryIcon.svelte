<script lang="ts">
  let { redo = false }: { redo?: boolean } = $props()
</script>

<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <path
    transform={redo ? 'translate(24) scale(-1 1)' : undefined}
    d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-2"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
</svg>
