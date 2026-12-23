const executable = require('./executable.cjs')
const { createHash, randomUUID } = require('node:crypto')
const {
  existsSync,
  mkdirSync,
  readdirSync,
  linkSync,
  unlinkSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} = require('node:fs')
const { dirname, extname, join } = require('node:path')
const { homedir } = require('node:os')
const {
  definitions,
  leaf,
  identity,
  operations,
  version,
} = require('./definitions.cjs')
const { ajv, configurationDiagnostic, validator } = require('../conformance/schemas.cjs')
const { checkIdentity, fail, prepare } = require('./workflow.cjs')

const { openWorkflow } = require('../../protocol/workflow.mjs')
const terminal = new Set(['succeeded', 'failed', 'cancelled'])
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const outputMediaType = (name) =>
  ({
    '.vtk': 'application/vnd.vtk',
    '.vtu': 'application/vnd.vtk',
    '.pvtu': 'application/vnd.vtk',
    '.pvd': 'application/vnd.vtk',
    '.pvsm': 'application/vnd.paraview.state+xml',
    '.txt': 'text/plain',
  })[extname(name).toLowerCase()] ?? 'application/octet-stream'
const write = (path, document) => {
  const temporary = path + '.' + randomUUID()
  writeFileSync(temporary, JSON.stringify(document))
  renameSync(temporary, path)
}

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((key) => JSON.stringify(key) + ':' + canonical(value[key]))
        .join(',') +
      '}'
    )
  return JSON.stringify(value)
}

const digest = (value) =>
  'sha256:' + createHash('sha256').update(canonical(value)).digest('hex')

function values(tree) {
  return Object.fromEntries(
    Object.entries(tree)
      .filter(([key]) => key !== '__extra')
      .map(([key, entry]) => [
        key,
        typeof entry.value === 'string' ? entry.value : values(entry),
      ])
  )
}

const archiveOperations = ['list_workflows', 'read_workflow', 'write_workflow']

const { publicRegistry } = require('../../protocol/registry.mjs')

const configurationSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  required: ['Greeting'],
  properties: {
    Greeting: {
      type: 'object',
      required: ['value'],
      properties: { value: { type: 'string' } },
    },
    Archive: {
      type: 'object',
      required: ['value'],
      properties: { value: { enum: ['true', 'false'] } },
    },
  },
}
function discoverDefinitions(registry) {
  const { __backend, ...definitions } = registry
  const invalidRoot = configurationDiagnostic(__backend)
  if (invalidRoot)
    fail('invalid_configuration', `${__backend.id}: ${invalidRoot}`)

  const unavailable = new Map(
    Object.entries(__backend?.unavailable_targets ?? {})
  )
  const nodes = []
  for (const [type, definition] of Object.entries(definitions)) {
    const invalidTemplate = configurationDiagnostic(definition)
    if (invalidTemplate) {
      unavailable.set(type, invalidTemplate)
      continue
    }
    if (definition.value?.registry) {
      try {
        const child = discoverDefinitions(definition.value.registry)
        nodes.push([type, { ...definition, value: { registry: child } }])
      } catch (error) {
        if (error.code !== 'invalid_configuration') throw error
        unavailable.set(type, error.message)
      }
    } else nodes.push([type, definition])
  }
  if (!__backend && unavailable.size)
    fail(
      'invalid_configuration',
      [...unavailable].map(([type, reason]) => `${type}: ${reason}`).join(', ')
    )
  if (__backend) {
    nodes.push([
      '__backend',
      {
        ...__backend,
        ...(unavailable.size && {
          unavailable_targets: Object.fromEntries(unavailable),
        }),
      },
    ])
  }
  return Object.fromEntries(nodes)
}

