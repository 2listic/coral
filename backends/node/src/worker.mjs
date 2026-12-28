import { runBackend, submission } from './v1.mjs'
import { spawn } from 'node:child_process'
import {
  appendFileSync,
  closeSync,
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import {
  cached,
  context,
  fingerprint as signature,
  inputHashes,
  publish,
  reuse,
} from './artifacts.mjs'
import { directory, inputPath } from './bindings.mjs'
import { restricted } from './configuration.mjs'
import {
  diagnostic,
  digest,
  entries,
  fail,
  locked,
  map,
  read,
  sha,
  write,
} from './core.mjs'
import {
  call,
  get,
  invocation,
  mediated,
  preflight,
  streamCopy,
} from './machine.mjs'
import { command, materialize, resolved } from './materialize.mjs'
import { effectiveFiles, loadPlan } from './records.mjs'
import { evaluate, jsonValue } from './values.mjs'

const cancelled = (run) => existsSync(join(run, 'cancel'))
export const stageFile = (run, qid) => join(run, qid, 'state.json')
function mark(run, plan, id, state) {
  for (const path of [join(run, 'status'), plan.touch])
    if (path) writeFileSync(join(path, id + '.' + state), '')
}

export function terminate(pid, signal = 'SIGTERM') {
  if (Number.isSafeInteger(pid) && pid > 1)
    try {
      process.kill(process.platform === 'win32' ? pid : -pid, signal)
    } catch (e) {
      if (e.code !== 'ESRCH') throw e
    }
}

async function direct(run, s, record, argv) {
  const { cwd, argv: args } = invocation(s.target, argv, record.directory)
  const log = join(run, s.qid, 'run.log'),
    fd = openSync(log, 'w')
  let child
  try {
    child = spawn(args[0], args.slice(1), {
      cwd,
      detached: true,
      stdio: ['ignore', fd, fd],
    })
  } finally {
    closeSync(fd)
  }
  record.pid = child.pid
  write(stageFile(run, s.qid), record)
  let stopped = 0
  const timer = setInterval(() => {
    if (cancelled(run))
      terminate(child.pid, stopped++ >= 30 ? 'SIGKILL' : 'SIGTERM')
  }, 50)
  try {
    return await new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('close', (code) => resolve(code ?? -1))
    })
  } finally {
    clearInterval(timer)
    delete record.pid
    if (cwd && !mediated(s.target))
      copyFileSync(log, join(cwd, 'run.log'), constants.COPYFILE_EXCL)
  }
}

function recordCommand(run, s, dir, kind, files = {}, details = {}) {
  if (restricted()) return
  const inputs = map(files, (text, name) => {
    const file = join(run, 'inputs', s.qid, name)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
    return sha(text)
  })
  const ssh = invocation(s.target, []).argv.slice(0, -1)
  appendFileSync(
    join(run, 'commands.jsonl'),
    JSON.stringify({
      stage: s.key,
      kind,
      directory: dir,
      inputs,
      ssh,
      delegated: Boolean(s.target.delegated && !s.transfer),
      ...details,
    }) + '\n'
  )
}

async function put(t, path, data) {
  if (mediated(t)) {
    await call(t, ['mkdir', '-p', dirname(path)])
    await call(t, ['sh', '-c', 'cat > "$1"', 'sh', path], { input: data })
  } else {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, data)
  }
}

