import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  glob,
  mkdir,
  readFile,
  rename,
  stat,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { withVisualizer } from './tutorial-visualizer.mjs'

const root = fileURLToPath(new URL('../..', import.meta.url))
const output = path.join(root, 'public/tutorial-media')
const recordingRoot = path.join(root, 'test-results/video-tutorials')
const catalog = JSON.parse(
  await readFile(
    new URL('../src/data/video-tutorials.json', import.meta.url),
    'utf8'
  )
)
const args = process.argv.slice(2)

if (args.includes('--help')) {
  console.log(
    'Usage: npm run tutorials:record -- [tutorial-id ...] [--no-build] [--render-only]'
  )
  console.log('Without tutorial IDs, record the entire catalog.')
  console.log(catalog.map(({ id, title }) => `  ${id}  ${title}`).join('\n'))
  process.exit(0)
}

const switches = new Set(['--no-build', '--render-only'])
const ids = args.filter((arg) => !switches.has(arg))
const validId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
if (
  new Set(catalog.map(({ id }) => id)).size !== catalog.length ||
  catalog.some(
    ({ id, spec, test }) => !validId.test(id) || !validId.test(spec) || !test
  )
) {
  throw new Error('Invalid video tutorial catalog entry')
}
for (const id of ids) {
  if (!catalog.some((entry) => entry.id === id))
    throw new Error(`Unknown tutorial: ${id}`)
}
const selected = catalog.filter(({ id }) => !ids.length || ids.includes(id))

function run(executable, command, options = {}) {
  const result = spawnSync(executable, command, {
    cwd: root,
    stdio: 'inherit',
    ...options,
  })
  if (result.error) throw result.error
  if (result.status !== 0)
    throw new Error(
      `${executable} exited with status ${result.status ?? result.signal}`
    )
}

if (!args.includes('--render-only')) {
  if (!args.includes('--no-build')) run('npm', ['run', 'build'])
  const groups = new Map()
  for (const entry of catalog) {
    const key = `${entry.spec}:${entry.test}`
    if (!groups.has(key)) groups.set(key, entry)
  }
  const picked = new Set(selected.map(({ spec, test }) => `${spec}:${test}`))
  for (const key of picked) {
    const { id, spec, test } = groups.get(key)
    const directory = path.join(recordingRoot, id)
    const title = test.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    // A recording starts from a fresh Electron profile and canvas.
    const clipIds = selected
      .filter((entry) => entry.spec === spec && entry.test === test)
      .map((entry) => entry.id)
    const record = (extraEnv = {}) =>
      run(
        process.execPath,
        [
          'node_modules/@playwright/test/cli.js',
          'test',
          `e2e/${spec}.spec.ts`,
          '--grep',
          `${title}$`,
          '--output',
          directory,
          '--timeout',
          '180000',
          '--retries',
          '0',
        ],
        {
          env: {
            ...process.env,
            ...extraEnv,
            CORAL_TUTORIAL_DIR: directory,
            CORAL_TUTORIAL_IDS: clipIds.join(','),
          },
        }
      )
    if (clipIds.includes('open-vtk')) await withVisualizer(record)
    else record()
  }
}

const known = new Map()
for await (const filename of glob('**/tutorial/*/recording.json', {
  cwd: recordingRoot,
})) {
  const directory = path.dirname(path.join(recordingRoot, filename))
  const recording = JSON.parse(
    await readFile(path.join(directory, 'recording.json'), 'utf8')
  )
  const timestamp = (await stat(path.join(directory, 'recording.json'))).mtimeMs
  if (
    !known.has(recording.id) ||
    known.get(recording.id).timestamp < timestamp
  ) {
    known.set(recording.id, { ...recording, directory, timestamp })
  }
}
await mkdir(output, { recursive: true })
const indexPath = path.join(output, 'manifest.json')
const index = await readFile(indexPath, 'utf8')
  .then(JSON.parse)
  .catch((error) => {
    if (error.code === 'ENOENT') return {}
    throw error
  })

for (const { id } of selected) {
  const recording = known.get(id)
  if (!recording) throw new Error(`No successful recording for ${id}`)
  const { directory, segments } = recording
  if (!Number.isSafeInteger(segments) || segments < 1 || segments > 2)
    throw new Error('Missing video capture for ' + id + '. Record it again.')
  if (id === 'open-vtk' && segments !== 2)
    throw new Error('Record open-vtk again with the Visualizer window.')
  const inputs = Array.from({ length: segments }, (_, i) => [
    '-i',
    'segment-' + i + '.webm',
  ]).flat()
  const video = `${id}.webm`
  const poster = `${id}.webp`
  const tempVideo = path.join(output, `.${video}`)
  const tempPoster = path.join(output, `.${poster}`)
  const ffmpeg = ['-hide_banner', '-loglevel', 'error', '-y']
  run(
    'ffmpeg',
    [
      ...ffmpeg,
      ...inputs,
      ...(segments > 1
        ? ['-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0']
        : []),
      '-an',
      '-c:v',
      'libvpx-vp9',
      '-deadline',
      'good',
      '-cpu-used',
      '4',
      '-crf',
      '34',
      '-b:v',
      '0',
      '-pix_fmt',
      'yuv420p',
      tempVideo,
    ],
    { cwd: directory }
  )
  const seconds = Number(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'csv=p=0',
        tempVideo,
      ],
      { encoding: 'utf8' }
    )
  )
  if (!Number.isFinite(seconds) || seconds <= 0)
    throw new Error('Empty tutorial: ' + id)
  run(
    'ffmpeg',
    [
      ...ffmpeg,
      '-sseof',
      '-0.2',
      '-i',
      tempVideo,
      '-frames:v',
      '1',
      '-c:v',
      'libwebp',
      tempPoster,
    ],
    { cwd: directory }
  )
  const version = createHash('sha256')
    .update(await readFile(tempVideo))
    .digest('hex')
    .slice(0, 12)
  await rename(tempVideo, path.join(output, video))
  await rename(tempPoster, path.join(output, poster))
  index[id] = {
    video,
    poster,
    seconds,
    bytes: (await stat(path.join(output, video))).size,
    version,
  }
  console.log(`Rendered ${id} (${seconds} s, segments=${segments})`)
}
await writeFile(`${indexPath}.tmp`, JSON.stringify(index, null, 2) + '\n')
await rename(`${indexPath}.tmp`, indexPath)
