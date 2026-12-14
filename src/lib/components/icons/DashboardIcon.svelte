<script lang="ts">
  let { width, height }: { width: string; height: string } = $props()
</script>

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
  <rect x="2.5" y="3.5" width="19" height="17" rx="2" />
  <path d="M2.5 8h19M9 8v12.5M11.5 16l2.5-2.5 2 1.5 2.5-3" />
</svg>
