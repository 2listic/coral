import { openWorkflow } from './workflow.mjs'

// One dispatcher for all mock profiles. A host supplies storage, a clock and
// the simulated tasks in its registry. Nothing here depends on Node or a DOM.
export function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.keys(value)
        .sort()
        .filter((key) => value[key] !== undefined)
        .map((key) => JSON.stringify(key) + ':' + canonical(value[key]))
        .join(',') +
      '}'
    )
  return JSON.stringify(value)
}

function fail(code, message) {
  throw Object.assign(new Error(message), { code })
}

function recover(run, fingerprint) {
  if (run.fingerprint !== fingerprint)
    fail('request_conflict', 'Request key has a different payload')
  return run.status
}

export function dispatchMock(request, host) {
  const { operation } = request
  const { registry, store } = host
  const header = registry.__backend
  if (request.version !== 1)
    fail('incompatible_protocol', 'Expected execution protocol 1')
  if (!header.operations.includes(operation))
    fail('unsupported_operation', 'Operation not advertised by this profile')
  if (operation === 'describe') return host.describe()
  if (operation !== 'validate' && operation !== 'submit') {
    if (!request.run_id) return host.settings(request)
    const run = store.load(request.run_id)
    if (!run) fail('unknown_run', 'Run does not exist')
    return host.observe(run, request)
  }

  // A retry must recover the retained snapshot even after discovery changes.
  const key = operation === 'submit' && request.request_key
  const id = key && store.idForKey(key)
  const fingerprint = key && store.fingerprint(request)
  const prior = id && store.load(id)
  if (prior) return recover(prior, fingerprint)
  if (request.configuration_digest !== header.configuration_digest)
    fail('stale_configuration', 'Reload settings before submitting')

  const saved = request.network
  if (!saved.registries && request.registry_digest !== header.registry_digest)
    fail('stale_registry', 'Reload the registry before submitting')
  if (!saved.registries && !host.native)
    fail('invalid_network', 'This profile requires a saved workflow.')
  if (saved.registry && saved.registry !== header.id && !host.native)
    fail('invalid_network', 'Load a workflow for the active demo registry.')
  const { network, paths } = saved.registries
    ? openWorkflow(saved, registry)
    : { network: saved, paths: {} }
  let plan
  try {
    plan = host.prepare(network, paths)
  } catch (error) {
    if (paths[error.qualified_id]) error.node_path = paths[error.qualified_id]
    throw error
  }
  if (host.consent) host.consent(plan, paths, request)
  else if (request.accept_partial)
    fail('invalid_consent', 'No partial execution was offered')
  if (operation === 'validate') return host.validation(plan, paths)

  const run = host.start(network, plan)
  run.paths = paths
  run.document = saved
  for (const [k, node] of Object.entries(run.status.nodes))
    if (paths[k]) node.node_path = paths[k]
  if (id) {
    run.status.run_id = id
    run.fingerprint = fingerprint
  }
  // The filesystem adapter also handles a competing writer between load and insert.
  const winner = store.insert(run, key)
  return winner ? recover(winner, fingerprint) : run.status
}

export function mockDiagnostic(error) {
  const { code, message, partial, qualified_id, node_path } = error
  return {
    code: code ?? 'invalid_workflow',
    message: message ?? String(error),
    ...(partial && { partial }),
    ...(qualified_id && { qualified_id }),
    ...(node_path && { node_path }),
  }
}

export function memoryRunStore() {
  const runs = new Map()
  const keys = new Map()
  return {
    idForKey(key) {
      return keys.get(key) ?? 'run-' + crypto.randomUUID().replaceAll('-', '')
    },
    fingerprint: canonical,
    load: (id) => runs.get(id),
    insert(run, key) {
      const id = run.status.run_id
      const prior = runs.get(id)
      if (!prior) {
        runs.set(id, run)
        if (key) keys.set(key, id)
      }
      return prior
    },
  }
}
