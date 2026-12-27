import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { publicRegistry } from '../../../protocol/registry.mjs'
import { configurationSchema, restricted } from './configuration.mjs'
import {
  CONTROL,
  FILE,
  SELECTION,
  TRANSFER,
  check,
  digest,
  editors,
  entries,
  fail,
  files,
  jsonText,
  leaf,
  map,
  pick,
  readers,
} from './core.mjs'
import {
  accessible,
  call,
  environment,
  get,
  lookup,
  mediated,
  preflight,
} from './machine.mjs'
import { checkValues } from './values.mjs'

const operations = [
  'describe',
  'discover_nodes',
  'inspect_discovered_nodes',
  'configure',
  'validate',
  'submit',
  'status',
  'logs',
  'outputs',
  'cancel',
  'pause',
  'resume',
  'replay',
  'import_workflow_source',
  'export_run_bash',
  'artifact',
  'read_parameters',
  'write_parameters',
  'resolve_files',
]
const runPolicy = () =>
  leaf(
    'always',
    '[Selection always|if_missing ]',
    'Reuse permanent outputs if their checksums and the effective inputs match a successful run.'
  )
function header(config, embedded) {
  const sections = [
    'Hosts',
    'Executables',
    ...('Parameters' in config.tree ? ['Parameters'] : []),
  ]
  const renames = sections.map((k) => ({
    path: [k],
    key_pattern: configurationSchema.properties[k].propertyNames.pattern,
  }))
  renames[0].references = sections.slice(1).map((k) => [k, '*', 'target'])
  const locations = entries(config.locations).map(([id, l]) => ({
    id,
    label: l.label,
    writable: l.writable,
  }))
  const ops = operations.filter(
    (op) => op !== 'export_run_bash' || !restricted()
  )
  if (locations.length) ops.push('list_workflows', 'read_workflow')
  if (locations.some((l) => l.writable)) ops.push('write_workflow')
  const features = [
    'linked_workflow_profiles',
    ...(embedded ? [] : ['configure_validation']),
    'source_language:bash',
  ]
  if (Object.values(config.targets).some((t) => t.python_plugins))
    features.push('source_language:python')
  return {
    id: 'orchestrator',
    version: '1',
    operations: ops,
    configuration_section_renames: renames,
    workflow_locations: locations,
    configuration_digest: config.digest,
    configuration: config.tree,
    configuration_schema: configurationSchema,
    configuration_file: true,
    workflow_configuration: true,
    features,
  }
}

