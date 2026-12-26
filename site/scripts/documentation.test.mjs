import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Nest a tiny site below the real one so it can resolve both sets of npm
// dependencies without modifying the checkout's generated site or media.
function fixture(t, ...scripts) {
  const root = mkdtempSync(fileURLToPath(new URL('../.test-', import.meta.url)))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  function write(file, data) {
    const target = join(root, file)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, data)
  }
  write(
    'site/src/data/manual.json',
    JSON.stringify({
      snapshots: [{ id: 'editor' }],
      sections: [{ id: 'start' }],
    })
  )
  mkdirSync(join(root, 'site/scripts'))
  for (const script of scripts)
    copyFileSync(
      new URL(script, import.meta.url),
      join(root, 'site/scripts', script)
    )
  function run(args, env = {}) {
    return spawnSync(process.execPath, args, {
      cwd: root,
      encoding: 'utf8',
      timeout: 30000,
      env: {
        ...process.env,
        GITHUB_REPOSITORY: '2listic/coral',
        CORAL_PREVIEW_PR: '',
        CORAL_PUBLISHED_TUTORIALS: '',
        ...env,
      },
    })
  }
  return { root, write, run }
}

test('manual figures reject invalid captions and altered snapshots', async (t) => {
  const { root, write } = fixture(t, 'manual-figures.mjs')
  const { manualFigures } = await import(
    pathToFileURL(join(root, 'site/scripts/manual-figures.mjs'))
  )
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  }).trim()
  const sha256 = createHash('sha256').update('original').digest('hex')
  const file = 'editor-' + sha256.slice(0, 12) + '.png'
  write(
    'public/manual-media/manifest.json',
    JSON.stringify({
      revision,
      figures: { editor: { file, sha256 } },
    })
  )
  write('public/manual-media/' + file, 'original')
  const previous = process.env.CORAL_REQUIRE_MANUAL_SNAPSHOTS
  t.after(() => {
    if (previous === undefined)
      delete process.env.CORAL_REQUIRE_MANUAL_SNAPSHOTS
    else process.env.CORAL_REQUIRE_MANUAL_SNAPSHOTS = previous
  })
  process.env.CORAL_REQUIRE_MANUAL_SNAPSHOTS = '1'
  const transform = manualFigures({ base: '/coral/pr12' })
  const image = { type: 'image', url: 'snapshot:editor', alt: '' }
  const paragraph = { type: 'paragraph', children: [image] }
  assert.throws(() => transform(paragraph, {}), /caption/)
  image.alt = 'Editor'
  transform(paragraph, {})
  assert.equal(image.url, '/coral/pr12/manual-media/' + file)
  assert.equal(paragraph.children[1].data.hName, 'figcaption')
  write('public/manual-media/' + file, 'altered')
  assert.throws(() => manualFigures({ base: '/coral' }), /bytes do not match/)
})

test('print a one-page preview and reject a stale download link', (t) => {
  const { root, write, run } = fixture(
    t,
    'print-manual.mjs',
    'manual-editions.mjs',
    'site-base.mjs'
  )
  write(
    'site/dist/manual/print/coral-manual/index.html',
    '<img class="manual-logo" src="/coral/pr12/logo.svg"><article id="start"><h3>Start</h3></article>'
  )
  write(
    'site/dist/logo.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>'
  )
  const downloads = 'site/dist/manual/downloads/index.html'
  const print = () =>
    run(['site/scripts/print-manual.mjs'], { CORAL_PREVIEW_PR: '12' })
  write(
    downloads,
    '<a download href="/coral/pr12/manual/coral-manual.pdf">PDF</a>'
  )
  const ok = print()
  assert.equal(ok.status, 0, ok.stderr)
  const pdf = readFileSync(join(root, 'site/dist/manual/coral-manual.pdf'))
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  write(downloads, '<a download href="/coral/manual/outdated.pdf">PDF</a>')
  const bad = print()
  assert.notEqual(bad.status, 0)
  assert.match(bad.stderr, /does not match the generated PDF editions/)
})

