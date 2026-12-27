import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'

// The multi-architecture v0.3.0 image matches the pinned Visualizer submodule.
const image =
  'ghcr.io/2listic/coral-visualizer@sha256:bd65531f53657c0e918f27ed7977f7f65b4c185ae38d245d40f727fd7316dc76'
const results = fileURLToPath(
  new URL('../../e2e/tutorials/results', import.meta.url)
)

// The manual and video record the same interaction against the same datasets.
const examples = fileURLToPath(
  new URL('../../public/manual/examples/visualizer/', import.meta.url)
)
const lessons = {
  'lethe-cavity.vtu': {
    checker: 'lethe/check-streamlines.py',
    output: 'lines.vtp',
    files: ['lethe.coral.state.json'],
  },
  'fourc-solid.vtu': {
    checker: 'fourc/check-warp.py',
    output: 'warped.vtu',
  },
}

function docker(...args) {
  return execFileSync('docker', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim()
}

export async function withVisualizer(record, { mesh, directory } = {}) {
  const { CORAL_TUTORIAL_VISUALIZER_URL: url, CORAL_TUTORIAL_VTK_FILE: file } =
    process.env
  if (url && file && !mesh) return record()
  if (!mesh && (url || file))
    throw new Error(
      'Set both CORAL_TUTORIAL_VISUALIZER_URL and CORAL_TUTORIAL_VTK_FILE or neither.'
    )

  const lesson = lessons[mesh]
  const output = lesson?.output ?? 'source.vtu'
  const input = lesson ? mesh : 'results/' + (mesh ?? 'flow.vtu')
  const checker = fileURLToPath(
    new URL(
      '../../backends/node/examples/' + (lesson?.checker ?? 'poisson/check.py'),
      import.meta.url
    )
  )
  const mounts = lesson
    ? [mesh, ...(lesson.files ?? [])].flatMap((file) => [
        '--volume',
        examples + file + ':/deploy/data/' + file + ':ro',
      ])
    : ['--volume', results + ':/deploy/data/results:ro']
  const container = docker(
    'run',
    '--detach',
    '--rm',
    '--publish',
    '127.0.0.1::8080',
    ...mounts,
    ...(mesh ? ['--volume', checker + ':/tmp/check.py:ro'] : []),
    image,
    ...(mesh
      ? [
          '/opt/conda/envs/coral/bin/python',
          '/deploy/app.py',
          '--server',
          '--host',
          '0.0.0.0',
          '--port',
          '8080',
          '--data-directory',
          '/deploy/data',
          '--file',
          '/deploy/data/' + input,
        ]
      : [])
  )
  let failed = false
  try {
    const origin = 'http://' + docker('port', container, '8080/tcp')
    for (let attempt = 0; attempt < 60; attempt++) {
      const response = await fetch(origin, {
        signal: AbortSignal.timeout(2000),
      }).catch(() => null)
      await response?.body?.cancel()
      if (response?.ok) {
        const result = await record({
          CORAL_TUTORIAL_VISUALIZER_URL: origin,
          CORAL_TUTORIAL_VTK_FILE: input,
          CORAL_TUTORIAL_FLOW_EXAMPLE: '1',
        })
        // Keep the exported mesh alongside the Playwright results.
        if (mesh) {
          // Verify the saved coordinates or boundary tags independently of the UI.
          docker(
            'exec',
            container,
            '/opt/conda/envs/coral/bin/python',
            '/tmp/check.py',
            lesson ? '/deploy/data/' + input : '--source',
            '/deploy/data/' + output
          )
          docker(
            'cp',
            container + ':/deploy/data/' + output,
            directory + '/' + output
          )
        }
        return result
      }
      await wait(500)
    }
    throw new Error('Coral Visualizer did not start at ' + origin)
  } catch (error) {
    failed = true
    // Docker may have already removed the container after an early exit.
    try {
      console.error(docker('logs', '--tail', '30', container))
    } catch (diagnostic) {
      console.error('Cannot read Visualizer logs:', diagnostic)
    }
    throw error
  } finally {
    stopVisualizer(container, failed)
  }
}

function stopVisualizer(container, failed) {
  try {
    docker('stop', '--timeout', '2', container)
  } catch (cleanup) {
    if (!failed) throw cleanup
    console.error('Cannot stop Visualizer:', cleanup)
  }
}