async function payload(run, plan, s, record, files, argv) {
  const { directory: dir } = record,
    t = s.target,
    id = basename(run)
  const pathOf = (b) => inputPath(b, id, t)
  const input = Object.values(s.inputs)[0]
  if (s.reader) {
    recordCommand(run, s, dir, 'internal')
    record.port_values = {
      Result: jsonValue(
        await get(input.target ?? t, pathOf(input)),
        s.choices.pointer.value,
        s.reader,
        s.domain,
        s.qid
      ),
    }
  } else if (s.runtime) {
    recordCommand(run, s, dir, 'internal')
    const [qid, port] = s.runtime
    const value = read(stageFile(run, qid)).port_values[port]
    const choices = structuredClone(s.choices)
    choices.value.value = String(value)
    Object.assign(
      record,
      evaluate(s.node.type, choices, plan.stages[qid].choices, s.qid)
    )
  } else if (s.transfer) {
    const dest = join(dir, Object.keys(s.outputs)[0]),
      src = pathOf(input)
    const local = !mediated(input.target) && !mediated(t)
    const commands = local
      ? [['cp', '--', src, dest]]
      : [
          invocation(input.target, ['cat', '--', src]).argv,
          invocation(t, ['sh', '-c', 'cat > "$1"', 'sh', dest]).argv,
        ]
    if (!restricted()) record.commands = commands
    if (local) copyFileSync(src, dest)
    else {
      const abort = new AbortController()
      const timer = setInterval(() => {
        if (cancelled(run)) abort.abort()
      }, 150)
      try {
        await streamCopy(commands, abort.signal)
      } finally {
        clearInterval(timer)
      }
    }
    recordCommand(run, s, dir, 'transfer', {}, { commands })
  } else if (t.delegated) {
    const network = JSON.parse(files['network.json'])
    let reply
    if (!t.endpoint) {
      files['.coral-request.json'] = submission(s, network)
      await put(
        t,
        join(dir, '.coral-request.json'),
        files['.coral-request.json']
      )
      argv = [
        'sh',
        '-c',
        'exec "$@" < .coral-request.json > .coral-response.json',
        'sh',
        ...argv,
      ]
      if (t.scheduler === 'slurm') {
        record.exit_code = await (
          await import('./slurm.mjs')
        ).runJob(run, s, record, argv, files, recordCommand)
      } else {
        recordCommand(run, s, dir, 'execute', files, { argv })
        record.exit_code = await direct(run, s, record, argv)
      }
      if (record.exit_code !== 0)
        fail(
          'process_failed',
          'Child backend exited with status ' + record.exit_code,
          s.qid
        )
      reply = await get(t, join(dir, '.coral-response.json'))
    }
    record.exit_code = await runBackend(
      s,
      network,
      () => cancelled(run),
      (state) => {
        write(join(run, s.qid, 'child.json'), state)
        for (const [key, node] of entries(state.nodes))
          if (/^[a-zA-Z0-9_-]+$/.test(key))
            mark(run, plan, s.qid + '_' + key, node.state)
      },
      reply
    )
  } else if (t.parameter_generator)
    recordCommand(run, s, dir, 'materialize', files)
  else {
    const ports = entries(t.ports?.outputs).filter(([, p]) => p.from)
    if (ports.some(([, p]) => p.from.stdout_json !== undefined))
      argv = ['sh', '-c', 'exec "$@" > .stdout.json', 'sh', ...argv]
    if (t.scheduler === 'slurm') {
      record.exit_code = await (
        await import('./slurm.mjs')
      ).runJob(run, s, record, argv, files, recordCommand)
    } else {
      recordCommand(run, s, dir, 'execute', files, { argv })
      record.exit_code = await direct(run, s, record, argv)
    }
    if (record.exit_code !== 0)
      fail(
        'process_failed',
        'Program exited with status ' + record.exit_code,
        s.qid
      )
    for (const [name, p] of ports) {
      const file = p.from.file
        ? t.ports.outputs[p.from.file].path
        : '.stdout.json'
      const bytes = await get(t, join(dir, file))
      record.port_values ??= {}
      record.port_values[name] = jsonValue(
        bytes,
        p.from.stdout_json ?? p.from.json_pointer,
        p.type,
        p.choices,
        s.qid
      )
    }
  }
  record.exit_code = 0
}

