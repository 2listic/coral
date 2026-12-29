import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import {
  closeSync,
  cpSync,
  existsSync,
  mkdirSync,
  openSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cached, context, fingerprint, inputHashes } from './artifacts.mjs'
import { profile, restricted } from './configuration.mjs'
import {
  alive,
  order,
  digest,
  entries,
  fail,
  locked,
  read,
  sha,
  values,
  write,
} from './core.mjs'
import { planGraph } from './graph.mjs'
import { preflight } from './machine.mjs'
import { command, materialize, resolved } from './materialize.mjs'
import { effectiveFiles, loadPlan, savePlan } from './records.mjs'
import { registryFor } from './registry.mjs'
import {
  control,
  groupStates,
  initialNodes,
  locate,
  publicStatus,
  status,
} from './status.mjs'
import { stageFile, worker } from './worker.mjs'

async function prepare(config, document, request, machine) {
  if (request && request.configuration_digest !== config.digest)
    fail('stale_configuration', 'Refresh the active backend configuration')
  const association = document.backend_configuration
  if (request && association) {
    const expected = association.path
      ? association.digest
      : profile(association, machine).digest
    if (association.backend.id !== 'orchestrator' || expected !== config.digest)
      fail(
        'workflow_profile_mismatch',
        'Resolve the backend configuration associated with this workflow'
      )
  }
  const registry = await registryFor(config)
  const revision = registry.__backend.registry_digest
  if (request && !document.registries && request.registry_digest !== revision)
    fail('stale_registry', 'Refresh the active backend registry')
  const data = await planGraph(document, config, registry, {
    partial: Boolean(request),
    machine,
  })
  const { plan, paths } = data
  const verified = new Set()
  data.artifacts = {}
  for (const s of Object.values(plan.stages)) {
    try {
      const hashes = await inputHashes(s, null, true)
      for (const [name, v] of entries(hashes))
        if (v) verified.add(s.inputs[name].qid)
      const files = await materialize(s)
      data.artifacts[s.qid] = files
      command(s, 'run-preview')
      resolved(s, 'run-preview', files)
    } catch (e) {
      if (e.diagnostic) {
        e.diagnostic.qualified_id ??= s.qid
        if (paths[e.diagnostic.qualified_id])
          e.diagnostic.node_path = paths[e.diagnostic.qualified_id]
      }
      throw e
    }
  }
  plan.verified_inputs = [...verified]
  const unavailable = Object.values(plan.excluded).sort()
  if (unavailable.length) {
    if (unavailable.length === Object.keys(paths).length)
      fail(
        'target_unavailable',
        'No feasible nodes remain',
        Object.keys(plan.excluded)[0],
        { node_path: unavailable[0] }
      )
    const revisions = entries(data.linked).map(([id, r]) => [
      id,
      r.__backend.configuration_digest,
      r.__backend.registry_digest,
    ])
    const token = digest([
      document,
      request.registry_digest,
      revision,
      config.digest,
      unavailable,
      ...revisions,
    ])
    if (request.accept_partial !== token)
      fail(
        'partial_execution_available',
        'Some nodes and their dependents are unavailable. Run the remaining nodes?',
        undefined,
        { partial: { token, unavailable } }
      )
  } else if (request?.accept_partial)
    fail('invalid_consent', 'The partial execution offer is no longer current')
  return data
}

async function validation({ plan, paths, config, artifacts }) {
  const nodes = initialNodes(plan),
    reusable = new Set(),
    outputs = {}
  for (const id of order(Object.keys(plan.stages), plan.parents)) {
    const s = plan.stages[id]
    if (
      s.choices.run_policy?.value !== 'if_missing' ||
      !plan.parents[id].every((p) => reusable.has(p))
    )
      continue
    try {
      for (const b of Object.values(s.inputs))
        if (outputs[b.qid]) Object.assign(b, outputs[b.qid])
      const hashes = await inputHashes(s, 'run-preview')
      const hit = await cached(
        s,
        config.root,
        fingerprint(
          s,
          await context(s, hashes, artifacts[id]),
          hashes,
          {},
          s.target.parameter_generator
            ? resolved(s, 'run-preview', artifacts[id])
            : artifacts[id]
        )
      )
      if (!hit) continue
      reusable.add(id)
      nodes[id] = { qualified_id: id, state: 'succeeded', reused: true }
      for (const [name, path] of entries(hit.declared_outputs)) {
        const key = s.outputs[name].qid
        outputs[key] = {
          resolved_output: path,
          collection_digest: hit.collection_digest,
        }
        nodes[key] ??= { qualified_id: key, state: 'succeeded' }
      }
    } catch {
      /* Cache reuse is optional and rechecked at execution. */
    }
  }
  return locate({ valid: true, nodes: groupStates(nodes, plan, true) }, paths)
}

