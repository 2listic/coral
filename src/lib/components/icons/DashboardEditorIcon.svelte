<script lang="ts">
  let { width, height }: { width: string; height: string } = $props()
</script>

<!-- DashboardIcon's frame, with a pencil in place of the chart -->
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
  <path d="M2.5 8h19M9 8v12.5" />
  <path d="M12 18l0.6-2.4 4.2-4.2a1.2 1.2 0 0 1 1.8 1.8l-4.2 4.2L12 18z" />
</svg>
