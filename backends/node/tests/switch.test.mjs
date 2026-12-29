import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const node = [
  process.execPath,
  process.env.CORAL_NODE_ENTRY ||
    fileURLToPath(new URL('../src/main.mjs', import.meta.url)),
]
const python = [
  process.env.PYTHON || 'python3',
  fileURLToPath(new URL('../../python/src/orchestrator', import.meta.url)),
]
function fixture(t, { script = 'echo done > result.txt', stdio } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'coral switch-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const config = join(cwd, 'profile.json')
  const raw = join(cwd, 'settings.json')
  writeFileSync(
    raw,
    JSON.stringify({
      General: { runs_directory: join(cwd, 'records') },
      Hosts: {
        local: {
          connection: 'Local',
          root: cwd,
          directories: {
            workdir: join(cwd, 'work'),
            rundir: join(cwd, 'jobs'),
          },
        },
      },
      Executables: {
        Create: {
          kind: 'General executable',
          node_id: 'Create',
          target: 'local',
          binary: '/bin/sh',
          argv: ['-c', script],
          outputs: { result: { type: 'file', path: 'result.txt' } },
        },
      },
    })
  )
  function invoke([bin, script], args, input) {
    const env = { ...process.env, HOME: cwd }
    if (bin === process.execPath)
      Object.assign(env, { PATH: cwd, NODE_PATH: '' })
    return JSON.parse(
      execFileSync(bin, [script, ...args], {
        cwd,
        stdio,
        input: JSON.stringify(input),
        env,
        encoding: 'utf8',
        timeout: 15000,
      })
    )
  }
  function exchange(command, operation, fields = {}) {
    const reply = invoke(command, ['--configuration', config, 'exchange'], {
      version: 1,
      operation,
      ...fields,
    })
    assert.ifError(reply.error)
    return reply.result
  }
  const compiled = invoke(node, ['compile-profile', raw])
  writeFileSync(config, JSON.stringify(compiled))
  const registry = exchange(node, 'describe')
  const program = 'orchestrator::Create',
    file = 'orchestrator::LocalFile'
  const signature = (type) =>
    Object.fromEntries(
      ['inputs', 'outputs'].map((key) => [key, registry[type][key]])
    )
  const network = {
    version: 1,
    registry: 'root',
    registries: {
      root: { [program]: signature(program), [file]: signature(file) },
    },
    workflow: {
      nodes: {
        0: {
          kind: 'registered',
          type: program,
          configuration: { run_policy: 'if_missing' },
        },
        1: {
          kind: 'registered',
          type: file,
          configuration: {
            input_file: false,
            output_file: true,
            path: 'result.txt',
            location: 'workdir',
          },
        },
      },
      edges: {
        0: {
          source: { node: '0', port: 'result' },
          target: { node: '1', port: 'Produced by' },
        },
      },
    },
  }
  const { configuration_digest, registry_digest } = registry.__backend
  const request = {
    configuration_digest,
    registry_digest,
    network,
    request_key: 'switch',
  }
  async function finished(command, id) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const state = exchange(command, 'status', { run_id: id })
      if (!['queued', 'running'].includes(state.state)) {
        assert.equal(state.state, 'succeeded', JSON.stringify(state))
        return state
      }
      await delay(100)
    }
    assert.fail('Worker did not finish')
  }
  return { exchange, finished, request, registry, cwd, compiled, raw, invoke }
}

test('local submit and detached worker need no interpreter on PATH', async (t) => {
  const { exchange, finished, request, cwd } = fixture(t)
  const { run_id } = exchange(node, 'submit', request)
  await finished(node, run_id)
  assert.equal(readFileSync(join(cwd, 'work/result.txt'), 'utf8'), 'done\n')
})

test(
  'a detached worker releases inherited desktop descriptors',
  {
    skip: process.platform !== 'linux',
  },
  async (t) => {
    // Model an extra Electron descriptor passed through exec to the CLI.
    const stdio = Array(43).fill('ignore')
    stdio.fill('pipe', 0, 3)
    stdio[42] = 2
    const { exchange, finished, request } = fixture(t, {
      stdio,
      script: 'test ! -e /proc/$PPID/fd/42 && echo done > result.txt',
    })
    const { run_id } = exchange(node, 'submit', request)
    await finished(node, run_id)
  }
)

test('registries and portable settings are interchangeable', (t) => {
  const { exchange, registry, compiled, raw, invoke } = fixture(t)
  assert.deepEqual(compiled, invoke(python, ['compile-profile', raw]))
  // Reuse the local and Slurm profile exercised by test_host_configuration.
  const flow = fileURLToPath(
    new URL('../../../public/manual/examples/flow.source.json', import.meta.url)
  )
  const args = ['compile-profile', flow]
  assert.deepEqual(invoke(node, args), invoke(python, args))
  assert.deepEqual(registry, exchange(python, 'describe'))
})

for (const [writer, reader] of [
  [node, python],
  [python, node],
]) {
  test(
    'switch after ' +
      (writer === node ? 'Node' : 'Python') +
      ' submit, retry and replay',
    async (t) => {
      const { exchange, finished, request } = fixture(t)
      const { run_id } = exchange(writer, 'submit', request)
      const original = await finished(writer, run_id)
      assert.deepEqual(exchange(reader, 'submit', request), original)
      const next = exchange(reader, 'replay', { run_id })
      const replay = await finished(reader, next.run_id)
      assert.equal(replay.source_run_id, run_id)
      assert.equal(replay.nodes['0'].reused, true)
    }
  )
}
