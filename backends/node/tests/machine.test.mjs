import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { call, streamCopy } from '../src/machine.mjs'
import { cancelAdmission, runJob } from '../src/slurm.mjs'
import { archive, parameterFile } from '../src/remote.mjs'

function tools(t) {
  const root = mkdtempSync(join(tmpdir(), "Coral machine's test-"))
  const previous = process.env.PATH
  t.after(() => {
    process.env.PATH = previous
    rmSync(root, { recursive: true, force: true })
  })
  process.env.PATH = root + ':' + previous
  function install(name, body) {
    writeFileSync(join(root, name), '#!/bin/sh\nset -eu\n' + body + '\n', {
      mode: 0o700,
    })
  }
  return { root, install }
}
test('SSH quotes literal arguments and applies host-side revision checks', async (t) => {
  const { root, install } = tools(t)
  // Only the final argument would be passed to a login shell by OpenSSH.
  install('ssh', 'for arg do last="$arg"; done\nexec /bin/sh -c "$last"')
  const host = { ssh: { host: 'example.invalid' }, directory: root }
  const literal = "a'b $(echo expanded)\nend"
  assert.equal(
    (
      await call(host, ['printf', '%s', literal], { cwd: root })
    ).stdout.toString(),
    literal
  )
  const location = { host, directory: root }
  const request = {
    operation: 'write_workflow',
    network: { workflow: { nodes: {}, edges: {} } },
    workflow_name: 'case.json',
    expected_revision: null,
  }
  const { revision } = await archive(location, request)
  await assert.rejects(
    archive(location, request),
    (e) => e.diagnostic?.code === 'workflow_conflict'
  )
  assert.equal(
    (await archive(location, { operation: 'list_workflows' })).entries[0]
      .revision,
    revision
  )
  writeFileSync(join(root, 'case.prm'), 'set tolerance = 0.1\n')
  const file = await parameterFile(host, 'case.prm', false)
  assert.equal(file.format, 'prm')
  await parameterFile(host, 'case.prm', false, {
    operation: 'write_parameter_file',
    expected_revision: file.revision,
    parameter_format: 'prm',
    parameter_content: 'set tolerance = 0.01\n',
  })
  assert.equal(
    readFileSync(join(root, 'case.prm'), 'utf8'),
    'set tolerance = 0.01\n'
  )
})
test('streamed copies propagate failure on either side', async () => {
  const source = ['sh', '-c', 'printf data']
  const sink = ['sh', '-c', 'cat >/dev/null']
  await streamCopy([source, sink])
  await assert.rejects(
    streamCopy([['sh', '-c', 'printf partial; exit 2'], sink])
  )
  await assert.rejects(streamCopy([source, ['sh', '-c', 'exit 3']]))
})
test('Slurm releases a held submission only after saving its job ID', async (t) => {
  const { root, install } = tools(t)
  const directory = join(root, '0')
  mkdirSync(directory)
  writeFileSync(
    join(root, 'scheduling-request.json'),
    JSON.stringify({ pause: false, revision: 0 })
  )
  install('sbatch', 'echo "$@" > flags; cat > job; echo "123;cluster"')
  install(
    'squeue',
    'test -e "$TEST_JOB/.exit-code" || echo "123|PENDING|JobHeldUser|0"'
  )
  install(
    'scontrol',
    `test "$1 $2" = "release 123"
cd "$TEST_JOB"
grep '"job_id": "123"' state.json
sh job`
  )
  install('scancel', 'echo "$@" >> "$TEST_JOB/cancelled"')
  process.env.TEST_JOB = directory
  t.after(() => {
    delete process.env.TEST_JOB
  })
  const stage = {
    target: { scheduler: 'slurm', slurm: { partition: 'short' } },
    choices: {},
    qid: '0',
    inputs: {},
  }
  const record = { directory }
  const code = await runJob(
    root,
    stage,
    record,
    ['sh', '-c', 'echo success > result'],
    {},
    () => {}
  )
  assert.equal(code, 0)
  assert.match(
    readFileSync(join(directory, 'flags'), 'utf8'),
    /--hold --partition=short/
  )
  assert.equal(readFileSync(join(directory, 'result'), 'utf8'), 'success\n')
  install(
    'scancel',
    `if test "$1" = --job-name; then echo "unknown option --job-name" >&2; exit 1; fi
echo "$@" >> "$TEST_JOB/cancelled"`
  )
  await cancelAdmission(stage.target, record.slurm_job_name)
  assert.equal(
    readFileSync(join(directory, 'cancelled'), 'utf8'),
    '--name ' + record.slurm_job_name + '\n'
  )
  await assert.rejects(
    cancelAdmission(stage.target, 'other'),
    /Invalid recorded/
  )
})
