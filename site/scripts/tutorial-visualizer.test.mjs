import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { test } from 'node:test'
import { withVisualizer } from './tutorial-visualizer.mjs'

function simulateDocker(t, run, inspect = () => {}) {
  const commands = []
  t.mock.method(childProcess, 'execFileSync', (file, args) => {
    assert.equal(file, 'docker')
    inspect(args)
    commands.push(args[0])
    if (args[0] === 'run') return 'container'
    if (args[0] === 'port') return '127.0.0.1:8080'
    return run(args[0])
  })
  syncBuiltinESMExports()
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true }))
  const keys = ['CORAL_TUTORIAL_VISUALIZER_URL', 'CORAL_TUTORIAL_VTK_FILE']
  const saved = keys.map((key) => process.env[key])
  for (const key of keys) delete process.env[key]
  t.after(() => {
    t.mock.restoreAll()
    syncBuiltinESMExports()
    keys.forEach((key, index) => {
      if (saved[index] !== undefined) process.env[key] = saved[index]
    })
  })
  return commands
}

test('a removed container cannot mask the recording error', async (t) => {
  const commands = simulateDocker(t, (command) => {
    throw new Error(command + ': No such container')
  })
  t.mock.method(console, 'error', () => {})
  const original = new Error('recording failed')
  await assert.rejects(
    withVisualizer(() => {
      throw original
    }),
    (error) => error === original
  )
  assert.deepEqual(commands, ['run', 'port', 'logs', 'stop'])
})

test('waits for recording and reports a cleanup failure on success', async (t) => {
  const commands = simulateDocker(t, () => {
    throw new Error('stop failed')
  })
  await assert.rejects(
    withVisualizer(async () => {
      await Promise.resolve()
      commands.push('recorded')
    }),
    /stop failed/
  )
  assert.deepEqual(commands, ['run', 'port', 'recorded', 'stop'])
})

test('checks and retains the edited mesh before removing the viewer', async (t) => {
  const commands = simulateDocker(t, () => '')
  await withVisualizer(
    async (env) => {
      assert.equal(env.CORAL_TUTORIAL_VTK_FILE, 'results/mesh-3d.vtk')
      commands.push('recorded')
    },
    { mesh: 'mesh-3d.vtk', directory: 'test-results' }
  )
  assert.deepEqual(commands, ['run', 'port', 'recorded', 'exec', 'cp', 'stop'])
})

test('mounts the downloadable solid and checks the exported warp', async (t) => {
  const commands = simulateDocker(t, () => '')
  await withVisualizer(
    async (env) => assert.equal(env.CORAL_TUTORIAL_VTK_FILE, 'fourc-solid.vtu'),
    { mesh: 'fourc-solid.vtu', directory: 'test-results' }
  )
  assert.deepEqual(commands, ['run', 'port', 'exec', 'cp', 'stop'])
})

test('mounts the Lethe state beside its source and checks the VTP', async (t) => {
  const commands = simulateDocker(
    t,
    () => '',
    (args) => {
      if (args[0] === 'run') {
        for (const file of ['lethe-cavity.vtu', 'lethe.coral.state.json']) {
          assert.ok(
            args.some((arg) =>
              arg.endsWith('/' + file + ':/deploy/data/' + file + ':ro')
            )
          )
        }
      }
      if (args[0] === 'exec') {
        assert.deepEqual(args.slice(-2), [
          '/deploy/data/lethe-cavity.vtu',
          '/deploy/data/lines.vtp',
        ])
      }
    }
  )
  await withVisualizer(
    async (env) =>
      assert.equal(env.CORAL_TUTORIAL_VTK_FILE, 'lethe-cavity.vtu'),
    { mesh: 'lethe-cavity.vtu', directory: 'test-results' }
  )
  assert.deepEqual(commands, ['run', 'port', 'exec', 'cp', 'stop'])
})
