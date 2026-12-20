<script lang="ts">
  let { width, height }: { width: string; height: string } = $props()
</script>

<!-- Three nodes joined by edges -->
<svg
  {width}
  {height}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.5"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  xmlns="http://www.w3.org/2000/svg"
>
  <rect x="2.5" y="3.5" width="6" height="5" rx="1.2" />
  <rect x="2.5" y="15.5" width="6" height="5" rx="1.2" />
  <rect x="15.5" y="9.5" width="6" height="5" rx="1.2" />
  <path d="M8.5 6h2.5a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h0.5" />
  <path d="M8.5 18h2.5a2 2 0 0 0 2-2v-2a2 2 0 0 1 2-2" />
</svg>
