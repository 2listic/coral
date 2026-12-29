import {
  JSON_FIELD,
  NODE_SETTINGS,
} from '../../../protocol/orchestratorSettings.mjs'
import { describeBackend } from './v1.mjs'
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
import { accessible, get, lookup, preflight } from './machine.mjs'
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
const runPolicy = (value = 'always') =>
  leaf(
    value,
    '[Selection always|if_missing ]',
    'Reuse permanent outputs if their checksums and the effective inputs match a successful run.'
  )
function header(config, embedded) {
  const renames = [
    {
      path: ['Hosts'],
      key_pattern: configurationSchema.properties.Hosts.propertyNames.pattern,
      references: [
        ['workflow_locations', '*', 'target'],
        ['Executables', '*', 'environments', '*', 'target'],
        ['Executables', '*', 'target'],
        [NODE_SETTINGS, 'Parameters', '*', 'target'],
      ],
    },
    {
      path: ['Executables'],
      key_pattern:
        configurationSchema.properties.Executables.propertyNames.pattern,
    },
    {
      path: [NODE_SETTINGS, 'Parameters'],
      key_pattern:
        configurationSchema.properties[NODE_SETTINGS].properties.Parameters
          .propertyNames.pattern,
      references: ['LocalFile', 'RemoteFile'].map((name) => [
        NODE_SETTINGS,
        name,
        'target',
      ]),
    },
  ]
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
  for (const [type, scalar, fallback, pattern, display_name] of [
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
    const literal = config.nodes[display_name ?? type]
    const value = literal?.initial_value ?? fallback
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
          literal?.output_value ?? '{value}',
          undefined,
          'Expression used to compute the typed output.'
        ),
      }),
      ...(display_name ? { display_name } : {}),
    }
    const entry = result[type].configuration.value
    if (literal?.description) entry.documentation = literal.description
    if (literal?.units) entry.documentation += ' (' + literal.units + ')'
    for (const bound of ['minimum', 'maximum'])
      if (literal?.[bound] !== undefined)
        entry.editor[bound] = Number(literal[bound])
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
        ...(type === 'selection'
          ? {
              options: leaf(
                jsonText(config.options),
                undefined,
                'JSON array of distinct values this reader can return.'
              ),
            }
          : {}),
        pointer: leaf(
          config.nodes[JSON_FIELD]?.pointer ?? '/result',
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
    const display_name = key.split('::')[1]
    const settings = i ? { ...base, target } : base
    for (const [field, value] of entries(config.nodes[display_name]))
      if (field !== 'enabled' && field !== 'presets')
        settings[field] = { ...settings[field], value, default_value: value }
    result[key] = {
      ...builtin,
      display_name,
      inputs: { 'Produced by': filePort('Produced by') },
      outputs: { 'Read by': filePort('Read by') },
      configuration_exposable: true,
      configuration: editors(settings),
      ...(i ? {} : { hidden: true }),
      path_source: {
        path: ['path'],
        configuration: map(
          pick(settings, ['input_file', 'output_file']),
          (v) => ({
            ...v,
            value: 'false',
          })
        ),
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
    configuration: editors({
      run_policy: runPolicy(config.nodes.Transfer?.run_policy),
    }),
  }
  result[SELECTION] = {
    ...builtin,
    display_name: 'Selection',
    selection_source: true,
    value: config.selection[0],
    inputs: {},
    outputs: {
      'Selected value': {
        name: 'Selected value',
        type: 'selection',
        choices: config.selection,
      },
    },
  }
  for (const [key, def] of entries(result)) {
    const name = readers[key] ? JSON_FIELD : key.split('::').at(-1)
    const spec = config.nodes[name]
    for (const [label, overrides] of entries(spec?.presets)) {
      def.overload_group ??= name
      def.variant_name ??= 'Default'
      const preset = structuredClone(def)
      preset.variant_name = readers[key]
        ? label + ' (' + def.variant_name + ')'
        : label
      for (let [field, value] of entries(overrides)) {
        if (field === 'selection_choices') {
          if (readers[key] !== 'selection') continue
          preset.outputs.Result.choices = JSON.parse(value)
          field = 'options'
        }
        if (field === 'choices') {
          const domain = JSON.parse(value)
          preset.outputs['Selected value'].choices = domain
          preset.value = domain[0]
          continue
        }
        if (field === 'initial_value') {
          preset.value = value
          field = 'value'
        }
        Object.assign(preset.configuration[field], {
          value,
          default_value: value,
        })
      }
      result['preset::' + key + '::' + label] = preset
    }
    if (spec?.enabled === 'false') def.hidden = true
  }
  return result
}

export function defaults(t, _hosts) {
  const config = { run_policy: runPolicy(t.run_policy) }
  if (t.parameter_generator) return { ...config, parameters: {} }
  if (!t.delegated) {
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
  if (Object.keys(t.installations).length > 1)
    config.host = leaf(
      t.host_name,
      '[Selection ' + Object.keys(t.installations).join('|') + ' ]',
      'Execution environment.'
    )
  const profiles = [
    ...new Set(
      Object.values(t.installations).flatMap((i) =>
        Object.keys(i.slurm_profiles)
      )
    ),
  ].sort()
  if (profiles.length)
    config.slurm_profile = leaf(
      t.slurm_profile || 'none',
      '[Selection none|' + profiles.join('|') + ' ]',
      'Slurm profile.'
    )
  if (t.script_directory) {
    if (['Instance', 'Inline'].includes(t.script_source))
      config.script = leaf(
        '',
        undefined,
        t.script_source === 'Inline'
          ? 'Script source.'
          : 'Relative script path.'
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
    const optional = { min_connections: 0, max_connections: 1 }
    if (!t.parameter_template) inputs.template = filePort('Template', optional)
    if (!t.parameter_schema) inputs.schema = filePort('JSON Schema', optional)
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
  for (const [field, flag] of entries(t.locked))
    if (flag === 'true') delete node.configuration[field]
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
    if (t.parameter_schema) {
      const { parseSchema } = await import('./parameters.mjs')
      parseSchema((await get(t, t.parameter_schema)).toString())
    }
    return
  }
  if (t.delegated)
    return describeBackend(t, undefined, Math.min(45000, deadline - Date.now()))
  if (!t.binary.includes('/')) {
    const binary = await lookup(t, t.binary)
    if (!binary)
      fail('target_unavailable', 'Executable not found on PATH: ' + t.binary)
    t.binary = binary
  }
  if (!(await accessible(t, t.binary)))
    fail(
      'target_unavailable',
      'Executable is missing or not executable: ' + t.binary
    )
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
  if (
    Object.values(definitions).some(
      (def) => def.value?.registry?.__backend?.id === 'coral-python'
    )
  )
    meta.features.push('source_language:python')
  meta.registry_digest = digest(nodes)
  const registry = { __backend: meta, ...nodes }
  check('registry', registry, 'invalid_registry')
  return registry
}