const filePort = (name, fields) => ({ type: FILE, name, ...fields })
const builtin = { node_type: 'void_function', palette_section: 'Orchestrator' }
function builtins(config) {
  const result = {}
  for (const [type, scalar, value, pattern, display_name] of [
    ['bool', 'boolean', 'false', '[Bool]', 'bool'],
    [
      'int',
      'integer',
      '0',
      '[Integer range -2147483648...2147483647 (inclusive)]',
    ],
    [
      'unsigned int',
      'integer',
      '0',
      '[Integer range 0...4294967295 (inclusive)]',
    ],
    ['double', 'number', '0', '[Double]'],
    ['std::string', 'string', '', '[Anything]', 'string'],
  ]) {
    result[type] = {
      scalar,
      node_type: 'elementary_constructor',
      inputs: { value: { name: 'value', type, configuration_path: ['value'] } },
      outputs: { result: { name: 'result', type } },
      value,
      configuration_exposable: true,
      configuration: editors({
        value: leaf(
          value,
          pattern,
          'Value used when the input is disconnected.'
        ),
        output_value: leaf(
          '{value}',
          undefined,
          'Expression used to compute the typed output.'
        ),
      }),
      ...(display_name ? { display_name } : {}),
    }
  }
  for (const [key, type] of entries(readers)) {
    result[key] = {
      ...builtin,
      display_name: 'Read JSON field',
      supports_run_when: true,
      overload_group: 'Read JSON field',
      variant_name: type === 'std::string' ? 'string' : type,
      inputs: { 'Input file': filePort('Input file') },
      outputs: {
        Result: {
          name: 'Result',
          type,
          runtime_value: true,
          ...(type === 'selection' ? { choices: config.options } : {}),
        },
      },
      configuration: editors({
        pointer: leaf(
          '/result',
          undefined,
          'JSON Pointer. Use an empty pointer for the entire document.'
        ),
      }),
    }
  }
  const base = {
    path: leaf('', undefined, 'Path relative to the selected directory.'),
    input_file: leaf('true', '[Bool]', 'The file is read by a stage.'),
    output_file: leaf('false', '[Bool]', 'The file is written by a stage.'),
    optional: leaf('false', '[Bool]', 'Allow the file to be absent.'),
    workdir_collection: leaf(
      '',
      undefined,
      "Optional workdir subdirectory for complete, reusable generations of this producer's outputs."
    ),
    overwrite: leaf(
      'false',
      '[Bool]',
      'Replace an existing regular file on publication to a persistent directory.'
    ),
    location: leaf(
      'auto',
      '[Selection auto|workdir|rundir|workflowdir ]',
      'File lifetime and root directory.'
    ),
  }
  for (const [i, key] of files.entries()) {
    const names = Object.values(config.targets)
      .filter((t) => Boolean(t.ssh) === (i === 2))
      .map((t) => t.name)
      .sort()
    const target = leaf(
      'auto',
      '[Selection ' + ['auto', ...names].join('|') + ' ]',
      'Working directory and connection used for this file.'
    )
    result[key] = {
      ...builtin,
      display_name: key.split('::')[1],
      inputs: { 'Produced by': filePort('Produced by') },
      outputs: { 'Read by': filePort('Read by') },
      configuration_exposable: true,
      configuration: editors(i ? { ...base, target } : base),
      ...(i ? {} : { hidden: true }),
      path_source: {
        path: ['path'],
        configuration: map(pick(base, ['input_file', 'output_file']), (v) => ({
          ...v,
          value: 'false',
        })),
      },
    }
  }
  result[TRANSFER] = {
    ...builtin,
    display_name: 'Transfer',
    supports_run_when: true,
    inputs: { 'Source file': filePort('Source file') },
    outputs: {
      'Destination file': filePort('Destination file', { max_connections: 1 }),
    },
    configuration: editors({ run_policy: runPolicy() }),
  }
  result[SELECTION] = {
    ...builtin,
    display_name: 'Selection',
    selection_source: true,
    value: 'first',
    inputs: {},
    outputs: {
      'Selected value': {
        name: 'Selected value',
        type: 'selection',
        choices: ['first', 'second'],
      },
    },
  }
  return result
}

function defaults(t, hosts) {
  const config = { run_policy: runPolicy() }
  if (t.parameter_generator) return { ...config, parameters: {} }
  if (!t.python_plugins) {
    config.mpi_enabled = leaf(
      t.mpi_enabled ?? 'false',
      '[Bool]',
      t.mpi_mode === 'application'
        ? 'Let the application called by the CORAL workflow launch MPI.'
        : 'Launch the program through MPI.'
    )
    config.mpi_processes = leaf(
      t.mpi_processes ?? '1',
      '[Integer range 1...2147483647 (inclusive)]',
      'Total MPI ranks when MPI is enabled.'
    )
  }
  Object.assign(config, t.config)
  if (t.allow_exclusive)
    config.exclusive = leaf(
      'false',
      '[Bool]',
      'Run this stage without any other active stage in the workflow.'
    )
  if (t.script_directory) {
    config.host = leaf(
      t.host_name,
      '[Selection ' + Object.keys(hosts).join('|') + ' ]',
      'Execution host.'
    )
    config.script = leaf(
      '',
      undefined,
      'Python script relative to the configured script directory.'
    )
    config.arguments = leaf(
      '[]',
      undefined,
      'JSON array with one string per argument.'
    )
  } else if (t.instance_argv)
    config.arguments = leaf(
      jsonText(t.argv),
      undefined,
      "Replace the executable's argument array. Use one JSON string per argument."
    )
  return config
}

