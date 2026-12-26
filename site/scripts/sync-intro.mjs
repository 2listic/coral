import { readFileSync, writeFileSync } from 'node:fs'

const chapter = new URL(
  '../src/content/docs/manual/what-is-coral.md',
  import.meta.url
)
const readme = new URL('../../README.md', import.meta.url)
const source = readFileSync(chapter, 'utf8')
const sections = [
  ...source.matchAll(/<!-- readme -->\n([\s\S]*?)\n<!-- \/readme -->/g),
]
if (
  !sections.length ||
  source.match(/<!-- \/?readme -->/g).length !== 2 * sections.length
)
  throw new Error('Check the README excerpt markers in what-is-coral.md.')

const excerpt = sections
  .map(([, text]) => text)
  .join('\n\n')
  .replaceAll('](../../../assets/', '](site/src/assets/')
  .replaceAll('](/manual/', '](https://2listic.github.io/coral/manual/')
const current = readFileSync(readme, 'utf8')
const region = /<!-- coral-intro:start -->[\s\S]*?<!-- coral-intro:end -->/
if (!region.test(current))
  throw new Error('Missing introduction markers in README.md.')
const updated = current.replace(region, () =>
  [
    '<!-- coral-intro:start -->',
    '<!-- Generated from what-is-coral.md by node site/scripts/sync-intro.mjs -->',
    '',
    excerpt,
    '',
    '<!-- coral-intro:end -->',
  ].join('\n')
)
if (process.argv.includes('--check')) {
  if (updated !== current)
    throw new Error('Update README.md with node site/scripts/sync-intro.mjs')
} else {
  writeFileSync(readme, updated)
}