function allocate(root) {
  const run = join(root, 'run-' + randomUUID().replaceAll('-', ''))
  mkdirSync(root, { recursive: true })
  mkdirSync(run, { mode: 0o700 })
  mkdirSync(join(run, 'status'))
  write(join(run, 'scheduling-request.json'), { revision: 0, pause: false })
  return run
}

function create(
  { plan, network, document, registry, linked, config, artifacts, paths },
  touch
) {
  const run = allocate(config.root)
  if (touch) {
    plan.touch = resolve(touch)
    mkdirSync(plan.touch, { recursive: true })
  }
  write(join(run, 'network.json'), network)
  write(join(run, 'backend.config.json'), {
    backend: { id: 'orchestrator' },
    configuration: config.tree,
  })
  write(join(run, 'plan.json'), savePlan(plan))
  write(join(run, 'node-paths.json'), paths)
  write(join(run, 'submitted.json'), document)
  if (document.registries) {
    write(join(run, 'workflow.json'), document)
    write(join(run, 'registry.json'), registry)
    if (entries(linked).length)
      write(join(run, 'linked-registries.json'), linked)
  }
  for (const [id, files] of entries(artifacts)) {
    const folder = join(run, 'effective', id)
    mkdirSync(folder, { recursive: true })
    for (const [name, text] of entries(files)) {
      const file = join(folder, name)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, text)
    }
  }
  write(join(run, 'state.json'), { run_id: basename(run), state: 'queued' })
  return run
}

function workerCommand(run) {
  const command = [
    process.execPath,
    fileURLToPath(new URL('./main.mjs', import.meta.url)),
    '_worker',
    run,
  ]
  if (process.platform !== 'linux') return command

  // Electron leaves Chromium sockets and profile files open across exec on
  // Linux. Detaching changes the session but does not close those handles.
  // Close them before Node starts, preserving stdio, argv and the worker PID.
  // Bash -p skips startup files such as BASH_ENV. Pass arguments verbatim.
  return [
    '/bin/bash',
    '-p',
    '-c',
    `for path in /proc/self/fd/*; do
       fd=\${path##*/}
       if ((fd > 2)); then exec {fd}>&-; fi
     done
     exec "$@"`,
    'coral-worker',
    ...command,
  ]
}

async function launch(run) {
  await locked(join(run, 'launch'), async () => {
    if (
      read(join(run, 'state.json')).state !== 'queued' ||
      existsSync(join(run, 'worker.started'))
    )
      return
    const lease = join(run, 'launch.json')
    if (existsSync(lease) && alive(read(lease).pid)) return
    const log = openSync(join(run, 'worker.log'), 'a')
    try {
      const [executable, ...args] = workerCommand(run)
      const child = spawn(executable, args, {
        detached: true,
        stdio: ['ignore', log, log],
      })
      await new Promise((resolve, reject) => {
        child.once('spawn', resolve)
        child.once('error', reject)
      })
      write(lease, { pid: child.pid })
      child.unref()
    } finally {
      closeSync(log)
    }
  })
}

function find(config, id) {
  if (
    !/^run-[a-f0-9]{32}$/.test(id) ||
    !existsSync(join(config.root, id, 'state.json'))
  )
    fail('unknown_run', 'Unknown run ' + id)
  return join(config.root, id)
}

async function replay(source) {
  let qid
  try {
    const plan = read(join(source, 'plan.json'))
    if (read(join(source, 'state.json')).state !== 'succeeded')
      fail('replay_unavailable', 'Replay requires a successful run')
    plan.expected_fingerprints = {}
    plan.touch = null
    for (const s of Object.values(loadPlan(source).stages)) {
      qid = s.qid
      await preflight(s.target)
      const record = read(stageFile(source, qid))
      const expected = await context(
        s,
        await inputHashes(s, null),
        effectiveFiles(source, s.key)
      )
      if (digest(record.replay_context) !== digest(expected))
        fail('replay_unavailable', 'The recorded context changed', qid)
      plan.expected_fingerprints[s.key] = expected
    }
    const run = allocate(dirname(source))
    for (const name of [
      'effective',
      'backend.config.json',
      'network.json',
      'submitted.json',
      'workflow.json',
      'registry.json',
      'linked-registries.json',
      'node-paths.json',
    ])
      if (existsSync(join(source, name)))
        cpSync(join(source, name), join(run, name), { recursive: true })
    write(join(run, 'plan.json'), plan)
    write(join(run, 'state.json'), {
      run_id: basename(run),
      source_run_id: basename(source),
      state: 'queued',
    })
    return run
  } catch (e) {
    const id = e.diagnostic?.qualified_id ?? qid
    const paths = join(source, 'node-paths.json')
    const path = existsSync(paths) && read(paths)[id]
    fail('replay_unavailable', e.message, id, path ? { node_path: path } : {})
  }
}