function describe(configuration) {
  const invalid = configurationDiagnostic({
    configuration,
    configuration_schema: configurationSchema,
  })
  if (invalid) fail('invalid_configuration', invalid)

  const { __backend, ...nodes } = discoverDefinitions({
    __backend: identity,
    ...definitions(configuration),
  })
  const locations =
    configuration.Archive?.value === 'true'
      ? [
          { id: 'shared', label: 'Shared workflows', writable: true },
          { id: 'examples', label: 'Examples', writable: false },
        ]
      : []
  return {
    __backend: {
      ...__backend,
      configuration_digest: digest(configuration),
      registry_digest: digest(publicRegistry(nodes)),
      operations: operations.filter(
        (op) => locations.length || !archiveOperations.includes(op)
      ),
      workflow_locations: locations,
      ...(configuration.Hosts && {
        configuration_section_renames: [
          { path: ['Hosts'], references: [['Executables', '*', 'target']] },
          { path: ['Executables'] },
        ],
      }),
      configuration,
      configuration_schema: configurationSchema,
      configuration_file: true,
    },
    ...nodes,
  }
}

function queued(network, registry, resource, plan, source_run_id) {
  return {
    network,
    registry,
    resource,
    plan,
    started: [],
    status: {
      run_id: 'run-' + randomUUID().replaceAll('-', ''),
      state: 'queued',
      revision: 1,
      nodes: plan.nodes,
      scheduling: { state: 'active', revision: 0 },
      ...(source_run_id && { source_run_id }),
    },
  }
}

function workflowKey(network, run, authored) {
  const graph = structuredClone(network.workflow)
  const removePresentation = (workflow, prefix = '') => {
    for (const [key, node] of Object.entries(workflow.nodes)) {
      const id = prefix + key
      delete node.position
      delete node.name
      if (run.plan.work.includes(id)) {
        delete node.arguments
        delete node.inputs
        delete node.outputs
        const effective = values(run.plan.effective[id])
        const overrides = Object.fromEntries(
          Object.entries(values(node.configuration ?? {})).filter(
            ([field, value]) =>
              Object.hasOwn(authored[id] ?? {}, field) ||
              canonical(value) !== canonical(effective[field])
          )
        )
        delete node.configuration
        if (Object.keys(overrides).length) node.configuration = overrides
      }
      if (node.node_type === 'network') {
        delete node.value.date_time_utc
        removePresentation(node.value.workflow, id + '_')
      }
    }
  }
  removePresentation(graph)
  return digest(graph)
}

function authoredConfigurations(workflow, prefix = '') {
  const result = {}
  for (const [key, node] of Object.entries(workflow.nodes)) {
    const id = prefix + key
    result[id] = node.configuration
    if (node.node_type === 'network')
      Object.assign(
        result,
        authoredConfigurations(node.value.workflow, id + '_')
      )
  }
  return result
}

// Exercise the optional consent handshake on canonical workflows. Only the
// fixture knows which stages are unavailable. Clients see snapshot paths.
function checkConsent(plan, paths, saved, request, header, resource) {
  const excluded = new Set(plan.unavailable)
  if (!excluded.size) {
    if (request.accept_partial)
      fail('invalid_consent', 'No partial execution was offered')
    return
  }
  for (const id of excluded) {
    if (!paths[id])
      fail('unavailable', 'Partial execution requires a canonical workflow', id)
    for (const child of plan.dependents[id] ?? []) {
      if (plan.nodes[child].state !== 'skipped') excluded.add(child)
    }
  }
  const unavailable = [...excluded].map((id) => paths[id])
  const token = digest([
    saved,
    request.registry_digest,
    header.registry_digest,
    header.configuration_digest,
    resource,
    unavailable,
  ])
  if (request.accept_partial !== token)
    throw Object.assign(
      new Error('A solver is offline. Run the independent branches?'),
      {
        code: 'partial_execution_available',
        partial: { token, unavailable },
      }
    )
  for (const id of excluded) {
    Object.assign(plan.nodes[id], {
      state: 'failed',
      outcome: 'excluded',
      error: {
        code: 'unavailable',
        message: 'Excluded from partial execution',
        qualified_id: id,
        node_path: paths[id],
      },
    })
  }
  plan.work = plan.work.filter((id) => !excluded.has(id))
}