const production = {
  GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'push',
  CORAL_PUBLISHED_TUTORIALS: 'https://example.org/coral/tutorial-media/',
}

function recorder(t) {
  const { root, write, run } = fixture(
    t,
    'record-tutorials.mjs',
    'tutorial-visualizer.mjs',
    'published-tutorials.mjs'
  )
  write(
    'site/src/data/video-tutorials.json',
    JSON.stringify([
      { id: 'first', spec: 'first', test: 'First' },
      { id: 'second', spec: 'second', test: 'Second' },
    ])
  )
  // Deliberately fail one spec and omit the other recording. No Electron.
  write(
    'node_modules/@playwright/test/cli.js',
    "if (process.argv.includes('e2e/first.spec.ts')) process.exitCode = 1"
  )
  write(
    'published.mjs',
    `
    import { readFileSync } from 'node:fs'
    globalThis.fetch = async (url) => {
      if (url.origin !== 'https://example.org') throw Error('Unexpected origin')
      return new Response(readFileSync('published/' + url.pathname.split('/').pop()))
    }
  `
  )
  return {
    root,
    write,
    record: (env, ...args) =>
      run(
        [
          '--import',
          './published.mjs',
          'site/scripts/record-tutorials.mjs',
          '--no-build',
          ...args,
        ],
        env
      ),
  }
}

test('PR and local recordings stay strict and never consult production', (t) => {
  const { record } = recorder(t)
  for (const env of [
    {},
    { ...production, GITHUB_EVENT_NAME: 'pull_request' },
    { ...production, GITHUB_REF: 'refs/heads/other' },
    { ...production, CORAL_PREVIEW_PR: '12' },
  ]) {
    const result = record(env, 'first')
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /exited with status 1/)
    assert.doesNotMatch(result.stderr, /published|Using previous/)
  }
})

test('main recovers failed and missing clips and rejects missing or mismatched published bytes', (t) => {
  const { root, write, record } = recorder(t)
  write('published/manifest.json', '{}')
  const missing = record(production, 'first')
  assert.notEqual(missing.status, 0)
  assert.match(missing.stderr, /No valid published recording for first/)
  const video = join(root, 'published/first.webm')
  const poster = join(root, 'published/first.webp')
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=s=16x16:d=1',
    '-c:v',
    'libvpx-vp9',
    video,
    '-frames:v',
    '1',
    '-c:v',
    'libwebp',
    poster,
  ])
  const data = readFileSync(video)
  const version = createHash('sha256').update(data).digest('hex').slice(0, 12)
  const manifest = {}
  for (const id of ['first', 'second']) {
    manifest[id] = {
      video: id + '.webm',
      poster: id + '.webp',
      bytes: data.length,
      seconds: 1,
      version,
    }
  }
  write('published/manifest.json', JSON.stringify(manifest))
  write('published/second.webm', data)
  write('published/second.webp', readFileSync(poster))
  const recovered = record(production)
  assert.equal(recovered.status, 0, recovered.stderr)
  const media = join(root, 'public/tutorial-media')
  const index = JSON.parse(readFileSync(join(media, 'manifest.json')))
  for (const id of ['first', 'second']) {
    assert.deepEqual(index[id], { ...manifest[id], previous: true })
    assert.deepEqual(readFileSync(join(media, id + '.webm')), data)
  }
  write('published/first.webm', Buffer.alloc(data.length))
  const damaged = record(production, 'first')
  assert.notEqual(damaged.status, 0)
  assert.match(damaged.stderr, /does not match the manifest/)
  // A fresh render replaces the notice only for the clip being regenerated.
  const clip = 'test-results/video-tutorials/demo/tutorial/first/'
  write(clip + 'recording.json', JSON.stringify({ id: 'first', segments: 1 }))
  write(clip + 'segment-0.webm', data)
  const fresh = record({}, 'first', '--render-only')
  assert.equal(fresh.status, 0, fresh.stderr)
  const updated = JSON.parse(readFileSync(join(media, 'manifest.json')))
  assert.equal(updated.first.previous, undefined)
  assert.equal(updated.second.previous, true)
})