async function execute(run, plan, s) {
  const id = basename(run),
    { qid, target: t } = s,
    dir = directory(s, id)
  const record = {
    qualified_id: qid,
    state: 'running',
    directory: dir,
    remote: Boolean(t.ssh),
  }
  write(stageFile(run, qid), record)
  mark(run, plan, qid, 'running')
  try {
    for (const b of Object.values(s.inputs))
      if (b.collection) {
        const prior = read(stageFile(run, b.producer_qid))
        b.resolved_output = prior.declared_outputs[b.path]
        b.collection_digest = prior.collection_digest
      }
    await preflight(t)
    const hashes = await inputHashes(s, id)
    for (const [name, b] of entries(s.inputs))
      if (hashes[name]) mark(run, plan, b.qid, 'succeeded')
    const scalars = map(s.dependencies, ([key, port]) =>
      String(read(stageFile(run, key)).port_values[port])
    )
    const argv = command(s, id, scalars)
    const artifacts = effectiveFiles(run, s.key)
    const replay_context = await context(s, hashes, artifacts)
    if (
      plan.expected_fingerprints?.[s.key] &&
      digest(plan.expected_fingerprints[s.key]) !== digest(replay_context)
    )
      fail(
        'replay_input_changed',
        'The recorded context changed after admission',
        qid
      )
    const generated =
      t.parameter_generator && !entries(artifacts).length
        ? await materialize(s, id)
        : artifacts
    const files = resolved(s, id, generated)
    const fingerprint = signature(
      s,
      replay_context,
      hashes,
      scalars,
      t.parameter_generator ? files : generated
    )
    Object.assign(record, {
      input_hashes: hashes,
      replay_context,
      fingerprint,
      argv,
    })
    const hit = await cached(s, dirname(run), fingerprint)
    if (hit) {
      Object.assign(record, await reuse(s, hit, dir))
      recordCommand(run, s, record.directory, 'cached')
    } else {
      const folders = new Set([
        t.directory,
        dir,
        ...Object.keys(s.outputs).map((name) => dirname(join(dir, name))),
      ])
      if (t.delegated) folders.add(join(dir, 'status'))
      for (const folder of folders)
        if (mediated(t)) await call(t, ['mkdir', '-p', folder])
        else mkdirSync(folder, { recursive: true })
      for (const [name, data] of entries(files))
        await put(t, join(dir, name), data)
      if (!cancelled(run)) await payload(run, plan, s, record, files, argv)
      if (!cancelled(run) && entries(s.outputs).length) {
        if (
          Object.values(s.outputs).some((b) => b.location !== 'rundir') &&
          digest(await inputHashes(s, id)) !== digest(hashes)
        )
          fail('input_changed', 'An input changed during execution', qid)
        Object.assign(record, await publish(s, id))
      }
    }
  } catch (e) {
    record.error = diagnostic(e, 'execution_error')
    record.error.qualified_id ??= qid
  }
  record.state =
    cancelled(run) && record.error?.code !== 'slurm_cleanup_failed'
      ? 'cancelled'
      : record.error
        ? 'failed'
        : 'succeeded'
  if (record.state !== 'succeeded') delete record.port_values
  write(stageFile(run, qid), record)
  mark(run, plan, qid, record.state)
  for (const [name, b] of entries(s.outputs))
    if (record.state !== 'succeeded' || record.declared_outputs?.[name])
      mark(
        run,
        plan,
        b.qid,
        record.state === 'failed' && b.qid !== qid ? 'cancelled' : record.state
      )
  return record
}

