import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  optimizeDeps: {
    entries: ['index.html'],
    exclude: ['@xyflow/svelte', '@xyflow/system'],
  },
  build: {
    outDir: 'dist',
  },
  plugins: [
    svelte(),
    {
      name: 'coral-renderer-policy',
      apply: 'build',
      transformIndexHtml() {
        // Ajv compiles backend-provided schemas at runtime. The graph and
        // dashboard set inline layout styles. Never allow inline scripts.
        const policy = [
          "default-src 'none'",
          "script-src 'self' 'unsafe-eval'",
          "script-src-attr 'none'",
          "style-src 'self' 'unsafe-inline'",
          "font-src 'self' data:",
          "img-src 'self' data: blob:",
          "media-src 'self' blob: data:",
          "connect-src 'self' http: https: blob:",
          "base-uri 'none'",
          "form-action 'none'",
          "object-src 'none'",
          "frame-src 'none'",
        ].join('; ')
        return [
          {
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
            injectTo: 'head-prepend',
          },
        ]
      },
    },
  ],
})
