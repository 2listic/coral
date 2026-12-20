<script lang="ts">
  let { width, height }: { width: string; height: string } = $props()
</script>

<!-- A cloud with an upward arrow: projects saved on the remote server -->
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
  <path
    d="M8 18.5H6.5a4 4 0 0 1-0.6-7.95A6 6 0 0 1 17.6 9.1a4.5 4.5 0 0 1-0.1 9.4H16"
  />
  <path d="M12 20.5v-8M9 15.5l3-3 3 3" />
</svg>
