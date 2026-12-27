import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import {
  FILE,
  ajv,
  at,
  check,
  digest,
  entries,
  fail,
  leaf,
  map,
  pick,
  read,
  reserved,
  values,
} from './core.mjs'
import Ajv from 'ajv/dist/2020.js'
import sharedSchema from '../../python/configuration.schema.json' with { type: 'json' }

const schema = structuredClone(sharedSchema)
if (process.platform === 'win32') {
  // Local directories can use drive letters. SSH hosts still use POSIX paths.
  for (const key of ['absolutePath', 'optionalPath']) {
    const field = schema.$defs[key].properties.value
    field.pattern = field.pattern.replace('/', '(?:/|[A-Za-z]:[\\\\/])')
    field.description =
      key === 'absolutePath'
        ? 'An absolute path.'
        : 'An absolute path or empty.'
  }
}
export const configurationSchema = { ...schema }
delete configurationSchema.$id
export const restricted = () =>
  ['CORAL_WORKFLOW_PROFILES', 'CORAL_DIRECTORY_PERMISSIONS'].some(
    (k) => k in process.env
  )
function problems(items) {
  const message = items
    .map(
      ({ path, message }) =>
        (path.join(' / ') || 'Configuration') + ': ' + message
    )
    .join('\n')
  const err = Object.assign(new Error(message), {
    diagnostic: { code: 'invalid_configuration', message },
    problems: items,
  })
  throw err
}

export function invalid(message, ...path) {
  problems([{ message, path }])
}
let validateTree
function validate(tree) {
  if (!validateTree) {
    const engine = new Ajv({
      strictTypes: false,
      allErrors: true,
      verbose: true,
    })
    for (const name of ['x-coral-keys-of', 'x-coral-group'])
      engine.addKeyword(ajv.getKeyword(name))
    for (const item of Object.values(ajv.schemas))
      if (!item.meta) engine.addSchema(item.schema)
    validateTree = engine.compile(schema)
  }
  if (validateTree(tree)) return
  const errors = new Map()
  for (const e of validateTree.errors) {
    if (['if', 'propertyNames'].includes(e.keyword)) continue
    const path = e.instancePath
      .split('/')
      .slice(1)
      .map((s) => s.replaceAll('~1', '/').replaceAll('~0', '~'))
    let message = e.message
    if (e.propertyName != null) path.push(e.propertyName)
    else if (path.at(-1) === 'value' && typeof e.data === 'string') path.pop()
    if (e.keyword === 'required') {
      path.push(e.params.missingProperty)
      message = 'This field is required.'
    } else if (e.keyword === 'additionalProperties') {
      path.push(e.params.additionalProperty)
      message = 'This entry is not allowed here.'
    } else if (e.keyword === 'false schema')
      message = 'This field is not allowed here.'
    else if (e.keyword === 'type') message = 'Expected a JSON ' + e.schema + '.'
    else if (e.keyword === 'anyOf')
      message = 'Expected a valid parameter entry or section.'
    else if (e.parentSchema?.description) message = e.parentSchema.description
    else if (e.keyword === 'enum')
      message =
        'Choose one of ' +
        e.schema.map((v) => JSON.stringify(v)).join(', ') +
        '.'
    errors.set([...path, message].join('\0'), { path, message })
  }
  problems([...errors.keys()].sort().map((key) => errors.get(key)))
}

function positive(value, label, path, max = 2147483647) {
  if (!/^\d{1,10}$/.test(value) || +value < 1 || +value > max)
    invalid(label + ' must be an integer from 1 to ' + max, ...path)
}

export function choices(text, ...path) {
  let list
  try {
    list = JSON.parse(text)
  } catch {
    list = null
  }
  if (
    !Array.isArray(list) ||
    !list.length ||
    list.some((x) => typeof x !== 'string' || !x) ||
    new Set(list).size !== list.length
  )
    invalid('Use a JSON array of distinct selection options', ...path)
  return list
}