function advance(run, now) {
  const { status, plan } = run
  if (terminal.has(status.state)) return
  const setState = (id, state) => {
    status.nodes[id].state = state
    for (const file of plan.files[id] ?? []) status.nodes[file].state = state
  }
  if (status.cancellation_requested) {
    for (const [id, node] of Object.entries(status.nodes))
      if (!terminal.has(node.state) && node.state !== 'skipped')
        setState(id, 'cancelled')
    status.state = 'cancelled'
    delete status.scheduling
    return
  }
  const active = plan.work.find((id) => status.nodes[id].state === 'running')
  if (active) {
    const configuration = plan.effective[active]
    if (run.readyAt > now) return
    const error = executable.failure(plan, active)
    if (error) {
      const { qualified_id } = error
      status.nodes[active] = { ...status.nodes[active], state: 'failed', error }
      status.error = error
      const propagate = (source) => {
        for (const child of plan.dependents[source] ?? []) {
          const node = status.nodes[child]
          if (terminal.has(node.state) || node.state === 'skipped') continue
          const produced = plan.files[source]?.includes(child)
          if (child === qualified_id && produced) {
            Object.assign(node, { state: 'failed', error })
          } else {
            const outcome = produced ? 'not_produced' : 'blocked'
            Object.assign(node, {
              state: 'cancelled',
              outcome,
              error: {
                code: produced ? 'not_produced' : 'dependency_failed',
                message: 'Dependency ' + source + ' did not complete',
                qualified_id: source,
              },
            })
          }
          propagate(child)
        }
      }
      propagate(active)
    } else {
      const input = plan.transfers?.[active]
      if (input)
        for (const file of plan.files[active] ?? [])
          plan.contents[file] = plan.contents[input]
      setState(active, 'succeeded')
      const node = status.nodes[active]
      if (plan.executables?.[active]) {
        node.output_value = plan.executables[active].duration
        node.port_values = { Duration: node.output_value }
      }
      if (Object.hasOwn(plan.scales ?? {}, active)) {
        const { source, factor, offset } = plan.scales[active]
        node.input_value = status.nodes[source].output_value
        node.output_value = factor * node.input_value + offset
        node.port_values = { Result: node.output_value }
      }
      if (Object.hasOwn(plan.runtimeInputs ?? {}, active)) {
        node.input_value = status.nodes[plan.runtimeInputs[active]].output_value
        node.output_value = node.input_value
      }
      if (
        status.source_run_id &&
        configuration.run_policy?.value === 'if_missing'
      )
        status.nodes[active].reused = true
    }
  }
  const next = plan.work.find((id) => status.nodes[id].state === 'queued')
  if (!next) {
    status.state =
      status.error || plan.unavailable?.length ? 'failed' : 'succeeded'
    delete status.scheduling
  } else if (status.scheduling.state === 'draining') {
    status.scheduling.state = 'paused'
  } else if (status.scheduling.state !== 'paused') {
    status.scheduling.state = 'active'
    status.state = 'running'
    if (!active) {
      setState(next, 'running')
      ;(run.started ??= []).push(next)
      run.readyAt = now + (plan.executables?.[next]?.wait ?? 0)
    }
  }
}

const artifactContents = (plan, file) =>
  Buffer.from(plan.contents?.[file] ?? 'fixture\n')
const artifactRevision = (contents) =>
  createHash('sha256').update(contents).digest('hex')