async function schedule(run, plan) {
  const pending = new Set(Object.keys(plan.stages)),
    running = new Map(),
    finished = {}
  const exclusive = (key) =>
    plan.stages[key].choices.exclusive?.value === 'true'
  while (pending.size || running.size) {
    await locked(join(run, 'scheduling'), () => {
      const { pause, revision } = read(join(run, 'scheduling-request.json'))
      const stop = cancelled(run)
      const draining =
        pause &&
        [...running.keys()].some((key) => !read(stageFile(run, key)).held)
      const state = pause ? (draining ? 'draining' : 'paused') : 'active'
      const path = join(run, 'scheduling-state.json')
      if (
        !existsSync(path) ||
        read(path).state !== state ||
        read(path).revision !== revision
      )
        write(path, { state, revision })
      let barrier = [...running.keys()].some(exclusive)
      for (const key of pending) {
        const parents = plan.parents[key]
        const blocked = parents.some((p) =>
          ['failed', 'cancelled'].includes(finished[p]?.state)
        )
        const ready = parents.every((p) => finished[p])
        if (stop || blocked) {
          const r = { qualified_id: key, state: 'cancelled' }
          if (blocked)
            Object.assign(r, {
              outcome: 'blocked',
              error: {
                code: 'dependency_failed',
                message: 'A dependency did not complete',
                qualified_id:
                  parents.find((p) => finished[p]?.state === 'failed') ??
                  parents[0],
              },
            })
          finished[key] = r
          write(stageFile(run, key), r)
          mark(run, plan, key, r.state)
          pending.delete(key)
          continue
        }
        if (!ready || pause) continue
        const target = plan.stages[key].target
        const limited =
          target.environment_limit &&
          [...running.keys()].filter(
            (k) => plan.stages[k].target.host_name === target.host_name
          ).length >= target.environment_limit
        if (
          barrier ||
          (exclusive(key) && running.size) ||
          limited ||
          (plan.max_parallel_stages !== 0 &&
            running.size >= plan.max_parallel_stages)
        ) {
          barrier ||= exclusive(key)
          const file = stageFile(run, key),
            waiting_for = barrier ? 'exclusive stage' : 'parallel stage limit'
          if (!existsSync(file) || read(file).waiting_for !== waiting_for)
            write(file, { qualified_id: key, state: 'queued', waiting_for })
          continue
        }
        pending.delete(key)
        barrier = exclusive(key)
        running.set(
          key,
          execute(run, plan, plan.stages[key]).then((r) => {
            finished[key] = r
            running.delete(key)
          })
        )
      }
    })
    if (running.size || pending.size) await delay(35)
  }
  return finished
}

/** Claim the run once. A crash after the claim must never cause a second invocation of its executables. */
export async function worker(run) {
  const file = join(run, 'state.json')
  const state = read(file)
  if (state.state !== 'queued') return state
  try {
    writeFileSync(join(run, 'worker.started'), String(process.pid), {
      flag: 'wx',
    })
  } catch (e) {
    if (e.code === 'EEXIST') return read(file)
    throw e
  }
  const cancel = () => writeFileSync(join(run, 'cancel'), '')
  process.on('SIGTERM', cancel)
  process.on('SIGINT', cancel)
  state.state = 'running'
  write(file, state)
  try {
    const plan = loadPlan(run)
    if (!restricted()) writeFileSync(join(run, 'commands.jsonl'), '')
    const records = await schedule(run, plan)
    const failures = Object.values(records).filter(
      (r) => r.state !== 'succeeded'
    )
    const incomplete = [
      ...failures.map((r) => r.qualified_id),
      ...Object.keys(plan.excluded),
    ]
    const cleanup = failures.find(
      (r) => r.error?.code === 'slurm_cleanup_failed'
    )
    if (cancelled(run) && !cleanup) state.state = 'cancelled'
    else if (incomplete.length) {
      state.state = 'failed'
      state.error = {
        code: cleanup ? 'slurm_cleanup_failed' : 'run_failed',
        message: [
          'Nodes that did not complete: ' + incomplete.join(', '),
          ...failures.map((r) => r.error?.message),
        ].join('\n'),
      }
    } else state.state = 'succeeded'
  } catch (e) {
    state.state = 'failed'
    state.error = diagnostic(e, 'execution_error')
  } finally {
    write(file, state)
    process.off('SIGTERM', cancel)
    process.off('SIGINT', cancel)
  }
  return state
}