function hostSettings(record, name) {
  const {
    address,
    ssh,
    workdir,
    rundir,
    workflowdir = '',
    scheduler = 'none',
    slurm = {},
    mpi = {},
    visualizer_url: url,
  } = record
  const path = ['Hosts', name]
  if (!address && entries(ssh).length)
    invalid('Set an address to use SSH options.', ...path, 'address')
  if (address)
    positive(ssh?.port ?? '22', 'SSH port', [...path, 'ssh', 'port'], 65535)
  if (url) {
    const base = URL.canParse(url) ? new URL(url) : null
    if (
      !record.visualizer_root ||
      !base ||
      !['http:', 'https:'].includes(base.protocol) ||
      base.username ||
      base.password ||
      base.search ||
      base.hash ||
      /[\s\\]/.test(url)
    )
      invalid(
        'Use an HTTP(S) base URL and set visualizer_root.',
        ...path,
        'visualizer_url'
      )
  }
  const launcher = mpi.launcher ?? (scheduler === 'slurm' ? 'srun' : 'mpirun')
  if (
    !launcher ||
    /[\0\n\r]/.test(launcher) ||
    (launcher.includes('/') && !launcher.startsWith('/'))
  )
    invalid('Expected a command or absolute path', ...path, 'mpi', 'launcher')
  if (record.slurm && scheduler !== 'slurm')
    invalid(
      'Select the slurm scheduler to use these settings.',
      ...path,
      'slurm'
    )
  positive(slurm.nodes ?? '1', 'Nodes', [...path, 'slurm'])
  if (
    !/^[A-Za-z0-9_.,-]*$/.test(slurm.partition ?? '') ||
    !/^(?:\d+-)?\d+(?::[0-5]?\d){0,2}$/.test(slurm.time_limit ?? '00:10:00')
  )
    invalid('Invalid partition or time limit', ...path, 'slurm')
  return {
    name,
    ssh: address ? { ...ssh, host: address } : null,
    directory: workdir,
    run_directory: rundir,
    workflow_directory: workflowdir,
    launcher,
    scheduler,
    slurm,
    mpi_mode: mpi.coral_mode ?? 'backend',
    ...pick(record, [
      'visualizer_root',
      'visualizer_url',
      'parameter_directory',
      'display_name',
    ]),
  }
}

function locationsFor(records, hosts) {
  const locations = Object.create(null)
  const implicit = Object.values(records).every((r) => !r.workflow_locations)
  for (const [name, host] of entries(hosts)) {
    if (implicit && host.workflow_directory)
      locations[name] = {
        host,
        label: name,
        directory: host.workflow_directory,
        writable: false,
      }
    for (const [id, item] of entries(records[name].workflow_locations)) {
      const p = ['Hosts', name, 'workflow_locations', id]
      if (locations[id]) invalid('Duplicate workflow location.', ...p)
      const label = (item.label ?? id).trim(),
        directory = item.directory ?? host.workflow_directory
      if (!label || label.length > 120)
        invalid('Use a nonempty label of up to 120 characters.', ...p, 'label')
      if (!directory)
        invalid('Set a directory or a host workflowdir.', ...p, 'directory')
      locations[id] = {
        host,
        label,
        directory,
        writable: item.writable === 'true',
      }
    }
  }
  if (Object.keys(locations).length > 64)
    invalid('Too many workflow locations.', 'Hosts')
  return locations
}

function portsOf(spec, path) {
  const ports = {}
  for (const side of ['inputs', 'outputs']) {
    ports[side] = map(spec[side], (item, id) => {
      const kind = item.type,
        type = kind === 'file' ? FILE : kind === 'string' ? 'std::string' : kind
      return {
        ...item,
        type,
        ...(type === 'selection'
          ? { choices: choices(item.choices, ...path, side, id, 'choices') }
          : {}),
      }
    })
  }
  const seen = new Set()
  for (const [id, port] of entries(ports.outputs)) {
    if (port.path && seen.has(port.path))
      invalid(
        'File output paths must be distinct.',
        ...path,
        'outputs',
        id,
        'path'
      )
    if (port.path) seen.add(port.path)
    if (port.from?.file && !ports.outputs[port.from.file]?.path)
      invalid(
        'This must name a declared file output.',
        ...path,
        'outputs',
        id,
        'from',
        'file'
      )
  }
  return ports
}

export function expandArguments(argv, ports, configuration, resolvePort, qid) {
  return argv.map((arg) =>
    arg.replace(
      /\{(inputs|outputs|config)\.([^{}]+)\}/g,
      (token, side, name) => {
        const port = at(ports, [side, name])
        const v =
          side === 'config'
            ? at(configuration, name.split('.'))?.value
            : port && (side === 'inputs' || port.type === FILE)
              ? resolvePort(side, name, port.type)
              : undefined
        if (v == null || String(v).includes('\0'))
          fail('invalid_arguments', qid + ': unresolved ' + token, qid)
        return v
      }
    )
  )
}

