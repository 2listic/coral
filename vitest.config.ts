import { defineConfig } from 'vitest/config'
import { svelte } from '@sveltejs/vite-plugin-svelte'

export default defineConfig({
  plugins: [svelte({ hot: false })],
  test: {
    include: [
      'src/**/*.test.{js,ts}',
      'electron/**/*.test.ts',
      'tools/workflow-mcp/src/**/*.test.ts',
      'site/scripts/**/*.test.ts',
    ],
    environment: 'node',
    globals: false,
  },
  resolve: {
    conditions: ['browser'],
  },
})
