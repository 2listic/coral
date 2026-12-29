// Run a known local fixture through the real stdio server and Python orchestrator.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

const root = fileURLToPath(new URL('../../', import.meta.url))
const lab = await mkdtemp(join(tmpdir(), 'coral-bash-'))
const python = process.argv[2] ?? 'python3'
const backend = join(root, 'backends/python/src/orchestrator')
const profile = join(lab, 'backend.config.json')
const workdir = join(lab, 'work')
const rundir = join(lab, 'runs')
const shell = join(lab, 'bash')
const records = join(lab, 'records')
for (const dir of [workdir, rundir, shell, records]) await mkdir(dir)
const input = "Ada's notes.txt"
const handwritten = `#!/usr/bin/env bash
set -euo pipefail
sort -o 'sorted list.txt' "${input}"
cp 'sorted list.txt' result.txt
`
await writeFile(join(workdir, input), '3\n1\n2\n')
const source = join(lab, 'source.json')
await writeFile(
  source,
  JSON.stringify(
    {
      General: { runs_directory: records },
      Hosts: {
        local: {
          connection: 'Local',
          root: workdir,
          directories: { workdir, rundir },
        },
      },
      Executables: {
        Sort: {
          target: 'local',
          kind: 'General executable',
          node_id: 'Sort',
          instance_file_ports: true,
          binary: '/usr/bin/sort',
          argv: ['-o', '{output:sorted}', '{input:source}'],
        },
        Copy: {
          target: 'local',
          kind: 'General executable',
          node_id: 'Copy',
          binary: '/bin/cp',
          inputs: { source: { type: 'file' } },
          outputs: { copy: { type: 'file', path: 'result.txt' } },
          argv: ['{inputs.source}', '{outputs.copy}'],
        },
      },
    },
    null,
    2
  )
)
await writeFile(
  profile,
  execFileSync(python, [backend, 'compile-profile', source])
)
const client = new Client({ name: 'coral-bash-demo', version: '1' })
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [
    join(root, 'dist-electron/tools/workflow-mcp/server.mjs'),
    '--backend',
    python,
    '--backend-arg',
    backend,
    '--configuration',
    profile,
  ],
  env: {
    ...process.env,
    XDG_CONFIG_HOME: join(lab, 'config'),
    XDG_STATE_HOME: join(lab, 'state'),
  },
})
async function call(name, args) {
  const reply = await client.callTool({ name, arguments: args })
  assert.ok(!reply.isError, JSON.stringify(reply.content))
  return reply.structuredContent
}
const cli = (...args) =>
  JSON.parse(
    execFileSync(python, [backend, '--configuration', profile, ...args])
  )
try {
  await client.connect(transport)
  // Preview an SSH addition against the active profile without installing it.
  const sourceProfile = await readFile(profile, 'utf8')
  const draft = await call('import_workflow_source', {
    language: 'bash',
    options: { mode: 'propose' },
    source: `count="$1"
ssh runner@compute.test "cd /work && /path/to/executable --option arg1 arg2 --option $count"`,
    arguments: ['3'],
  })
  const { configuration_digest } = await call('describe_service', {})
  const { configuration } = await call('preview_backend_configuration', {
    edits: draft.edits,
    configuration_digest,
  })
  assert.equal(configuration.Hosts.compute_test.directories.workdir.value, '/work')
  assert.equal(
    configuration.Executables.executable.target.value,
    'compute_test'
  )
  assert.equal(await readFile(profile, 'utf8'), sourceProfile)

  const { document } = await call('import_workflow_source', {
    language: 'bash',
    source: handwritten,
  })
  const workflow = join(lab, 'workflow.json')
  await writeFile(workflow, JSON.stringify(document, null, 2))
  cli('validate', workflow)
  const { run_id } = cli('run', workflow)
  const { script } = await call('export_run_bash', { run_id })
  assert.equal(
    execFileSync(
      python,
      [backend, '--configuration', profile, 'export-run-bash', run_id],
      { encoding: 'utf8' }
    ),
    script
  )
  await writeFile(join(shell, 'replay.sh'), script)
  // Only replay this fixed fixture. User input never reaches Bash.
  const log = execFileSync('bash', ['replay.sh'], {
    cwd: shell,
    encoding: 'utf8',
  })
  const replay = /^Replay directory ID: (replay-[0-9-]+)$/m.exec(log)?.[1]
  assert.ok(replay)
  const { outputs } = cli('outputs', run_id)
  assert.deepEqual(Object.values(outputs).flat().sort(), [
    'result.txt',
    'sorted list.txt',
  ])
  for (const [producer, files] of Object.entries(outputs)) {
    for (const file of files) {
      const expected = await readFile(
        join(rundir, run_id, producer, file),
        'utf8'
      )
      assert.equal(expected, '1\n2\n3\n')
      assert.equal(
        await readFile(join(rundir, replay, producer, file), 'utf8'),
        expected
      )
    }
  }
  console.log(script)
  console.log(
    `Matched both files in Bash and Coral. Inspect the example in ${lab}`
  )
} finally {
  await client.close()
}