function executable(name, s, config, host) {
  const path = ['Executables', name]
  const bad = (key, message) => invalid(message, ...path, key)
  const delegated = Boolean(s.plugin || s.python_plugins)
  if (
    entries(s.environment).some(
      ([k, v]) => v.includes('\0') || k.endsWith('\n')
    )
  )
    bad('environment', 'Invalid environment name or value.')
  if (s.python_plugins) {
    if (s.plugin)
      bad('plugin', 'Choose either a native library or Python plugins.')
    for (const k of ['mpi_enabled', 'mpi_processes'])
      if (k in s) bad(k, 'coral-python does not support MPI settings.')
  }
  if (s.script_directory && (delegated || s.argv))
    bad(
      'script_directory',
      'script_directory requires a standalone interpreter without fixed argv'
    )
  if (delegated && s.argv) bad('argv', 'argv is for standalone programs')
  if (delegated || s.script_directory)
    for (const k of ['instance_argv', 'instance_file_ports'])
      if (s[k] === 'true') bad(k, 'Requires a standalone executable.')
  if (delegated)
    for (const k of ['inputs', 'outputs'])
      if (s[k]) bad(k, 'Declare CORAL ports on the workflow instance.')
  const argv = Object.values(s.argv ?? {})
  if (
    argv.some(
      (a, i) =>
        !Object.hasOwn(s.argv, i) || typeof a !== 'string' || a.includes('\0')
    )
  )
    bad('argv', 'argv must be a section indexed consecutively from 0')
  if (argv.includes('{parameters_file}'))
    bad(
      'argv',
      'argv: connect the parameter file to an input File port and reference that input'
    )
  if (
    [
      'run_policy',
      'mpi_enabled',
      'mpi_processes',
      'exclusive',
      'parameters',
      'host',
      'script',
      'arguments',
    ].some((k) => Object.hasOwn(config, k))
  )
    bad('config', 'This configuration uses a reserved stage setting.')
  const ports = portsOf(s, path)
  try {
    expandArguments(argv, ports, config, () => '', name)
  } catch (e) {
    bad('argv', e.message)
  }
  positive(s.mpi_processes ?? '1', name + '.mpi_processes', [
    ...path,
    'mpi_processes',
  ])
  const labels = {}
  for (const k of [
    'palette_section',
    'palette_subsection',
    'class_name',
    'overload_group',
    'variant_name',
  ])
    if (s[k]?.trim()) labels[k] = s[k].trim()
  labels.palette_subsection ??= host.display_name?.trim() || host.name
  return {
    ...host,
    ...pick(s, [
      'binary',
      'plugin',
      'plugin_id',
      'python_plugins',
      'environment',
      'script_directory',
      'mpi_enabled',
      'mpi_processes',
    ]),
    host_name: host.name,
    delegated,
    mpi_mode: s.plugin ? host.mpi_mode : 'backend',
    name: s.file_target_id ?? s.node_id,
    display_name: s.display_name?.trim(),
    labels,
    argv,
    ports,
    config,
    dependency_ports: s.dependency_ports === 'true',
    instance_argv: s.instance_argv === 'true',
    instance_file_ports: s.instance_file_ports === 'true',
    allow_exclusive: s.allow_exclusive === 'true',
  }
}

