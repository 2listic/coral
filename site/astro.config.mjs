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
        { slug: 'manual/what-is-coral' },
        { label: 'Start here', slug: 'manual' },
        { label: 'Scientific computing on a cluster', slug: 'manual/backend/scientific-computing' },
        { label: 'Video tutorials', slug: 'platform/tutorials' },
        { slug: 'manual/downloads' },
        ...manual.sections.filter(({ id }) => id !== 'start').map(({ id, label, chapters }) => ({
          label,
          collapsed: true,
          items: [
            ...(id === 'platform' ? [{ slug: 'platform/installation' }] : []),
            ...chapters.filter((slug) => slug !== 'manual/backend/scientific-computing').map((slug) => ({ slug })),
          ],
        })),
        {
          label: 'Hands-on guides',
          collapsed: true,
          items: [
            'run-executable-local', 'run-coral-local', 'parameter-files', 'pipelines',
            'remote-setup', 'run-executable-remote', 'run-coral-docker', 'tutorial-stack',
            'poisson-lab', 'lethe-cavity', 'fourc-solid', 'python-mesh-scene', 'circulation-example', 'workflow-dashboard',
            'workflow-dashboard-editor', 'workflow-service',
          ].map((guide) => ({ slug: `platform/guides/${guide}` })),
        },
        {
          label: 'Technical reference',
          collapsed: true,
          items: [
            'workflow-contract', 'schemas', 'backend-integration', 'python-orchestrator',
            'workflow-mcp', 'protocol-mock', 'unified-node',
          ].map((reference) => ({ slug: `platform/reference/${reference}` })),
        },
        {
          label: 'Developers & contributors',
          collapsed: true,
          items: [
            { slug: 'developers' },
            { slug: 'platform/development' },
            { slug: 'developers/action-catalog-fixtures' },
            { slug: 'developers/video-tutorials' },
            { slug: 'developers/manual' },
          ],
        },
        { label: 'Changelog', slug: 'platform/releases/changelog' },
        { label: 'About', slug: 'about' },
      ],
    }),
  ],
})