function workflowKey(document, plan, original) {
  const copy = structuredClone(document)
  function strip(graph, prefix = '') {
    for (const [key, node] of entries(graph.nodes)) {
      const stage = plan.stages[node.qualified_id ?? prefix + key]
      if (!document.registries && stage && node.configuration) {
        const effective = values(stage.choices)
        const supplied = values(node.configuration)
        for (const [field, value] of entries(supplied))
          if (
            !original.workflow.nodes[key]?.configuration?.[field] &&
            Object.hasOwn(effective, field) &&
            digest(effective[field]) === digest(value)
          )
            delete supplied[field]
        if (entries(supplied).length) node.configuration = supplied
        else delete node.configuration
      }
      delete node.name
      delete node.position
      if (node.workflow) strip(node.workflow)
      if (node.value?.workflow) strip(node.value.workflow)
    }
  }
  strip(copy.workflow)
  return digest([
    copy.workflow,
    copy.extensions?.linked_workflow_profiles ?? [],
  ])
}

export async function inspect(config, r, wire = false) {
  let run = find(config, r.run_id)
  const op = r.operation
  if (op === 'replay') {
    run = await replay(run)
    await launch(run)
  }
  if (
    op === 'status' &&
    existsSync(join(run, 'launch.json')) &&
    !existsSync(join(run, 'worker.started'))
  )
    await launch(run)
  if (op === 'export_run_bash')
    return (await import('./bash.mjs')).exportRun(run)
  const plan = loadPlan(run),
    path = join(run, 'node-paths.json'),
    paths = existsSync(path) ? read(path) : {}
  if (op === 'status' && r.network) {
    const saved = read(
      ['submitted.json', 'workflow.json', 'network.json']
        .map((n) => join(run, n))
        .find(existsSync)
    )
    if (workflowKey(r.network, plan, saved) !== workflowKey(saved, plan, saved))
      fail(
        'run_workflow_mismatch',
        'The graph differs from this run’s workflow'
      )
  }
  if (['pause', 'resume', 'cancel'].includes(op)) await control(run, op)
  const state = await status(run, plan)
  if (['outputs', 'logs', 'artifact'].includes(op))
    return (await import('./results.mjs')).results(
      run,
      plan,
      state,
      paths,
      r,
      wire
    )
  return wire ? publicStatus(state, paths) : state
}

export async function execute(config, op, document, touch) {
  const data = await prepare(config, document)
  if (op === 'validate') return { valid: true }
  const run = create(data, touch)
  if (op === 'submit') await launch(run)
  else await worker(run)
  const state = locate(await status(run, data.plan), data.paths)
  if (op === 'run' && state.state !== 'succeeded')
    fail(
      state.error?.code ?? 'run_cancelled',
      state.error?.message ?? 'Run cancelled',
      undefined,
      { run_id: state.run_id }
    )
  return state
}

/** Check the requested workflow revision and serialize retries that share a request key. */
export async function service(config, r, machine) {
  // A saved unlimited run may now be subject to a finite machine limit.
  if (r.operation === 'replay' && restricted()) {
    const source = find(config, r.run_id)
    profile(read(join(source, 'backend.config.json')), machine())
  }
  if (!['submit', 'validate'].includes(r.operation))
    return inspect(config, r, true)
  const prepareCurrent = () =>
    prepare(
      config,
      r.network,
      r,
      r.network.backend_configuration?.portable ||
        r.network.extensions?.linked_workflow_profiles?.length
        ? machine()
        : config
    )
  if (r.operation === 'validate') return validation(await prepareCurrent())
  async function submit(marker) {
    if (marker && existsSync(marker)) {
      const previous = read(marker)
      if (previous.digest !== digest(r))
        fail(
          'request_conflict',
          'This request key already identifies another submission'
        )
      return find(config, previous.run_id)
    }
    const run = create(await prepareCurrent())
    if (marker) write(marker, { digest: digest(r), run_id: basename(run) })
    return run
  }
  const marker =
    r.request_key && join(config.root, '.requests', sha(r.request_key))
  const run = marker
    ? await locked(marker, () => submit(marker))
    : await submit()
  await launch(run)
  return inspect(config, { operation: 'status', run_id: basename(run) }, true)
}
