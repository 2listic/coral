import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'
import { unified } from '@astrojs/markdown-remark'
import { linkFromGuide, syncGuides } from './scripts/guides.mjs'

import { manualFigures } from './scripts/manual-figures.mjs'
import { base, preview } from './scripts/site-base.mjs'
import manual from './src/data/manual.json' with { type: 'json' }

const github = 'https://github.com/2listic/coral'

export default defineConfig({
  site: 'https://2listic.github.io',
  base,
  publicDir: '../public',
  trailingSlash: 'always',
  markdown: {
    processor: unified({
      remarkPlugins: [[linkFromGuide, { base }], [manualFigures, { base }]],
    }),
  },
  integrations: [
    syncGuides(),
    starlight({
      title: 'Coral',
      description: 'Build, run, and inspect scientific workflows with Coral.',
      head: preview ? [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }] : [],
      favicon: '/coral-orange.svg',
      social: [{ icon: 'github', label: 'GitHub', href: github }],
      customCss: ['@fontsource-variable/space-grotesk', './src/styles/site.css', './src/styles/manual.css'],
      components: {
        SiteTitle: './src/components/SiteTitle.astro',
        Footer: './src/components/SiteFooter.astro',
        Hero: './src/components/Hero.astro',
      },
      pagination: false,
      sidebar: [
        {
          label: 'Coral',
          items: [
            { label: 'Overview', slug: 'platform' },
            { label: 'Installation', slug: 'platform/installation' },
            { label: 'Video tutorials', slug: 'platform/tutorials' },
            {
              label: 'Run guides',
              items: [
                { label: 'Workflow service in the desktop', slug: 'platform/guides/workflow-service' },
                { label: 'Workflow dashboard', slug: 'platform/guides/workflow-dashboard' },
                { label: 'Workflow dashboard editor', slug: 'platform/guides/workflow-dashboard-editor' },
                { label: 'coral-cpp locally', slug: 'platform/guides/run-coral-local' },
                { label: 'Executable locally', slug: 'platform/guides/run-executable-local' },
                { label: 'Docker with SSH and Slurm', slug: 'platform/guides/run-coral-docker' },
                { label: 'Set up a remote host', slug: 'platform/guides/remote-setup' },
                { label: 'Executable over SSH', slug: 'platform/guides/run-executable-remote' },
                { label: 'ImmersX tutorial stack', slug: 'platform/guides/tutorial-stack' },
                { label: 'Pipelines', slug: 'platform/guides/pipelines' },
                { label: 'Parameter files', slug: 'platform/guides/parameter-files' },
                { label: 'Mesh and ParaView scene', slug: 'platform/guides/python-mesh-scene' },
                { label: 'Reduced circulation example', slug: 'platform/guides/circulation-example' },
              ],
            },
            {
              label: 'Reference',
              collapsed: true,
              items: [
                { label: 'Workflow contract v1', slug: 'platform/reference/workflow-contract' },
                { label: 'Workflow MCP reference', slug: 'platform/reference/workflow-mcp' },
                { label: 'Schemas and examples', slug: 'platform/reference/schemas' },
                { label: 'JavaScript protocol mock', slug: 'platform/reference/protocol-mock' },
                { label: 'Backend integration', slug: 'platform/reference/backend-integration' },
                { label: 'Python orchestrator', slug: 'platform/reference/python-orchestrator' },
                { label: 'Overloaded nodes', slug: 'platform/reference/unified-node' },
              ],
            },
            { label: 'Changelog', slug: 'platform/releases/changelog' },
          ],
        },
        {
          label: 'Components',
          items: [
            { label: 'Overview', slug: 'components' },
            { label: 'coral-cpp', slug: 'components/coral' },
            { label: 'coral-python', slug: 'components/coral-python' },
            { label: 'Coral Visualizer', slug: 'components/coral-visualizer' },
            { label: 'Coral Remote Server', slug: 'components/coral-remote-server' },
          ],
        },
        {
          label: 'Developers & contributors',
          items: [
            { label: 'Overview', slug: 'developers' },
            { label: 'Action catalog fixtures', slug: 'developers/action-catalog-fixtures' },
            { label: 'Development guide', slug: 'platform/development' },
            { label: 'Create a video tutorial', slug: 'developers/video-tutorials' },
            { label: 'Maintain the user manual', slug: 'developers/manual' },
          ],
        },
        {
          label: 'User manual',
          items: [
            { slug: 'manual' },
            { slug: 'manual/downloads' },
            ...manual.sections.filter(({ id }) => id !== 'start').map(({ label, chapters }) => ({
              label,
              collapsed: true,
              items: chapters.map((slug) => ({ slug })),
            })),
          ],
        },
        { label: 'About', slug: 'about' },
      ],
    }),
  ],
})
