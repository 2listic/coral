/** A backend node owns its own request stream and profile. */
import { setTimeout as delay } from 'node:timers/promises'
import { check, digest, entries, encode, fail } from './core.mjs'
import { call, environment } from './machine.mjs'
import { restricted } from './configuration.mjs'

async function exchange(t, operation, fields = {}, profile, timeout = 45000) {
  const request = { version: 1, operation, ...fields }
  const input = encode(
    profile ? { backend_profile: profile, request } : request
  )
  let reply
  if (t.endpoint) {
    if (restricted())
      fail(
        'invalid_configuration',
        'HTTP delegation requires a trusted local profile'
      )
    const response = await fetch(t.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: input,
      signal: AbortSignal.timeout(Math.max(1, timeout)),
      redirect: 'error',
    })
    if (!response.ok) fail('target_error', 'HTTP ' + response.status)
    reply = await response.json()
  } else {
    const chain = (process.env.CORAL_EXCHANGE_CHAIN || '')
      .split(' ')
      .filter(Boolean)
    const identity = digest([
      t.host_name,
      t.binary,
      t.environment,
      profile ?? null,
    ])
    if (chain.includes(identity))
      fail('invalid_configuration', 'Recursive backend configuration')
    const cmd = environment(t, [t.binary, 'exchange'], {
      CORAL_EXCHANGE_CHAIN: [...chain, identity].join(' '),
      CORAL_REGISTRY_PROGRESS: '0',
      DEALIIX_REGISTRY_PROGRESS: '0',
    })
    reply = JSON.parse((await call(t, cmd, { input, timeout })).stdout)
  }
  return checkedResult(reply, operation)
}
function checkedResult(reply, operation) {
  check('execution-service#/$defs/response', reply, 'invalid_response')
  if (reply.operation !== operation)
    fail('invalid_response', 'Unexpected operation in backend reply')
  if (reply.error) fail(reply.error.code, reply.error.message)
  return reply.result
}

export async function describeBackend(t, profile, timeout) {
  const registry = await exchange(t, 'describe', {}, profile, timeout)
  const missing = ['describe', 'validate', 'submit', 'status'].filter(
    (k) => !registry.__backend?.operations?.includes(k)
  )
  if (missing.length)
    fail('invalid_registry', 'Missing operations: ' + missing.join(', '))
  return registry
}

export function savedChildren(document, prefix = '', result = new Map()) {
  if (document.registries)
    for (const [key, n] of entries(document.workflow.nodes)) {
      if (n.kind === 'group')
        savedChildren(
          { ...document, workflow: n.workflow },
          prefix + key + '_',
          result
        )
      if (n.kind === 'delegated')
        result.set(prefix + key, {
          ...n.metadata,
          version: 1,
          registry: n.registry,
          registries: document.registries,
          workflow: n.workflow,
        })
    }
  return result
}

function requestRun(s, network, operation) {
  const { configuration_digest = '', registry_digest } = s.child_header
  return exchange(
    s.target,
    operation,
    { configuration_digest, registry_digest, network },
    network.backend_configuration
  )
}

// A binding overrides the submitted child copy, never the saved fallback.
function bindChildInputs(document, prefix, bindings) {
  if (!bindings?.size) return document
  const workflow = structuredClone(document.workflow)
  function apply(graph, scope) {
    for (const [key, node] of entries(graph.nodes)) {
      const qid = scope + '_' + key
      if (node.workflow) apply(node.workflow, qid)
      for (const { path, value } of bindings.get(qid) ?? []) {
        if (
          path.length === 1 &&
          path[0] === 'value' &&
          Object.hasOwn(node, 'value')
        ) {
          node.value = value
          if (!Object.hasOwn(node.configuration ?? {}, 'value')) continue
        }
        let section = (node.configuration ??= {})
        for (const part of path.slice(0, -1)) section = section[part] ??= {}
        section[path.at(-1)] = value
      }
    }
  }
  apply(workflow, prefix)
  return { ...document, workflow }
}

export async function validateBackend(s) {
  const network = s.child_document
    ? bindChildInputs(s.child_document, s.qid, s.childInputs)
    : s.node.value
  const profile = network.backend_configuration
  if (profile?.path)
    fail(
      'unresolved_workflow_link',
      'Resolve the child profile before submitting',
      s.qid
    )
  if (s.target.endpoint && s.target.scheduler === 'slurm')
    fail(
      'unsupported_feature',
      'Select MPI or Slurm inside the child workflow',
      s.qid
    )
  s.child_header = (
    profile ? await describeBackend(s.target, profile) : s.registry
  ).__backend
  const result = await requestRun(s, network, 'validate')
  if (!result.valid)
    fail('invalid_network', 'Child workflow failed validation', s.qid)
  return { 'network.json': encode(network) }
}

export function submission(s, network) {
  const { configuration_digest = '', registry_digest } = s.child_header
  const request = {
    version: 1,
    operation: 'submit',
    network,
    configuration_digest,
    registry_digest,
  }
  return encode(
    network.backend_configuration
      ? { backend_profile: network.backend_configuration, request }
      : request
  )
}

export async function runBackend(s, network, stop, update, reply) {
  let state = reply
      ? checkedResult(JSON.parse(reply), 'submit')
      : await requestRun(s, network, 'submit'),
    cancelled = false
  const run_id = state.run_id
  for (;;) {
    update(state)
    if (state.state === 'succeeded') return 0
    if (['failed', 'cancelled'].includes(state.state))
      fail(
        'child_failed',
        state.error?.message ?? 'Child run ' + run_id + ' ' + state.state,
        s.qid
      )
    const cancel =
      stop() && !cancelled && s.child_header.operations.includes('cancel')
    if (cancel) cancelled = true
    await delay(250)
    state = await exchange(
      s.target,
      cancel ? 'cancel' : 'status',
      { run_id },
      network.backend_configuration
    )
  }
}
