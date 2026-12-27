import { execFileSync } from 'node:child_process'
import { mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderMermaidSVG } from 'beautiful-mermaid'
import { visit } from 'unist-util-visit'

const repository = fileURLToPath(new URL('../../', import.meta.url))
const content = path.join(repository, 'site/src/content/docs')
const github = 'https://github.com/2listic/coral'
const revision = execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: repository,
  encoding: 'utf8',
}).trim()
const movingSource = /^https:\/\/github\.com\/2listic\/coral\/(blob|tree|raw)\/main\//

const guides = new Map([
  ['backends/node/examples/fourc/README.md', 'platform/guides/fourc-solid'],
  ['backends/node/examples/lethe/README.md', 'platform/guides/lethe-cavity'],
  ['backends/node/examples/poisson/README.md', 'platform/guides/poisson-lab'],
  ['docs/run-coral-local.md', 'platform/guides/run-coral-local'],
  ['docs/run-executable-local.md', 'platform/guides/run-executable-local'],
  ['docs/run-coral-docker.md', 'platform/guides/run-coral-docker'],
  ['docs/remote-setup.md', 'platform/guides/remote-setup'],
  ['docs/run-executable-remote.md', 'platform/guides/run-executable-remote'],
  ['docs/run-dealiix-tutorial-stack.md', 'platform/guides/tutorial-stack'],
  ['docs/run-pipelines.md', 'platform/guides/pipelines'],
  ['docs/parameter-files-in-runs.md', 'platform/guides/parameter-files'],
  ['docs/workflow-service.md', 'platform/guides/workflow-service'],
  ['docs/workflow-dashboard.md', 'platform/guides/workflow-dashboard'],
  ['docs/workflow-dashboard-gridstack.md', 'platform/guides/workflow-dashboard-editor'],
  ['backends/python/examples/mesh_scene/README.md', 'platform/guides/python-mesh-scene'],
  ['backends/python/examples/circulation/README.md', 'platform/guides/circulation-example'],
  ['docs/backend-integration.md', 'platform/reference/backend-integration'],
  ['backends/python/README.md', 'platform/reference/python-orchestrator'],
  ['schemas/workflow-contract-v1.md', 'platform/reference/workflow-contract'],
  ['tools/workflow-mcp/README.md', 'platform/reference/workflow-mcp'],
  ['schemas/README.md', 'platform/reference/schemas'],
  ['docs/developer/unified-node.md', 'platform/reference/unified-node'],
  ['backends/mock/README.md', 'platform/reference/protocol-mock'],
  ['CHANGELOG.md', 'platform/releases/changelog'],
])
const sources = new Map(
  [...guides].map(([source, route]) => [path.join(content, route + '.md'), source]),
)

// GitHub renders Mermaid and the text diagrams. The site uses static SVG
// and Playwright figures, with no browser-side diagram renderer or web fonts.
function guideMarkdown(source) {
  return source
    .replaceAll('\r\n', '\n')
    .replace(/^<!-- github-only -->\n[\s\S]*?^<!-- \/github-only -->$/gm, '')
    .replace(
      /^<!-- figure: ([a-z0-9-]+) \| (.+?) -->$/gm,
      (_, id, caption) => `![${caption}](snapshot:${id})`,
    )
    .replace(/^<!-- diagram: (.+?) -->\n```mermaid\n([\s\S]+?)\n```$/gm, (_, alt, code) => {
      const svg = renderMermaidSVG(code, { font: 'Arial' }).replace(/@import url\([^)]+\);/g, '')
      return `![${alt}](data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')})`
    })
}

export function syncGuides() {
  return {
    name: 'platform-guides',
    hooks: {
      'astro:config:setup': async () => {
        for (const [destination, source] of sources) {
          const markdown = guideMarkdown(await readFile(path.join(repository, source), 'utf8'))
          const heading = markdown.match(/^# (.+)\r?\n/)
          if (!heading) throw new Error(`Expected a top-level heading in ${source}`)
          const page = [
            '---',
            `title: ${JSON.stringify(heading[1])}`,
            '---',
            '',
            markdown.slice(heading[0].length).trimStart(),
          ].join('\n')
          await mkdir(path.dirname(destination), { recursive: true })
          await writeFile(destination, page)
        }

        // Retire pages removed from the documentation map.
        for (const directory of ['platform/guides', 'platform/reference', 'platform/releases']) {
          const folder = path.join(content, directory)
          for (const name of await readdir(folder)) {
            const file = path.join(folder, name)
            if (name.endsWith('.md') && !sources.has(file)) await unlink(file)
          }
        }
      },
    },
  }
}

export function linkFromGuide({ base }) {
  return async (tree, file) => {
    const source = file.path && sources.get(path.resolve(file.path))

    const repositoryLinks = new Map()
    visit(tree, ['link', 'definition', 'image'], (node) => {
      node.url = node.url.replace(movingSource, `${github}/$1/${revision}/`)
      if (!source) return
      node.url = node.url.replace('https://2listic.github.io/coral/platform/tutorials/', `${base}/platform/tutorials/`)
      if (/^(?:[a-z][a-z\d+.-]*:|\/|[?#])/i.test(node.url)) return
      const [, destination, suffix] = node.url.match(/^([^?#]*)(.*)$/)
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(source), destination))
      // Keep links from repository guides to the manual inside the same Pages preview.
      const manualChapter = target.match(/^site\/src\/content\/docs\/(manual\/.+)\.md$/)
      const route = manualChapter?.[1] ?? guides.get(target)
      if (route) {
        node.url = `${base}/${route}/${suffix}`
      } else {
        const links = repositoryLinks.get(target) ?? []
        links.push({ node, suffix })
        repositoryLinks.set(target, links)
      }
    })

    await Promise.all([...repositoryLinks].map(async ([target, links]) => {
      const entry = await stat(path.join(repository, target)).catch((error) => {
        throw new Error(`Broken repository link in ${source}: ${target}`, { cause: error })
      })
      for (const { node, suffix } of links) {
        if (target.startsWith('public/manual/examples/')) {
          node.url = `${base}/${target.slice('public/'.length)}${suffix}`
          continue
        }
        const view = entry.isDirectory() ? 'tree' : node.type === 'image' ? 'raw' : 'blob'
        node.url = `${github}/${view}/${revision}/${target}${suffix}`
      }
    }))
  }
}
