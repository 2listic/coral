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
  <path
    d="M12 6.5C10 5 7 4.5 3 4.5V18C7 18 10 18.5 12 20C14 18.5 17 18 21 18V4.5C17 4.5 14 5 12 6.5Z"
  />
  <path d="M12 6.5V20" />
</svg>