function runOperation(run, request, now) {
  const { status, plan } = run
  switch (request.operation) {
    case 'status':
      advance(run, now())
      return status
    case 'pause':
    case 'resume': {
      const schedule = status.scheduling
      if (schedule) {
        const paused = ['paused', 'draining'].includes(schedule.state)
        if ((request.operation === 'pause') !== paused) {
          schedule.revision++
          schedule.state =
            request.operation === 'pause' ? 'draining' : 'resuming'
        }
      }
      return status
    }
    case 'cancel':
      if (!terminal.has(status.state)) {
        status.cancellation_requested = true
        delete status.scheduling
      }
      return status
    case 'logs': {
      const match = /^(\d{1,9})[.](\d{1,16})$/.exec(request.cursor ?? '0.0')
      if (!match) fail('invalid_cursor', 'Invalid log cursor')
      let index = Number(match[1]),
        offset = Number(match[2])
      let budget = request.limit ?? 65536
      const keys = run.started ?? []
      if (request.cursor && index >= keys.length)
        fail('invalid_cursor', 'Invalid log cursor')
      const logs = {}
      for (
        let count = 0;
        count < 64 && index < keys.length && budget >= 4;
        count++
      ) {
        const key = keys[index]
        const params = plan.effective[key]
        const bytes = Buffer.from(
          plan.executables?.[key]?.message ??
            params.Greeting?.value ??
            'Completed fixture step'
        )
        if (offset > bytes.length || (bytes[offset] & 0xc0) === 0x80)
          fail('invalid_cursor', 'Invalid byte offset in log cursor')
        let end = Math.min(offset + budget, bytes.length)
        // Start the next page at a UTF-8 character boundary.
        while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--
        logs[key] = bytes.toString('utf8', offset, end)
        budget -= end - offset
        if (end < bytes.length) {
          offset = end
          break
        }
        index++
        offset = 0
      }
      return {
        run_id: status.run_id,
        logs,
        next_cursor: index < keys.length ? index + '.' + offset : null,
      }
    }
    case 'outputs':
      return {
        run_id: status.run_id,
        outputs: Object.fromEntries(
          Object.entries(plan.files)
            .filter(([id]) => status.nodes[id].state === 'succeeded')
            .map(([id, files]) => [
              id,
              files.map((file) => {
                const name = plan.effective[file].path.value
                return {
                  name,
                  media_type: outputMediaType(name),
                  artifact_revision: artifactRevision(
                    artifactContents(plan, file)
                  ),
                }
              }),
            ])
        ),
      }
    case 'artifact': {
      const { qualified_id, name, offset } = request
      const file = plan.files[qualified_id]?.find(
        (id) => plan.effective[id].path.value === name
      )
      if (!file || status.nodes[file].state !== 'succeeded')
        fail('unknown_output', 'Artifact is not available', qualified_id)
      const contents = artifactContents(plan, file)
      const revision = artifactRevision(contents)
      if (request.artifact_revision && request.artifact_revision !== revision)
        fail(
          'artifact_changed',
          'Artifact changed during the read',
          qualified_id
        )
      const chunk = contents.subarray(offset, offset + 3)
      return {
        name,
        media_type: outputMediaType(name),
        artifact_revision: revision,
        data: chunk.toString('base64'),
        next_offset:
          offset + chunk.length < contents.length
            ? offset + chunk.length
            : null,
      }
    }
  }
}