/** Validate the editable parameter tree before deriving host records and targets. The original tree determines the configuration digest. */
export function configuration(tree) {
  validate(tree)
  const s = values(tree),
    root = s.runs_directory,
    hosts = map(s.Hosts, hostSettings)
  const targets = Object.create(null),
    names = new Set()
  for (const [name, h] of entries(hosts))
    if (!h.ssh && resolve(h.run_directory) === resolve(root))
      invalid(
        'Choose a directory distinct from runs_directory.',
        'Hosts',
        name,
        'rundir'
      )
  for (const [name, spec] of entries(s.Executables)) {
    const t = executable(
      name,
      spec,
      tree.Executables[name].config ?? {},
      hosts[spec.target]
    )
    const key = 'orchestrator::' + spec.node_id
    if (reserved.includes(key) || targets[key])
      invalid(
        'Duplicate node type ' + key + '.',
        'Executables',
        name,
        'node_id'
      )
    if (names.has(t.name))
      invalid(
        'Duplicate file target identity.',
        'Executables',
        name,
        spec.file_target_id ? 'file_target_id' : 'node_id'
      )
    names.add(t.name)
    targets[key] = t
  }
  for (const [name, spec] of entries(s.Parameters)) {
    const key = 'orchestrator::' + name
    if (reserved.includes(key) || targets[key] || names.has(name))
      invalid(
        'Duplicate node type or file target identity.',
        'Parameters',
        name
      )
    const host = at(hosts, [spec.target])
    if (spec.target && !host)
      invalid('Choose a host defined in Hosts.', 'Parameters', name, 'target')
    const template = spec.template || '',
      suffix = template ? extname(template) : '.json',
      filename = spec.filename ?? 'parameters' + suffix
    if (!/^\.(json|prm|ya?ml)$/.test(suffix))
      invalid(
        'Expected a JSON, PRM or YAML template.',
        'Parameters',
        name,
        'template'
      )
    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*\.(json|prm|ya?ml)$/.test(filename))
      invalid(
        'Expected a plain JSON, PRM or YAML filename.',
        'Parameters',
        name,
        'filename'
      )
    targets[key] = {
      directory: join(root, 'files'),
      ...host,
      host_name: host?.name,
      name,
      display_name: name,
      labels: host
        ? { palette_subsection: host.display_name?.trim() || host.name }
        : {},
      scheduler: 'none',
      binary: '',
      parameter_generator: true,
      parameter_template: template,
      parameter_file: filename,
      dependency_ports: spec.dependency_ports !== 'false',
    }
  }
  return {
    tree,
    root,
    hosts,
    targets,
    locations: locationsFor(s.Hosts, hosts),
    limit: +(s.max_parallel_stages ?? 8),
    options: choices(
      s.json_selection_choices ?? '["value"]',
      'json_selection_choices'
    ),
    digest: digest(tree),
  }
}

/** Resolve a portable or embedded profile against the selected machine. In managed mode the machine owns the execution and storage locations. */
export function profile(doc, machine) {
  check('backend-settings', doc, 'invalid_configuration')
  const b = doc.backend
  if (
    b.id !== 'orchestrator' ||
    'plugin' in b ||
    b.plugins?.length ||
    (b.version ?? '1') !== '1'
  )
    fail('incompatible_backend', 'Settings target a different backend')
  const tree = structuredClone(doc.configuration)
  if (doc.portable) {
    if (!machine)
      fail(
        'missing_machine_profile',
        'Select local backend resources for the portable workflow'
      )
    Object.assign(tree, pick(machine.tree, ['runs_directory', 'Hosts']))
    for (const [section, fields] of entries({
      Executables: ['binary', 'plugin', 'environment'],
      Parameters: ['template'],
    })) {
      tree[section] ??= {}
      for (const [key, item] of entries(tree[section]))
        if (key !== '__extra') {
          for (const field of fields) delete item[field]
          Object.assign(
            item,
            pick(at(machine.tree, [section, key]) ?? {}, fields)
          )
        }
    }
  }
  if (restricted() && machine)
    for (const k of ['runs_directory', 'Hosts', 'max_parallel_stages'])
      if (k in machine.tree && !(k in tree)) tree[k] = machine.tree[k]
  const config = configuration(tree)
  if (restricted() && machine) config.locations = machine.locations
  if (
    restricted() &&
    machine &&
    (config.root !== machine.root ||
      digest(config.hosts) !== digest(machine.hosts) ||
      config.limit > machine.limit ||
      Object.values(config.targets).some((t) => t.python_plugins))
  )
    fail(
      'invalid_configuration',
      'Workflow resources must match the machine profile'
    )
  return config
}

export const defaultFile = () =>
  join(
    process.env.XDG_CONFIG_HOME || join(homedir(), '.config'),
    'dealiix/orchestrator.json'
  )
export function load(file) {
  if (file || existsSync(defaultFile()))
    return profile(read(file || defaultFile()))
  return configuration({
    runs_directory: leaf(
      join(
        process.env.XDG_STATE_HOME || join(homedir(), '.local/state'),
        'dealiix/runs'
      ),
      '[DirectoryName]',
      'Run records'
    ),
    max_parallel_stages: leaf(
      '8',
      '[Integer range 1...128 (inclusive)]',
      'Maximum number of admitted stages per run.'
    ),
    json_selection_choices: leaf(
      '["value"]',
      '[Anything]',
      'Fixed domain of the JSON selection reader.'
    ),
    Hosts: {},
    Executables: {},
    Parameters: { Parameters: {} },
  })
}
