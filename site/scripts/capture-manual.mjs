import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { withVisualizer } from './tutorial-visualizer.mjs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const output = path.join(root, 'public/manual-media')
const { snapshots } = JSON.parse(
  await readFile(new URL('../src/data/manual.json', import.meta.url))
)
const [command, ...args] = process.argv.slice(2)
if (command === '--help') {
  console.log(
    'npm run docs:snapshots -- [--no-build] [--changed <git-ref> | <snapshot-id> ...]'
  )
  console.log(snapshots.map(({ id }) => id).join('\n'))
  process.exit(0)
}

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
}

const options = [command, ...args].filter(Boolean)
const noBuild = options.includes('--no-build')
const selectors = options.filter((option) => option !== '--no-build')
const revision = git('rev-parse', 'HEAD')
let selected = snapshots

if (selectors[0] === '--changed') {
  if (selectors.length !== 2)
    throw new Error('Provide one revision to --changed.')
  const changed = [
    ...git('diff', '--name-only', selectors[1], '--').split('\n'),
    ...git('ls-files', '--others', '--exclude-standard').split('\n'),
  ].filter(Boolean)
  const specs = snapshots.map(({ spec }) => spec)
  // Shared UI, fixtures, styles and toolchain changes can affect every capture.
  if (changed.every((file) => specs.includes(file))) {
    selected = snapshots.filter(({ spec }) => changed.includes(spec))
  }
} else if (selectors.length) {
  for (const id of selectors) {
    if (!snapshots.some((entry) => entry.id === id))
      throw new Error(`Unknown snapshot: ${id}`)
  }
  selected = snapshots.filter(({ id }) => selectors.includes(id))
}

if (!selected.length) {
  console.log('No registered snapshot tests changed.')
  process.exit(0)
}
if (!noBuild)
  execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' })

const temp = await mkdtemp(path.join(tmpdir(), 'coral-manual-'))
const files = new Map()
try {
  const groups = new Map()
  for (const snapshot of selected) {
    const key = JSON.stringify([snapshot.spec, snapshot.test])
    const group = groups.get(key) ?? []
    group.push(snapshot)
    groups.set(key, group)
  }

  for (const group of groups.values()) {
    const [{ spec, test, mesh }] = group
    const literal = test.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const report = path.join(temp, 'report.json')
    const record = (env = {}) =>
      execFileSync(
        process.execPath,
        [
          'node_modules/@playwright/test/cli.js',
          'test',
          spec,
          '--grep',
          `${literal}$`,
          '--output',
          path.join(temp, 'test-results'),
          '--retries',
          '0',
          '--reporter',
          'list,json',
        ],
        {
          cwd: root,
          stdio: 'inherit',
          env: {
            ...process.env,
            ...env,
            CORAL_MANUAL_CAPTURE: '1',
            PLAYWRIGHT_JSON_OUTPUT_FILE: report,
          },
        }
      )
    if (mesh) await withVisualizer(record, { mesh, directory: temp })
    else record()
    const { suites, stats } = JSON.parse(await readFile(report, 'utf8'))
    function results(suites) {
      return suites.flatMap((suite) => [
        ...(suite.specs ?? []).flatMap((spec) =>
          spec.tests.flatMap((test) => test.results)
        ),
        ...results(suite.suites ?? []),
      ])
    }
    const runs = results(suites)
    if (
      runs.length !== 1 ||
      runs[0].status !== 'passed' ||
      stats.expected !== 1
    )
      throw new Error(`Expected one passing test in ${spec}: ${test}`)

    for (const { id } of group) {
      const captures = runs[0].attachments.filter(
        ({ name }) => name === `manual:${id}`
      )
      if (captures.length !== 1 || captures[0].contentType !== 'image/png')
        throw new Error(`Expected one PNG attachment for ${id}`)
      files.set(id, await readFile(captures[0].path))
    }
  }

  await mkdir(output, { recursive: true })
  const manifestPath = path.join(output, 'manifest.json')
  const previous = await readFile(manifestPath, 'utf8').then(
    JSON.parse,
    (error) => {
      if (error.code !== 'ENOENT') throw error
    }
  )
  const figures = previous?.revision === revision ? previous.figures : {}
  for (const [id, buffer] of files) {
    const sha256 = createHash('sha256').update(buffer).digest('hex')
    const file = `${id}-${sha256.slice(0, 12)}.png`
    await writeFile(path.join(output, file), buffer)
    figures[id] = { file, sha256 }
  }
  const staging = path.join(output, `manifest-${process.pid}.json`)
  await writeFile(
    staging,
    JSON.stringify({ revision, figures }, null, 2) + '\n'
  )
  await rename(staging, manifestPath)
  console.log(`Captured ${files.size} manual figure(s) in public/manual-media.`)
  await rm(temp, { recursive: true, force: true })
} catch (error) {
  console.error(`Manual capture diagnostics: ${temp}`)
  throw error
}
