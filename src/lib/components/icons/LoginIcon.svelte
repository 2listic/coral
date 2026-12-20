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
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  xmlns="http://www.w3.org/2000/svg"
>
  <circle cx="12" cy="8" r="4" />
  <path d="M4.5 20.5v-1a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5v1" />
</svg>