function describeTarget(t, key, hosts, child) {
  const inputs = {},
    outputs = {},
    dynamic = {}
  if (t.dependency_ports) {
    inputs.After = { name: 'After', type: CONTROL, max_connections: null }
    outputs.Completed = { name: 'Completed', type: CONTROL }
  }
  if (t.parameter_generator) {
    inputs.template = filePort('Template', {
      min_connections: 0,
      max_connections: 1,
    })
    inputs.schema = filePort('JSON Schema', {
      min_connections: 0,
      max_connections: 1,
    })
    outputs['Output files'] = filePort('Parameter file', { max_connections: 1 })
  }
  for (const [side, ports] of entries({ inputs, outputs })) {
    for (const [name, p] of entries(t.ports?.[side])) {
      const port = {
        name: p.path ? name + ' · ' + p.path : name,
        ...pick(p, ['choices', 'type']),
      }
      if (p.path) port.file_path = p.path
      if (p.from) port.runtime_value = true
      if (side === 'inputs') {
        port.min_connections = 1
        if (p.type !== FILE) port.runtime_input = true
      }
      Object.defineProperty(ports, name, { value: port, enumerable: true })
    }
    if (
      t.instance_file_ports ||
      t.delegated ||
      t.script_directory ||
      (side === 'inputs' && t.parameter_generator)
    )
      dynamic[side] = {
        type: FILE,
        label: side === 'inputs' ? 'Input file' : 'Output file',
        binding: 'alias',
      }
  }
  const node = {
    node_type: t.delegated ? 'network' : 'void_function',
    display_name: t.display_name || key.split('::')[1],
    supports_run_when: true,
    inputs,
    outputs,
    configuration_exposable: true,
    configuration: editors(defaults(t, hosts)),
    ...t.labels,
  }
  if (!node.class_name) node.palette_section ??= 'Orchestrator'
  if (t.parameter_generator) node.configuration_preview = true
  if (entries(dynamic).length) node.dynamic_ports = dynamic
  if (t.delegated) {
    node.workflow_inputs = true
    node.value = { registry: child }
    node.file_references = {
      file_type: FILE,
      inputs: '{input:{id}}',
      outputs: '{output:{id}}',
      input_directory: '{input_dir:{id}}',
    }
  }
  return node
}

