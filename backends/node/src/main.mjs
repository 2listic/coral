import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import {
  configuration,
  defaultFile,
  load,
  profile,
  restricted,
} from './configuration.mjs'
import {
  check,
  compile,
  diagnostic,
  encode,
  fail,
  locked,
  object,
  read,
  write,
} from './core.mjs'
import { servicePolicy } from './servicePolicy.mjs'
import { registryFor } from './registry.mjs'

const settings = (configuration) => ({
  backend: { id: 'orchestrator' },
  configuration,
})
function requireCurrent(request, config) {
  if (request.configuration_digest !== config.digest)
    fail('stale_configuration', 'Refresh the active backend configuration')
}

async function configure(request, file, policy) {
  const save = async () => {
    requireCurrent(request, load(file))
    let candidate
    try {
      candidate = configuration(request.configuration)
      policy?.checkCandidate(candidate)
    } catch (e) {
      if (request.validate_only && e.problems)
        return { valid: false, problems: e.problems }
      throw e
    }
    if (request.validate_only) return { valid: true, problems: [] }
    const registry = await registryFor(candidate)
    write(file || defaultFile(), settings(candidate.tree))
    return registry
  }
  return request.validate_only ? save() : locked(file || defaultFile(), save)
}

async function dispatch(request, file, overlay, policy) {
  const op = request.operation
  if (op === 'configure') {
    if (overlay)
      fail('invalid_request', 'Use describe to validate a workflow profile')
    return configure(request, file, policy)
  }
  const machine =
    policy?.machine ??
    (!overlay || overlay.portable || restricted() ? load(file) : null)
  const config =
    policy?.config ?? (overlay ? profile(overlay, machine) : machine)
  if (op === 'describe')
    return registryFor(config, {
      embedded: Boolean(overlay),
      progress:
        (process.env.CORAL_REGISTRY_PROGRESS ??
          process.env.DEALIIX_REGISTRY_PROGRESS) === '1',
    })
  if (
    [
      'discover_nodes',
      'inspect_discovered_nodes',
      'resolve_files',
      'read_parameters',
      'write_parameters',
      'list_workflows',
      'read_workflow',
      'write_workflow',
      'import_workflow_source',
    ].includes(op)
  ) {
    requireCurrent(request, config)
    return (await import('./resources.mjs')).access(config, request)
  }
  if (op === 'export_run_bash' && restricted())
    fail('unsupported_operation', 'Run export disabled by machine policy')
  if (
    ![
      'validate',
      'submit',
      'status',
      'logs',
      'outputs',
      'cancel',
      'pause',
      'resume',
      'replay',
      'export_run_bash',
      'artifact',
    ].includes(op)
  )
    fail('unsupported_operation', 'Unsupported operation: ' + op)
  return (await import('./service.mjs')).service(
    config,
    request,
    () => machine ?? load(file)
  )
}

async function exchange(file, mode, permissions) {
  const reply = { version: 1 }
  try {
    let request
    try {
      request = JSON.parse(readFileSync(0, 'utf8'))
    } catch (e) {
      fail('invalid_request', e.message)
    }
    let overlay
    if (object(request) && 'backend_profile' in request) {
      check(
        'execution-service#/$defs/profiledRequest',
        request,
        'invalid_request'
      )
      overlay = request.backend_profile
      request = request.request
    }
    if (object(request) && 'version' in request && request.version !== 1)
      fail('incompatible_protocol', 'Expected execution protocol 1')
    check('execution-service#/$defs/request', request, 'invalid_request')
    reply.operation = request.operation
    const policy =
      mode || permissions !== undefined
        ? servicePolicy(file, mode, permissions, request, overlay)
        : undefined
    reply.result = await dispatch(request, file, overlay, policy)
    if (reply.result.__backend) policy?.publish(reply.result.__backend)
    check('execution-service#/$defs/response', reply, 'invalid_response')
  } catch (e) {
    delete reply.result
    reply.error = diagnostic(e)
  }
  return reply
}

async function main() {
  const options = Object.fromEntries(
    [
      'configuration',
      'plugin',
      'service-mode',
      'permissions',
      'registry-path',
      'workflow-json',
      'touch-dir',
      'limit',
      'cursor',
    ].map((k) => [k, { type: 'string' }])
  )
  options.plugin.short = 'p'
  let args
  try {
    args = parseArgs({ options, allowPositionals: true })
  } catch (e) {
    fail('invalid_arguments', e.message)
  }
  const {
    values: flags,
    positionals: [op, source, id, ...rest],
  } = args
  const file = flags.configuration ?? flags.plugin
  const mode = flags['service-mode']
  if (
    mode !== undefined &&
    (!['demo', 'workflow', 'editable', 'fixed'].includes(mode) ||
      flags.permissions !== undefined)
  )
    fail('invalid_arguments', 'Choose one service mode or a permissions file')
  if (op === 'exchange') return exchange(file, mode, flags.permissions)
  if (mode || flags.permissions !== undefined)
    fail('invalid_arguments', 'Service policies apply only to exchange')
  if (op === '_worker') {
    const { worker } = await import('./worker.mjs')
    process.exitCode = (await worker(source)).state === 'succeeded' ? 0 : 1
    return
  }
  if (op === 'compile-profile') {
    const data = read(source)
    if (!object(data))
      fail(
        'invalid_configuration',
        'Expected an object containing the profile sections'
      )
    return settings(configuration(compile(data)).tree)
  }
  if (!file) fail('invalid_arguments', '--configuration is required')
  const config = load(file)
  if (op === 'register') {
    write(
      flags['registry-path'] || 'node_types.json',
      await registryFor(config)
    )
    return
  }
  if (['validate', 'submit', 'run'].includes(op)) {
    if (Boolean(source) === 'workflow-json' in flags || id || rest.length)
      fail('invalid_arguments', 'Provide one workflow file or --workflow-json')
    const document = source ? read(source) : JSON.parse(flags['workflow-json'])
    if (!object(document))
      fail('invalid_input', 'The workflow JSON must be an object')
    return (await import('./service.mjs')).execute(
      config,
      op,
      document,
      flags['touch-dir']
    )
  }
  if (
    ![
      'status',
      'logs',
      'outputs',
      'cancel',
      'pause',
      'resume',
      'replay',
      'export-run-bash',
    ].includes(op) ||
    !source ||
    rest.length ||
    (id && op !== 'logs')
  )
    fail('invalid_arguments', 'Expected an operation and run ID')
  const result = await (
    await import('./service.mjs')
  ).inspect(config, {
    operation: op.replaceAll('-', '_'),
    run_id: source,
    qualified_id: id,
    cursor: flags.cursor,
    limit: flags.limit === undefined ? undefined : Number(flags.limit),
  })
  if (op === 'export-run-bash') {
    process.stdout.write(result.script)
    return
  }
  return result
}
try {
  const result = await main()
  if (result !== undefined) process.stdout.write(encode(result))
} catch (e) {
  process.stderr.write(encode({ error: diagnostic(e) }))
  process.exitCode = 1
}
