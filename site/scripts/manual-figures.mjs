import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { visit } from 'unist-util-visit'

const root = new URL('../../', import.meta.url)
const media = new URL('public/manual-media/', root)
const catalog = JSON.parse(
  readFileSync(new URL('../src/data/manual.json', import.meta.url))
)
const ids = new Set(catalog.snapshots.map(({ id }) => id))
if (
  ids.size !== catalog.snapshots.length ||
  [...ids].some((id) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))
)
  throw new Error('Invalid or duplicate snapshot ID in the manual catalog.')

export function manualFigures({ base }) {
  const strict = process.env.CORAL_REQUIRE_MANUAL_SNAPSHOTS === '1'
  let manifest
  try {
    manifest = JSON.parse(readFileSync(new URL('manifest.json', media)))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  if (strict) {
    const revision = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: fileURLToPath(root),
      encoding: 'utf8',
    }).trim()
    if (manifest?.revision !== revision)
      throw new Error(
        'Capture the manual figures from this checkout before building.'
      )
    for (const id of ids) {
      const figure = manifest.figures[id]
      if (
        !figure ||
        !/^[a-f0-9]{64}$/.test(figure.sha256) ||
        figure.file !== `${id}-${figure.sha256.slice(0, 12)}.png`
      )
        throw new Error(`Missing or invalid manual snapshot: ${id}`)
      const hash = createHash('sha256')
        .update(readFileSync(new URL(figure.file, media)))
        .digest('hex')
      if (hash !== figure.sha256)
        throw new Error(`Snapshot bytes do not match the manifest: ${id}`)
    }
  }

  return (tree, file) => {
    if (file.path?.includes('/content/docs/manual/')) {
      visit(tree, 'table', (table) => {
        table.data ??= {}
        const isToolMatrix = table.children[0]?.children.some(
          (cell) => cell.children[0]?.value === 'Modes'
        )
        table.data.hProperties = {
          ...table.data.hProperties,
          className: isToolMatrix ? 'manual-table tool-matrix' : 'manual-table',
        }
      })
      visit(tree, ['link', 'definition'], (node) => {
        if (node.url.startsWith('/') && !node.url.startsWith('//')) {
          node.url = base + node.url
        } else if (node.url.startsWith('./') || node.url.startsWith('../')) {
          const slug = file.path
            .split('/content/docs/')[1]
            .replace(/(?:\/index)?\.mdx?$/, '')
          node.url = path.posix.join(base, slug, node.url)
        }
      })
    }
    visit(tree, 'image', (image, index, parent) => {
      if (!image.url.startsWith('snapshot:')) return
      const id = image.url.slice('snapshot:'.length)
      if (!ids.has(id))
        throw new Error(`Unknown manual snapshot ${id} in ${file.path}`)
      if (
        parent?.type !== 'paragraph' ||
        parent.children.length !== 1 ||
        !image.alt
      )
        throw new Error(
          `Give ${id} a caption and place it in its own paragraph.`
        )
      const figure = manifest?.figures[id]
      parent.data = {
        hName: 'figure',
        hProperties: { className: 'manual-figure' },
      }
      if (figure) {
        image.url = `${base}/manual-media/${figure.file}`
      } else {
        parent.children[index] = {
          type: 'text',
          value: 'Screenshot available in the manual preview build.',
        }
      }
      parent.children.push({
        type: 'emphasis',
        data: { hName: 'figcaption' },
        children: [{ type: 'text', value: image.alt }],
      })
    })
  }
}
