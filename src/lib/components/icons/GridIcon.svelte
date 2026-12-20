<script lang="ts">
  let { width, height } = $props()
</script>

<!-- stroke="currentColor" inherits the CSS `color` property, so the icon adapts to the theme -->
<svg
  {width}
  {height}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.5"
  stroke-linejoin="round"
  aria-hidden="true"
  xmlns="http://www.w3.org/2000/svg"
>
  <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
  <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
  <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
  <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
</svg>
