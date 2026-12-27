import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  alive,
  digest,
  entries,
  fail,
  locked,
  map,
  pick,
  read,
  write,
} from './core.mjs'
import { stageFile, terminate } from './worker.mjs'

export const terminal = (state) =>
  ['succeeded', 'failed', 'cancelled'].includes(state)
const record = (qualified_id, state, extra) => ({
  qualified_id,
  state,
  ...extra,
})
export function locate(result, paths) {
  function attach(error) {
    if (error && paths[error.qualified_id])
      error.node_path = paths[error.qualified_id]
  }
  attach(result.error)
  for (const [id, n] of entries(result.nodes)) {
    if (paths[id]) n.node_path = paths[id]
    attach(n.error)
  }
  return result
}

export function publicStatus(state, paths) {
  const result = pick(state, [
    'run_id',
    'revision',
    'state',
    'error',
    'cancellation_requested',
    'source_run_id',
    'scheduling',
  ])
  result.nodes = map(state.nodes, (n) =>
    pick(n, [
      'qualified_id',
      'state',
      'outcome',
      'error',
      'reused',
      'waiting_for',
      'input_value',
      'port_values',
    ])
  )
  return locate(result, paths)
}

export function initialNodes(plan) {
  const nodes = {}
  for (const id of [...plan.evaluated, ...plan.verified_inputs])
    nodes[id] = record(id, 'succeeded', plan.primitive_values[id])
  for (const [id, outcome] of entries(plan.skipped))
    nodes[id] = record(id, 'skipped', { outcome })
  return nodes
}

export function groupStates(
  nodes,
  plan,
  complete = false,
  started = new Set()
) {
  for (const [id, members] of plan.groups) {
    const children = members.map((k) => nodes[k]).filter(Boolean)
    if (!children.length || (complete && children.length !== members.length))
      continue
    let phase = [
      'failed',
      'running',
      'queued',
      'cancelled',
      'succeeded',
      'skipped',
    ].find((p) => children.some((c) => c.state === p))
    if (members.some((m) => started.has(m))) {
      started.add(id)
      if (phase === 'queued') phase = 'running'
    }
    const error = children.find((c) => c.state === 'failed' && c.error)?.error
    nodes[id] = record(id, phase, error ? { error } : {})
  }
  return nodes
}

export async function control(run, operation) {
  await locked(join(run, 'scheduling'), () => {
    if (
      terminal(read(join(run, 'state.json')).state) ||
      existsSync(join(run, 'cancel'))
    )
      return
    if (operation === 'cancel') {
      writeFileSync(join(run, 'cancel'), '')
      return
    }
    const path = join(run, 'scheduling-request.json'),
      pause = operation === 'pause'
    if (!existsSync(path))
      fail('pause_unavailable', 'This run does not support pause and resume')
    const old = read(path)
    if (old.pause !== pause) write(path, { revision: old.revision + 1, pause })
  })
}

async function collect(run, plan) {
  const file = join(run, 'state.json'),
    state = read(file)
  const lease = join(run, 'worker.started')
  // Older Python workers held flock and left an empty marker. Only a
  // recorded PID can be checked reliably by both implementations.
  const owner = existsSync(lease) ? Number(readFileSync(lease, 'utf8')) : 0
  const lost = !terminal(state.state) && owner && !alive(owner)
  if (lost) {
    state.state = 'failed'
    state.error = {
      code: 'worker_lost',
      message:
        'The execution worker exited before recording a terminal run state',
    }
    write(file, state)
  }
  const active = !terminal(state.state)
  if (active && existsSync(join(run, 'cancel')))
    state.cancellation_requested = true
  else if (active && existsSync(join(run, 'scheduling-request.json'))) {
    const req = read(join(run, 'scheduling-request.json')),
      path = join(run, 'scheduling-state.json')
    const ack = existsSync(path) ? read(path) : null
    state.scheduling =
      ack?.revision === req.revision
        ? ack
        : {
            revision: req.revision,
            state: req.pause
              ? 'draining'
              : req.revision
                ? 'resuming'
                : 'active',
          }
  }
  const nodes = initialNodes(plan),
    started = new Set(),
    fileErrors = {}
  const phases = ['queued', 'running', 'cancelled', 'succeeded', 'failed']
  for (const name of readdirSync(join(run, 'status'))) {
    const [id, phase] = name.split('.')
    if (phases.indexOf(phase) > phases.indexOf(nodes[id]?.state))
      nodes[id] = record(id, phase)
  }
  for (const s of Object.values(plan.stages)) {
    const id = s.qid,
      path = stageFile(run, id)
    const r = existsSync(path) ? read(path) : record(id, 'queued')
    if (lost && !terminal(r.state)) {
      if (r.slurm_job_name) {
        try {
          await (
            await import('./slurm.mjs')
          ).cancelAdmission(s.target, r.slurm_job_name)
        } catch (e) {
          state.error = { code: 'slurm_cleanup_failed', message: e.message }
          write(file, state)
        }
      }
      terminate(r.pid)
      Object.assign(r, {
        state: 'cancelled',
        error: { ...state.error, qualified_id: id },
      })
      write(path, r)
    }
    nodes[id] = r
    if (active && ['running', 'succeeded'].includes(r.state)) started.add(id)
    for (const b of Object.values(s.inputs ?? {}))
      if (active || !b.optional) nodes[b.qid] ??= record(b.qid, 'queued')
    for (const b of Object.values(s.outputs ?? {})) {
      if (b.qid !== id && ['failed', 'cancelled'].includes(r.state))
        nodes[b.qid] = record(b.qid, 'cancelled', {
          outcome: 'not_produced',
          error: {
            code: 'not_produced',
            message: 'Not produced: stage ' + id + ' ' + r.state + '.',
            qualified_id: id,
          },
        })
      else if (active || !b.optional) {
        nodes[b.qid] ??= record(b.qid, 'queued')
        if (nodes[b.qid].state === 'queued' && r.state === 'running')
          nodes[b.qid].state = 'running'
      }
    }
    if (
      r.state === 'failed' &&
      r.error?.qualified_id &&
      r.error.qualified_id !== id
    )
      fileErrors[r.error.qualified_id] = r.error
  }
  for (const [id, node_path] of entries(plan.excluded))
    nodes[id] = record(id, 'failed', {
      outcome: 'excluded',
      error: {
        code: 'target_unavailable',
        message: 'Excluded by the accepted preflight warning',
        qualified_id: id,
        node_path,
      },
    })
  for (const [id, error] of entries(fileErrors))
    nodes[id] = record(id, 'failed', { error })
  state.nodes = groupStates(nodes, plan, false, started)
  return state
}

/** Number changes to the public snapshot only. Repeated polls of the same state share a revision. */
export async function status(run, plan) {
  return locked(join(run, 'observation'), async () => {
    const state = await collect(run, plan),
      file = join(run, 'observation.json')
    const previous = existsSync(file) ? read(file) : { revision: 0 }
    const signature = digest(publicStatus(state, {}))
    state.revision = previous.revision + Number(signature !== previous.digest)
    if (state.revision !== previous.revision)
      write(file, { digest: signature, revision: state.revision })
    return state
  })
}
