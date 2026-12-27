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
import { publishedTutorials } from './published-tutorials.mjs'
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

const recover = publishedTutorials()
const failures = new Map()
const directories = new Map()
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
    try {
      if (clipIds.includes('open-vtk')) await withVisualizer(record)
      else if (id === 'lethe-streamlines')
        await withVisualizer(record, { mesh: 'lethe-cavity.vtu', directory })
      else if (id === 'warp-by-vector')
        await withVisualizer(record, { mesh: 'fourc-solid.vtu', directory })
      else if (spec === 'tutorial-poisson')
        await withVisualizer(record, { mesh: id + '.vtk', directory })
      else record()
      for (const clip of clipIds) directories.set(clip, directory)
    } catch (error) {
      if (!recover) throw error
      // Even if a test wrote partial output, none of its clips passed.
      for (const clip of clipIds) failures.set(clip, error)
    }
  }
}

async function findRecording(id) {
  // A normal run uses only its own Playwright group. --render-only may use
  // the latest capture from any group, including an earlier catalog layout.
  const cwd = directories.get(id) ?? recordingRoot
  let latest
  for await (const name of glob(`**/tutorial/${id}/recording.json`, { cwd })) {
    const file = path.join(cwd, name)
    const timestamp = (await stat(file)).mtimeMs
    if (!latest || latest.timestamp < timestamp) latest = { file, timestamp }
  }
  if (!latest) throw new Error(`No successful recording for ${id}`)
  const recording = JSON.parse(await readFile(latest.file, 'utf8'))
  if (recording.id !== id) throw new Error(`Wrong recording for ${id}`)
  return { directory: path.dirname(latest.file), segments: recording.segments }
}

await mkdir(output, { recursive: true })
const indexPath = path.join(output, 'manifest.json')
const index = await readFile(indexPath, 'utf8')
  .then(JSON.parse)
  .catch((error) => {
    if (error.code === 'ENOENT') return {}
    throw error
  })

async function render(id) {
  const { directory, segments } = await findRecording(id)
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
  const tempVideo = path.join(directory, `.${video}`)
  const tempPoster = path.join(directory, `.${poster}`)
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
  if (!(await stat(tempPoster)).size) throw new Error(`Empty poster for ${id}`)
  await rename(tempVideo, path.join(output, video))
  await rename(tempPoster, path.join(output, poster))
  console.log(`Rendered ${id} (${seconds} s, segments=${segments})`)
  return {
    video,
    poster,
    seconds,
    bytes: (await stat(path.join(output, video))).size,
    version,
  }
}

for (const { id } of selected) {
  try {
    if (failures.has(id)) throw failures.get(id)
    index[id] = await render(id)
  } catch (error) {
    if (!recover) throw error
    console.error(`Recording failed for ${id}:`, error)
    index[id] = await recover(id, output)
  }
}
await writeFile(`${indexPath}.tmp`, JSON.stringify(index, null, 2) + '\n')
await rename(`${indexPath}.tmp`, indexPath)
