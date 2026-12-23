import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const [baseline, current, report] = process.argv.slice(2)
if (!baseline || !current || !report)
  throw new Error(
    'Provide baseline and current media directories and the output HTML path.'
  )

const load = (directory) =>
  readFile(path.join(directory, 'manifest.json'), 'utf8').then(JSON.parse)
const [before, after] = await Promise.all([load(baseline), load(current)])
const ids = [
  ...new Set([...Object.keys(before.figures), ...Object.keys(after.figures)]),
].sort()
const escape = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]
  )
const figure = async (directory, manifest, id, label) => {
  const name = manifest.figures[id]?.file
  if (!name)
    return `<figure><figcaption>${label} · No capture</figcaption></figure>`
  if (!/^[a-z0-9-]+\.png$/.test(name))
    throw new Error(`Invalid image filename: ${name}`)
  const png = await readFile(path.join(directory, name))
  return `<figure><img alt="${label} · ${escape(id)}" src="data:image/png;base64,${png.toString('base64')}"><figcaption>${label} · ${escape(manifest.revision.slice(0, 12))}</figcaption></figure>`
}
const sections = await Promise.all(
  ids.map(async (id) => {
    const previous = before.figures[id]
    const next = after.figures[id]
    if (previous?.sha256 === next?.sha256) return ''
    return `<section><h2>${escape(id)}</h2><div>${await figure(baseline, before, id, 'Before')}${await figure(current, after, id, 'After')}</div></section>`
  })
)
await writeFile(
  report,
  `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Coral manual figure review</title>
<style>
body{font:16px/1.45 system-ui,sans-serif;max-width:1280px;margin:2rem auto;padding:0 1.3rem;color:#153039}
section div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}
figure{margin:0;border-top:1px solid #bec9cd;padding-top:.7rem}
img{display:block;max-width:100%;height:auto;border:1px solid #cdd7dc}
figcaption{font-size:.875em;margin-top:.35rem}
</style>
<h1>Coral manual figure review</h1>
<p>Byte-identical images are omitted.</p>
${sections.join('') || '<p>All registered images match the baseline.</p>'}
</html>`
)