function archive(profilePath, header, request) {
  if (request.configuration_digest !== header.configuration_digest)
    fail('stale_configuration', 'Reload the active backend configuration')
  const location = header.workflow_locations.find(
    ({ id }) => id === request.location_id
  )
  if (!location)
    fail('unknown_workflow_location', 'Select a configured workflow location')
  const directory = join(profilePath + '.workflows', location.id)
  mkdirSync(directory, { recursive: true })
  const validName = (name) =>
    /^[A-Za-z0-9_][A-Za-z0-9_. -]*\.json$/u.test(name) && !/[\r\n]/u.test(name)
  const stored = (name) => {
    try {
      return readFileSync(join(directory, name))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      return null
    }
  }
  const entry = (name, data) => ({
    name,
    revision: 'sha256:' + createHash('sha256').update(data).digest('hex'),
  })
  const parseNetwork = (data) => {
    try {
      const document = JSON.parse(data)
      return validator(document.registries ? 'workflow-v1' : 'network')(
        document
      )
        ? document
        : undefined
    } catch {
      return undefined
    }
  }
  if (request.operation === 'list_workflows') {
    const entries = []
    const files = readdirSync(directory, { withFileTypes: true })
      .filter((file) => file.isFile() && validName(file.name))
      .map(({ name }) => name)
      .sort()
    for (const name of files) {
      const data = stored(name)
      if (data && data.length <= 4 * 1024 * 1024 && parseNetwork(data))
        entries.push(entry(name, data))
    }
    return { entries }
  }
  const name = request.workflow_name
  if (!validName(name))
    fail('invalid_workflow_name', 'Expected a workflow JSON basename')
  const previous = stored(name)
  if (request.operation === 'read_workflow') {
    if (previous === null) fail('workflow_not_found', 'Workflow does not exist')
    if (previous.length > 4 * 1024 * 1024)
      fail('workflow_too_large', 'Workflow exceeds 4 MiB')
    const network = parseNetwork(previous)
    if (!network) fail('invalid_network', 'Expected a workflow document')
    return { ...entry(name, previous), network }
  }
  if (!location.writable)
    fail('workflow_read_only', 'This location is read-only')
  const current = previous === null ? null : entry(name, previous).revision
  if (request.expected_revision !== current)
    fail('workflow_conflict', 'Workflow changed or already exists')
  const contents = JSON.stringify(request.network)
  if (Buffer.byteLength(contents) > 4 * 1024 * 1024)
    fail('workflow_too_large', 'Workflow exceeds 4 MiB')
  const destination = join(directory, name)
  if (current === null) {
    const temporary = join(directory, '.' + randomUUID())
    writeFileSync(temporary, contents)
    try {
      linkSync(temporary, destination)
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      fail('workflow_conflict', 'Workflow already exists')
    } finally {
      unlinkSync(temporary)
    }
  } else {
    write(destination, request.network)
  }
  return entry(name, contents)
}

function currentParameters(directory) {
  mkdirSync(directory, { recursive: true })
  const revisions = readdirSync(directory).filter((entry) =>
    /^\d+$/.test(entry)
  )
  const version = revisions.reduce(
    (latest, entry) => Math.max(latest, Number(entry)),
    0
  )
  const revision = String(version)
  const parameters = version
    ? read(join(directory, revision))
    : {
        Greeting: leaf('hello'),
        'Time step': leaf('0.001'),
      }
  return { parameters, revision }
}

function preserveDefaults(previous, edited) {
  return Object.fromEntries(
    Object.entries(edited).map(([key, value]) => {
      const old = previous[key]
      if (
        !old ||
        typeof old !== 'object' ||
        !value ||
        typeof value !== 'object'
      )
        return [key, value]
      if (typeof value.value === 'string')
        return [
          key,
          typeof old.value === 'string'
            ? { ...value, default_value: old.default_value }
            : value,
        ]
      return [key, preserveDefaults(old, value)]
    })
  )
}

function accessParameters(profilePath, header, request) {
  if (request.configuration_digest !== header.configuration_digest)
    fail('stale_configuration', 'Reload the active backend configuration')
  if (!['mock::Child', 'mock::Controls'].includes(request.target_type))
    fail('unknown_parameter_target', 'Unknown parameter owner')
  if (request.resource_id !== 'demo-controls')
    fail('unknown_resource', 'Unknown parameter resource')

  const directory = profilePath + '.parameters'
  const current = currentParameters(directory)
  const { revision } = current
  if (request.operation === 'read_parameters') return current
  if (request.expected_revision !== revision)
    fail('parameter_conflict', 'Parameters changed. Reopen them before saving.')
  const next = String(Number(revision) + 1)
  const temporary = join(directory, randomUUID())
  writeFileSync(
    temporary,
    JSON.stringify(preserveDefaults(current.parameters, request.parameters)),
    { flag: 'wx' }
  )
  try {
    linkSync(temporary, join(directory, next))
  } catch (error) {
    if (error.code === 'EEXIST')
      fail(
        'parameter_conflict',
        'Parameters changed. Reopen them before saving.'
      )
    throw error
  } finally {
    unlinkSync(temporary)
  }
  return { revision: next }
}