export async function discover(
  t,
  initialization,
  deadline = Date.now() + 60000
) {
  await preflight(t)
  if (t.parameter_generator) {
    if (t.parameter_template) await get(t, t.parameter_template)
    return
  }
  if (t.python_plugins && !t.binary.startsWith('/')) {
    const binary = await lookup(t, t.binary)
    if (!binary)
      fail(
        'target_unavailable',
        'coral-python executable not found on PATH: ' + t.binary
      )
    t.binary = binary
  }
  if (!(await accessible(t, t.binary)))
    fail(
      'target_unavailable',
      'Executable is missing or not executable: ' + t.binary
    )
  if (!t.delegated) return
  if (t.plugin && !(await accessible(t, t.plugin, '-r')))
    fail('target_unavailable', 'Plugin is missing or unreadable: ' + t.plugin)
  const prefix = join(t.directory, '.register-')
  let cwd
  if (mediated(t)) {
    await call(t, ['mkdir', '-p', t.directory])
    cwd = (await call(t, ['mktemp', '-d', prefix + 'XXXXXXXX'])).stdout
      .toString()
      .trim()
    if (!cwd.startsWith(prefix) || !/^\w+$/.test(cwd.slice(prefix.length)))
      fail('target_error', 'Invalid discovery directory')
  } else {
    mkdirSync(t.directory, { recursive: true })
    cwd = mkdtempSync(prefix)
  }
  try {
    const command = [t.binary, '-p', t.python_plugins || t.plugin, 'register']
    if (initialization && !t.python_plugins) {
      await call(t, ['sh', '-c', 'cat > initialization.json'], {
        cwd,
        input: JSON.stringify({ plugin: initialization }),
      })
      command.push('initialization.json')
    }
    await call(t, environment(t, command), {
      cwd,
      timeout: Math.min(45000, deadline - Date.now()),
    })
    const registry = JSON.parse(await get(t, join(cwd, 'node_types.json')))
    check('native-registry', registry, 'invalid_registry')
    for (const [key, node] of entries(registry)) {
      if (node.configuration) node.configuration = editors(node.configuration)
      if (key.startsWith('__')) continue
      if (node.type !== key)
        fail('invalid_registry', 'Native ID disagrees with key ' + key)
      for (const side of ['inputs', 'outputs']) {
        const expected = node.arguments.flatMap((p, i) =>
          [side.slice(0, -1), 'pass_through'].includes(p.connection_type)
            ? [i]
            : []
        )
        if (
          node[side].length !== expected.length ||
          expected.some((i) => !node[side].includes(i))
        )
          fail('invalid_registry', key + ': inconsistent ' + side)
      }
    }
    if (t.python_plugins)
      t.inputOrders = Object.fromEntries(
        entries(registry)
          .filter(([, def]) => def.node_type === 'function')
          .map(([key, def]) => [
            key,
            def.inputs.map((i) => def.arguments[i].port_id),
          ])
      )
    if (t.python_plugins)
      registry.__backend = {
        id: 'coral-python',
        type_matching: 'coral-python',
        plugins: t.python_plugins.split(',').map((id) => ({ id })),
      }
    else if (t.plugin_id)
      registry.__backend = { id: 'coral', plugin: t.plugin_id }
    if (registry.__backend && registry.__backend.id !== 'coral-python')
      registry.__backend.type_matching = 'coral-cpp'
    return publicRegistry(registry)
  } finally {
    if (mediated(t))
      await call(t, ['rm', '-rf', '--', cwd], {
        timeout: 2000,
        required: false,
      })
    else rmSync(cwd, { recursive: true, force: true })
  }
}

/** Discover targets concurrently. Publish definitions in profile order so a slow machine cannot change the final registry. */
export async function registryFor(
  config,
  { embedded = false, progress = false } = {}
) {
  const nodes = builtins(config),
    meta = header(config, embedded),
    targets = entries(config.targets)
  const total = targets.length,
    deadline = Date.now() + 60000,
    definitions = {},
    errors = {}
  let completed = 0
  function emit(nodes) {
    if (progress)
      console.error(
        'dealiix-registry-progress ' +
          JSON.stringify({
            version: 1,
            completed,
            total,
            nodes,
            backend: { id: 'orchestrator' },
          })
      )
  }
  emit(nodes)
  const queue = targets.values()
  async function scan() {
    for (const [key, t] of queue) {
      try {
        if (Date.now() > deadline)
          fail('discovery_timeout', t.name + ': discovery deadline exceeded')
        const child = await discover(t, null, deadline)
        const def = describeTarget(t, key, config.hosts, child)
        checkValues(def.configuration, key)
        check('registry', { [key]: def }, 'invalid_registry')
        definitions[key] = def
        completed++
        emit({ [key]: def })
      } catch (e) {
        if (e.diagnostic?.code === 'invalid_configuration') throw e
        errors[key] = e.message
        console.error('Discovery skipped ' + key + ': ' + e.message)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(total, 4) }, scan))
  if (completed < total) {
    completed = total
    emit({})
    meta.unavailable_targets = errors
  }
  for (const [key] of targets)
    if (definitions[key]) nodes[key] = definitions[key]
  meta.registry_digest = digest(nodes)
  const registry = { __backend: meta, ...nodes }
  check('registry', registry, 'invalid_registry')
  return registry
}
