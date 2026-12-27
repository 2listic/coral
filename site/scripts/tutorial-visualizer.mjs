import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'

// The multi-architecture v0.3.0 image matches the pinned Visualizer submodule.
const image =
  'ghcr.io/2listic/coral-visualizer@sha256:bd65531f53657c0e918f27ed7977f7f65b4c185ae38d245d40f727fd7316dc76'
const checker = fileURLToPath(
  new URL('../../backends/node/examples/poisson/check.py', import.meta.url)
)
const results = fileURLToPath(
  new URL('../../e2e/tutorials/results', import.meta.url)
)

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

  const container = docker(
    'run',
    '--detach',
    '--rm',
    '--publish',
    '127.0.0.1::8080',
    '--volume',
    results + ':/deploy/data/results:ro',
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
          '/deploy/data/results/' + mesh,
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
          CORAL_TUTORIAL_VTK_FILE: 'results/' + (mesh ?? 'flow.vtu'),
          CORAL_TUTORIAL_FLOW_EXAMPLE: '1',
        })
        // Keep the actual solver input alongside the Playwright results.
        if (mesh) {
          // A different face can have the same selection count.
          docker(
            'exec',
            container,
            '/opt/conda/envs/coral/bin/python',
            '/tmp/check.py',
            '--source',
            '/deploy/data/source.vtu'
          )
          docker(
            'cp',
            container + ':/deploy/data/source.vtu',
            directory + '/source.vtu'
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