function dispatch(profilePath, request, useDefaults, now) {
  const profile =
    useDefaults && !existsSync(profilePath)
      ? { backend: identity, configuration: { Greeting: leaf('hello') } }
      : read(profilePath)
  if (!validator('backend-settings')(profile))
    fail('invalid_configuration', 'Expected tagged backend settings')
  checkIdentity(profile.backend, identity)
  const registry = describe(profile.configuration)
  const header = registry.__backend
  if (!header.operations.includes(request.operation))
    fail('unsupported_operation', 'Operation not advertised by this profile')
  if (archiveOperations.includes(request.operation))
    return archive(profilePath, header, request)
  if (
    request.operation === 'read_parameters' ||
    request.operation === 'write_parameters'
  )
    return accessParameters(profilePath, header, request)
  const resource = () =>
    currentParameters(profilePath + '.parameters').parameters
  const runDirectory = profilePath + '.runs'
  const saveRun = (run) => {
    mkdirSync(runDirectory, { recursive: true })
    write(join(runDirectory, run.status.run_id + '.json'), run)
    return run.status
  }

  switch (request.operation) {
    case 'describe':
      return publicRegistry(registry)
    case 'resolve_files': {
      if (request.configuration_digest !== header.configuration_digest)
        fail(
          'stale_configuration',
          'Reload settings before resolving connected files'
        )
      const target = registry[request.target_type]
      if (target?.configuration_preview)
        return {
          inherited_configuration: {
            log_message: target.configuration.log_message,
          },
          message: 'Greeting from the active mock profile',
        }
      const formats = target?.file_references
      if (!formats) fail('unknown_file_target', 'Select a delegated fixture')
      const choices = []
      for (const side of ['inputs', 'outputs']) {
        for (const [index, port] of (
          request.connections['file_' + side] ?? []
        ).entries()) {
          const key = port.port_id ?? side.slice(0, -1) + '-file-' + (index + 1)
          for (const peer of request.connections[side][key] ?? []) {
            const name = port.id ?? peer.configuration?.path?.value
            if (name)
              choices.push({
                token: formats[side].replace('{id}', () => name),
                label: name,
              })
          }
        }
      }
      return {
        choices,
        valid: [...new Set(choices.map((entry) => entry.token))],
      }
    }
    case 'configure': {
      if (request.validate_only)
        fail('unsupported_operation', 'Configuration checks are unavailable')
      if (request.configuration_digest !== header.configuration_digest)
        fail('stale_configuration', 'Reload settings before editing')
      const configuration = preserveDefaults(
        profile.configuration,
        request.configuration
      )
      const described = publicRegistry(describe(configuration))
      write(profilePath, { ...profile, configuration })
      return described
    }
    case 'migrate': {
      const network = structuredClone(request.document)
      if (!validator('network')(network))
        fail('invalid_network', 'Unrecognized workflow document')
      const changes = []
      if (!network.backend) {
        network.backend = identity
        changes.push('Added backend identity')
      }
      prepare(network, registry, resource())
      return { network, changes }
    }
    case 'validate':
    case 'submit': {
      let runFile
      const fingerprint = digest(request)
      if (request.operation === 'submit' && request.request_key) {
        const runId = 'run-' + digest(request.request_key).slice(7, 39)
        runFile = join(runDirectory, runId + '.json')
        try {
          const prior = read(runFile)
          if (prior.fingerprint !== fingerprint)
            fail('request_conflict', 'Request key has a different payload')
          return prior.status
        } catch (error) {
          if (error.code !== 'ENOENT') throw error
        }
      }
      if (request.configuration_digest !== header.configuration_digest)
        fail('stale_configuration', 'Reload settings before submitting')
      const saved = request.network
      let paths = {}
      if (saved.registries) {
        const decoded = openWorkflow(saved, registry)
        request = { ...request, network: decoded.network }
        paths = decoded.paths
      }
      if (
        !saved.registries &&
        request.registry_digest !== header.registry_digest
      )
        fail('stale_registry', 'Reload the registry before submitting')
      const snapshot = resource()
      let plan
      try {
        plan = prepare(request.network, registry, snapshot)
      } catch (error) {
        if (paths[error.qualified_id])
          error.node_path = paths[error.qualified_id]
        throw error
      }
      checkConsent(plan, paths, saved, request, header, snapshot)
      if (request.operation === 'submit') {
        const run = queued(request.network, registry, snapshot, plan)
        run.paths = paths
        run.document = saved
        for (const [k, v] of Object.entries(run.status.nodes))
          if (paths[k]) v.node_path = paths[k]
        if (!runFile) return saveRun(run)
        mkdirSync(runDirectory, { recursive: true })
        run.status.run_id = 'run-' + digest(request.request_key).slice(7, 39)
        run.fingerprint = fingerprint
        const temp = join(runDirectory, '.' + randomUUID())
        write(temp, run)
        try {
          linkSync(temp, runFile)
        } catch (err) {
          if (err.code !== 'EEXIST') throw err
          const prior = read(runFile)
          if (prior.fingerprint !== fingerprint)
            fail('request_conflict', 'Request key has a different payload')
          return prior.status
        } finally {
          unlinkSync(temp)
        }
        return run.status
      }
      return {
        valid: true,
        nodes: Object.fromEntries(
          Object.entries(plan.nodes)
            .filter(([, node]) => ['succeeded', 'skipped'].includes(node.state))
            .map(([key, node]) => [
              key,
              { ...node, ...(paths[key] && { node_path: paths[key] }) },
            ])
        ),
      }
    }
  }

  let run
  try {
    run = read(join(runDirectory, request.run_id + '.json'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    fail('unknown_run', 'Run does not exist')
  }
  if (request.operation === 'replay') {
    if (run.status.state !== 'succeeded')
      fail('replay_unavailable', 'Replay requires a successful run')
    const replay = queued(
      run.network,
      run.registry,
      run.resource,
      prepare(run.network, run.registry, run.resource),
      run.status.run_id
    )
    replay.paths = run.paths
    replay.document = run.document
    for (const [k, v] of Object.entries(replay.status.nodes))
      if (run.paths?.[k]) v.node_path = run.paths[k]
    return saveRun(replay)
  }
  if (request.operation === 'status' && request.network) {
    if (request.network.registries) {
      const decoded = openWorkflow(request.network, run.registry)
      if (
        run.document?.registries &&
        canonical(decoded.paths) !== canonical(run.paths)
      )
        fail('run_workflow_mismatch', 'Node identities differ')
      request = { ...request, network: decoded.network }
    }
    const authored = authoredConfigurations(run.network.workflow)
    if (
      workflowKey(run.network, run, authored) !==
      workflowKey(request.network, run, authored)
    )
      fail(
        'run_workflow_mismatch',
        "The graph differs from this run's workflow"
      )
  }
  if (request.node_path) {
    const key = Object.keys(run.paths ?? {}).find(
      (k) => canonical(run.paths[k]) === canonical(request.node_path)
    )
    if (key === undefined) fail('unknown_node', 'Unknown artifact producer')
    request = { ...request, qualified_id: key }
  }
  const previous = canonical(run.status)
  const result = runOperation(run, request, now)
  if (
    Object.keys(run.paths ?? {}).length &&
    ['logs', 'outputs'].includes(request.operation)
  )
    result.node_paths = Object.fromEntries(
      Object.keys(result[request.operation])
        .filter((k) => run.paths[k])
        .map((k) => [k, run.paths[k]])
    )
  if (result.error?.qualified_id && run.paths?.[result.error.qualified_id])
    result.error.node_path = run.paths[result.error.qualified_id]
  for (const v of Object.values(result.nodes ?? {})) {
    if (v.error && run.paths?.[v.error.qualified_id])
      v.error.node_path = run.paths[v.error.qualified_id]
  }
  if (
    ['status', 'pause', 'resume', 'cancel'].includes(request.operation) &&
    previous !== canonical(run.status)
  ) {
    run.status.revision++
    saveRun(run)
  }
  return result
}

async function exchange(profilePath, { now = Date.now } = {}) {
  const useDefaults = profilePath === undefined
  profilePath = useDefaults
    ? join(
        process.env.XDG_CONFIG_HOME || join(homedir(), '.config'),
        'dealiix/mock.json'
      )
    : profilePath
  const requestSchema = validator('execution-service', '#/$defs/request')
  const responseSchema = validator('execution-service', '#/$defs/response')
  const response = { version }
  try {
    if (!useDefaults) profilePath = realpathSync(profilePath)
    let request
    try {
      request = JSON.parse(readFileSync(0, 'utf8'))
    } catch {
      fail('invalid_request', 'Expected one JSON request')
    }
    if (Object.hasOwn(request ?? {}, 'version') && request.version !== version)
      fail('incompatible_protocol', 'Expected execution protocol ' + version)
    if (!requestSchema(request))
      fail('invalid_request', ajv.errorsText(requestSchema.errors))
    response.operation = request.operation
    const writes = [
      'configure',
      'write_workflow',
      'write_parameters',
      'submit',
      'status',
      'pause',
      'resume',
      'cancel',
      'replay',
    ]
    if (writes.includes(request.operation)) {
      // The mock advances its run records on status polls as well as on controls.
      if (useDefaults)
        mkdirSync(dirname(profilePath), { recursive: true, mode: 0o700 })
      const release = await require('proper-lockfile').lock(profilePath, {
        realpath: false,
        retries: { retries: 50, minTimeout: 10, maxTimeout: 100 },
      })
      try {
        response.result = dispatch(profilePath, request, useDefaults, now)
      } finally {
        await release()
      }
    } else {
      response.result = dispatch(profilePath, request, useDefaults, now)
    }
    if (
      request.operation === 'describe' &&
      process.env.DEALIIX_REGISTRY_PROGRESS === '1'
    ) {
      const { __backend, ...nodes } = response.result
      const chunks = [
        { bool: nodes.bool },
        Object.fromEntries(
          Object.entries(nodes).filter(([type]) => type !== 'bool')
        ),
      ]
      for (const [completed, batch] of chunks.entries()) {
        const progress = {
          version,
          backend: { id: __backend.id },
          completed,
          total: 1,
          nodes: batch,
        }
        if (
          !validator('execution-service', '#/$defs/registryProgress')(progress)
        )
          throw new Error('Invalid mock registry progress')
        process.stderr.write(
          'dealiix-registry-progress ' + JSON.stringify(progress) + '\n'
        )
      }
    }
  } catch (error) {
    if (typeof error.code !== 'string') throw error
    response.error = { code: error.code, message: error.message }
    if (error.partial) response.error.partial = error.partial
    if (error.qualified_id) response.error.qualified_id = error.qualified_id
    if (error.node_path) response.error.node_path = error.node_path
  }
  if (!responseSchema(response))
    throw new Error(ajv.errorsText(responseSchema.errors))
  process.stdout.write(JSON.stringify(response) + '\n')
}

module.exports = { exchange }
