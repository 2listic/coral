import { existsSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { inputPath } from './bindings.mjs'
import { fail, read, sha, write } from './core.mjs'
import { call, guarded, mediated, quote, shell } from './machine.mjs'
import { resources } from './records.mjs'

// A name is journaled before submission so even a lost sbatch reply can be cancelled.
export async function cancelAdmission(t, name) {
  if (!/^dealiix-[0-9a-f]{32}$/.test(name))
    fail('slurm_error', 'Invalid recorded job name')
  try {
    await call(t, ['scancel', '--job-name', name])
  } catch (e) {
    if (
      !/(?:unknown|invalid|unrecognized) option[^\n]*job-name/i.test(e.message)
    )
      throw e
    await call(t, ['scancel', '--name', name])
  }
}

function scriptFor(run, s, argv) {
  const lines = ['#!/bin/sh', '(']
  for (const b of Object.values(s.inputs)) {
    const file = quote(inputPath(b, basename(run), s.target))
    const error = (code) =>
      ' || { echo ' + quote(b.qid + ' ' + code) + ' > .input-failure; exit 1; }'
    if (!b.optional) lines.push('test -e ' + file + error(1))
    lines.push('test ! -e ' + file + ' || test -f ' + file + error(2))
  }
  lines.push(
    shell(argv),
    ')',
    'status=$?',
    'echo "$status" > .exit-code.tmp',
    'mv .exit-code.tmp .exit-code',
    'exit "$status"',
    ''
  )
  const script = lines.join('\n')
  const payload = ['/bin/sh', '-c', script]
  const command = guarded(s.target, payload)
  return command === payload
    ? script
    : '#!/bin/sh\nexec ' + shell(command) + '\n'
}

async function result(t, cwd, id) {
  const status = await call(t, ['cat', '.exit-code'], { cwd, required: false })
  if (!status.code && /^\d+$/.test(status.stdout.toString().trim()))
    return Number(status.stdout)
  const report = await call(
    t,
    ['sacct', '-n', '-P', '-X', '-j', id, '-o', 'JobIDRaw,State,ExitCode'],
    { required: false }
  )
  for (const row of report.stdout.toString().split('\n')) {
    const [job, state, exit] = row.split('|')
    if (job !== id || !state) continue
    if (state === 'COMPLETED') return 0
    if (
      /^(FAILED|CANCELLED|TIMEOUT|NODE_FAIL|OUT_OF_MEMORY|BOOT_FAIL|DEADLINE|PREEMPTED|REVOKED|SPECIAL_EXIT)\b/.test(
        state
      )
    )
      return parseInt(exit, 10) || 1
  }
}

async function monitor(run, s, record, save) {
  const { job_id: id, directory: cwd } = record,
    t = s.target
  let owned = true,
    misses = 0
  while (!existsSync(join(run, 'cancel'))) {
    const queue = await call(
      t,
      ['squeue', '-h', '-j', id, '-o', '%i|%T|%r|%Q'],
      { required: false }
    )
    const row = queue.stdout
      .toString()
      .split('\n')
      .map((l) => l.trim().split('|'))
      .find(([job]) => job === id)
    if (mediated(t)) {
      const log = await call(t, ['cat', 'run.log'], { cwd, required: false })
      if (!log.code) writeFileSync(join(run, s.qid, 'run.log'), log.stdout)
    }
    if (!row) {
      const code = await result(t, cwd, id)
      if (code !== undefined) return code
      if (++misses >= 30)
        fail('slurm_error', 'Cannot determine state of job ' + id)
    } else {
      misses = 0
      const [, state, reason, priority] = row
      const pending = state === 'PENDING'
      const held =
        priority === '0' || ['JobHeldAdmin', 'JobHeldUser'].includes(reason)
      const { pause } = read(join(run, 'scheduling-request.json'))
      record.state = pending || state === 'CONFIGURING' ? 'queued' : 'running'
      record.held = pending && held
      // Do not release someone else's hold when resuming the workflow.
      if (pause && pending && !held)
        owned =
          (await call(t, ['scontrol', 'hold', id], { required: false }))
            .code === 0
      else if (!pause && owned && reason !== 'JobHeldAdmin') {
        const response = await call(t, ['scontrol', 'release', id], {
          required: false,
        })
        if (!response.code || !held) owned = record.held = false
      }
      save()
    }
    await delay(900)
  }
  await call(t, ['scancel', id])
  return 1
}

/** Hold a new batch job until the run record contains its ID, then coordinate holds, cancellation and accounting. */
export async function runJob(run, s, record, argv, files, recordCommand) {
  const t = s.target,
    cwd = record.directory
  const save = () => write(join(run, s.qid, 'state.json'), record)
  const [mpi, ranks, nodes, partition, time] = resources(s)
  const name = 'dealiix-' + sha(basename(run) + ':' + s.qid).slice(0, 32)
  const script = scriptFor(run, s, argv)
  const args = [
    'sbatch',
    '--parsable',
    '--job-name=' + name,
    '--nodes=' + nodes,
    '--ntasks=' + (mpi ? ranks : 1),
    '--time=' + time,
    '--output=run.log',
    '--error=run.log',
    '--hold',
  ]
  if (partition) args.push('--partition=' + partition)
  recordCommand(
    run,
    s,
    cwd,
    'slurm',
    { ...files, 'job.sh': script },
    { sbatch: args }
  )
  record.slurm_job_name = name
  save()
  try {
    // Pass the script on stdin, so the file cannot be swapped before submission.
    const response = await call(t, args, { cwd, input: script })
    const id = response.stdout.toString().trim().split(';')[0]
    if (!/^\d+$/.test(id)) fail('slurm_error', 'Unexpected sbatch response')
    record.job_id = id
    save()
    const code = await monitor(run, s, record, save)
    if (code) {
      const failure = await call(t, ['cat', '.input-failure'], {
        cwd,
        required: false,
      })
      const [qid, reason] = failure.stdout.toString().trim().split(' ')
      if (qid && Object.values(s.inputs).some((b) => b.qid === qid))
        fail(
          reason === '1' ? 'missing_input' : 'invalid_file',
          'Unavailable batch input',
          qid
        )
    }
    return code
  } catch (e) {
    try {
      await cancelAdmission(t, name)
    } catch (secondary) {
      fail('slurm_cleanup_failed', e.message + '. ' + secondary.message)
    }
    throw e
  } finally {
    delete record.held
  }
}
