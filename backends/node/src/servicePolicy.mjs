// Service limits belong to the orchestrator. coral-serve only transports requests.
import { isDeepStrictEqual } from 'node:util'
import { posix } from 'node:path'
import { at, entries, fail, map, object, read } from './core.mjs'
import { invalid, load, profile } from './configuration.mjs'

const archives = ['list_workflows', 'read_workflow', 'write_workflow']
const countFlags = ['-l', '-w', '-c']
function countOption(tree) {
  const program = at(tree, ['Executables', 'CountLines'])
  const args = program?.argv
  if (
    program?.binary?.value !== '/usr/bin/wc' ||
    !countFlags.includes(args?.[0]?.value) ||
    args[1]?.value !== '{inputs.document}' ||
    Object.keys(args).length !== 2
  )
    invalid('Demo editing requires the bundled CountLines executable')
  return args[0]
}

function demoSchema(tree, option) {
  if (tree === option)
    return {
      title: 'Counting mode',
      description: 'Count lines (-l), words (-w), or bytes (-c).',
      properties: { value: { enum: countFlags } },
    }
  if (!object(tree) || 'default_value' in tree)
    return { const: tree, readOnly: true }
  return {
    type: 'object',
    properties: map(tree, (child) => demoSchema(child, option)),
    required: Object.keys(tree),
    additionalProperties: false,
  }
}

function directoryGrants(file) {
  const document = read(file)
  const grants = document?.permissions
  if (
    !object(document) ||
    Object.keys(document).length !== 1 ||
    !Array.isArray(grants) ||
    !grants.length
  )
    invalid('Expected a nonempty permissions array')
  for (const grant of grants) {
    const { path, allow } = grant ?? {}
    if (
      !object(grant) ||
      Object.keys(grant).length !== 2 ||
      typeof path !== 'string' ||
      !posix.isAbsolute(path) ||
      posix.resolve(path) === '/' ||
      path.split('/').includes('..') ||
      /[\0\n\r]/.test(path) ||
      !Array.isArray(allow) ||
      !allow.length ||
      allow.some((right) => !['read', 'write', 'execute'].includes(right))
    )
      invalid(
        'Expected an absolute directory below / and read, write or execute permissions'
      )
  }
  return grants
}

function locationsFor(machine, grants) {
  const locations = []
  for (const [id, location] of entries(machine.locations)) {
    const { directory, label, writable } = location
    if (directory.split('/').includes('..')) continue
    const rights = grants?.flatMap(({ path, allow }) => {
      const rel = posix.relative(path, directory)
      return rel === '..' || rel.startsWith('../') ? [] : allow
    })
    if (!rights || rights.includes('read'))
      locations.push({
        id,
        label,
        writable: writable && (!rights || rights.includes('write')),
      })
  }
  return locations
}

export function servicePolicy(file, mode, permissions, request, overlay) {
  if (!file) invalid('A service policy requires --configuration FILE')
  const demo = mode === 'demo'
  const editable = mode === 'editable'
  const workflow = mode === 'workflow' || permissions !== undefined
  if (editable && (process.env.CORAL_HTTP_LOCAL ?? '1') !== '1')
    fail(
      'permission_denied',
      'Editable service mode requires a native server and a loopback origin'
    )

  // One exchange per process. Workers inherit only the machine-selected policy.
  delete process.env.CORAL_WORKFLOW_PROFILES
  delete process.env.CORAL_DIRECTORY_PERMISSIONS
  const grants =
    permissions === undefined ? undefined : directoryGrants(permissions)
  if (grants) process.env.CORAL_DIRECTORY_PERMISSIONS = JSON.stringify(grants)
  else if (workflow) process.env.CORAL_WORKFLOW_PROFILES = '1'
  const machine = load(file)
  function checkCandidate(candidate) {
    if (workflow) {
      if (
        Object.values(candidate.targets).some(
          (t) => t.endpoint || t.environment?.CORAL_PLUGINS
        )
      )
        invalid('Directory permissions require explicit plugin file paths')
      return
    }
    for (const [name, program] of entries(candidate.tree.Executables)) {
      if (name === '__extra') continue
      for (const [field, disabled] of [
        ['script_source', ''],
        ['endpoint', ''],
        ['script_directory', ''],
        ['instance_argv', 'false'],
      ])
        if ((program[field]?.value ?? disabled) !== disabled)
          invalid(
            'This service does not allow workflow-selected scripts or instance argv.',
            'Executables',
            name,
            field
          )
    }
    if (demo) {
      const expected = structuredClone(machine.tree)
      countOption(expected).value = countOption(candidate.tree).value
      if (!isDeepStrictEqual(candidate.tree, expected))
        invalid('Only the demo count setting can be changed')
    }
  }
  checkCandidate(machine)

  const operations = new Set([
    'describe',
    'validate',
    'submit',
    'status',
    'outputs',
    'artifact',
  ])
  if (demo || editable) operations.add('configure')
  if (editable)
    for (const op of [
      'discover_nodes',
      'inspect_discovered_nodes',
      'import_workflow_source',
    ])
      operations.add(op)
  const locations = workflow ? locationsFor(machine, grants) : []
  if (workflow)
    for (const op of ['logs', 'cancel', 'pause', 'resume', 'replay'])
      operations.add(op)
  if (locations.length) {
    operations.add('list_workflows')
    operations.add('read_workflow')
  }
  if (locations.some((l) => l.writable)) operations.add('write_workflow')

  const op = request.operation
  if (
    !operations.has(op) ||
    (op === 'configure' && request.validate_only && !editable)
  )
    fail(
      'unsupported_operation',
      'Operation unavailable in this service profile'
    )
  if (mode === 'fixed' && overlay)
    invalid('This service requires a fixed profile')
  if (archives.includes(op)) {
    const location = locations.find((l) => l.id === request.location_id)
    if (!location || (op === 'write_workflow' && !location.writable))
      fail('permission_denied', 'Workflow location unavailable')
    overlay = undefined
  }
  const config = overlay ? profile(overlay, machine) : machine
  if (overlay) {
    checkCandidate(config)
    if (['outputs', 'artifact'].includes(op) && config.root !== machine.root)
      invalid('Results must belong to the configured runs directory')
  }
  if (op === 'validate' || op === 'submit') {
    const linked = request.network.extensions?.linked_workflow_profiles ?? []
    if (!Array.isArray(linked))
      invalid('Expected an array of linked workflow profiles')
    for (const entry of linked) {
      if (mode === 'fixed' || !entry?.document)
        invalid('This service requires an allowed linked profile')
      checkCandidate(profile(entry.document, machine))
    }
  }
  if (!demo && !editable && request.configuration_digest === '')
    request.configuration_digest = config.digest

  function publish(header) {
    header.operations = header.operations.filter((op) => operations.has(op))
    delete header.configuration_file
    delete header.configuration_section_renames
    delete header.workflow_locations
    if (!editable)
      header.features = header.features.filter(
        (f) =>
          !f.startsWith('source_language:') &&
          f !== 'configure_validation' &&
          !(mode === 'fixed' && f === 'linked_workflow_profiles')
      )
    if (demo)
      header.configuration_schema = demoSchema(
        header.configuration,
        countOption(header.configuration)
      )
    if (workflow || mode === 'fixed') {
      header.configuration_digest = ''
      delete header.configuration
      delete header.configuration_schema
      if (!workflow) delete header.workflow_configuration
      if (locations.length) header.workflow_locations = locations
    }
  }
  return { machine, config, checkCandidate, publish }
}
