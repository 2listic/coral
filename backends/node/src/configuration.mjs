import {
  JSON_FIELD,
  NODE_SETTINGS,
} from '../../../protocol/orchestratorSettings.mjs'
import { scalar } from './values.mjs'
import { accessSync, constants, existsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, extname, isAbsolute, join, resolve, posix } from 'node:path'
import {
  FILE,
  compile,
  ajv,
  at,
  check,
  digest,
  entries,
  fail,
  leaf,
  map,
  object,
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
    root,
    directories = {},
    mpi = {},
    visualizer_url: url,
    slurm_profiles: profiles = {},
  } = record
  const pathJoin = address ? posix.join : join
  const visualizer_root = directories.visualizer_root ?? root
  const path = ['Hosts', name]
  if (!address && entries(ssh).length)
    invalid('Set an address to use SSH options.', ...path, 'address')
  if (address)
    positive(ssh?.port ?? '22', 'SSH port', [...path, 'ssh', 'port'], 65535)
  if (url) {
    const base = URL.canParse(url) ? new URL(url) : null
    if (
      !visualizer_root ||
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
  const launcher = mpi.launcher ?? 'mpirun'
  if (
    !launcher ||
    /[\0\n\r]/.test(launcher) ||
    (launcher.includes('/') && !launcher.startsWith('/'))
  )
    invalid('Expected a command or absolute path', ...path, 'mpi', 'launcher')
  for (const [key, slurm] of entries(profiles)) {
    const p = [...path, 'slurm_profiles', key]
    positive(slurm.nodes ?? '1', 'Nodes', p)
    if (
      !/^[A-Za-z0-9_.,-]*$/.test(slurm.partition ?? '') ||
      !/^(?:\d+-)?\d+(?::[0-5]?\d){0,2}$/.test(slurm.time_limit ?? '00:10:00')
    )
      invalid('Invalid partition or time limit', ...p)
  }
  if (entries(record.environment).some(([, v]) => v.includes('\0')))
    invalid('Invalid environment value.', ...path, 'environment')
  return {
    name,
    root,
    ssh: address ? { ...ssh, host: address } : null,
    directory: directories.workdir ?? pathJoin(root, 'work'),
    run_directory: directories.rundir ?? pathJoin(root, 'runs'),
    workflow_directory: directories.workflowdir ?? pathJoin(root, 'workflows'),
    parameter_directory:
      directories.parameter_directory ?? pathJoin(root, 'parameters'),
    visualizer_root,
    launcher,
    scheduler: 'none',
    mpi_mode: 'backend',
    environment_limit: +(record.max_parallel_stages ?? 0),
    environment: record.environment ?? {},
    slurm_profiles: profiles,
    mpi_processes: mpi.mpi_processes ?? '1',
    ...pick(record, ['visualizer_url', 'display_name']),
  }
}

function locationsFor(records, hosts) {
  const locations = map(records, (item, id) => {
    const host = hosts[item.target],
      label = (item.label ?? id).trim(),
      directory = item.directory || host.workflow_directory
    if (!label || label.length > 120)
      invalid(
        'Use a label of up to 120 characters.',
        'workflow_locations',
        id,
        'label'
      )
    if (!directory)
      invalid('Set a directory.', 'workflow_locations', id, 'directory')
    return { host, label, directory, writable: item.writable === 'true' }
  })
  if (entries(locations).length > 64)
    invalid('Too many workflow locations.', 'workflow_locations')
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
  const delegated = s.kind === 'V1 compatible backend'
  if (
    entries(s.environment).some(
      ([k, v]) => v.includes('\0') || k.endsWith('\n')
    )
  )
    bad('environment', 'Invalid environment name or value.')
  const argv = Object.values(s.argv ?? {}).map((arg, i) => {
    if (typeof arg === 'string') return arg
    if (arg.source === 'Fixed') return arg.argument
    if (!arg.argument || /[{}]/.test(arg.argument))
      invalid(
        'Enter a parameter or port name.',
        ...path,
        'argv',
        String(i),
        'argument'
      )
    const section = { Input: 'inputs', Output: 'outputs', Parameter: 'config' }[
      arg.source
    ]
    return '{' + section + '.' + arg.argument + '}'
  })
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
  if (s.script_source === 'Input file') {
    if (ports.inputs.script) bad('inputs', 'Reserved script input.')
    ports.inputs.script = { type: FILE }
  }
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
      'environment',
      'script_directory',
      'script_source',
      'script',
      'mpi_enabled',
      'mpi_processes',
      'endpoint',
    ]),
    host_name: host.name,
    delegated,
    locked: s.locked,
    run_policy: s.run_policy,
    mpi_mode: 'backend',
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

/** Validate the editable parameter tree before deriving host records and targets. The published tree determines the configuration digest. */
export function configuration(tree) {
  validate(tree)
  const s = values(tree),
    root = s.General.runs_directory,
    hosts = map(s.Hosts, hostSettings)
  const targets = Object.create(null),
    names = new Set()
  for (const [name, h] of entries(hosts))
    if (!h.ssh && resolve(h.run_directory) === resolve(root))
      invalid(
        'Choose a directory distinct from runs_directory.',
        'Hosts',
        name,
        'directories',
        'rundir'
      )
  for (const [name, spec] of entries(s.Executables)) {
    spec.node_id ??= name
    const installations = Object.create(null)
    for (const item of [spec, ...Object.values(spec.environments ?? {})]) {
      const host = hosts[item.target],
        profile = item.slurm_profile
      if (installations[host.name])
        invalid(
          'Repeated execution environment.',
          'Executables',
          name,
          'environments'
        )
      if (profile && !Object.hasOwn(host.slurm_profiles, profile))
        invalid('Unknown Slurm profile.', 'Executables', name, 'slurm_profile')
      const binary = item.binary ?? ''
      installations[host.name] = {
        ...host,
        host_name: host.name,
        binary:
          binary.includes('/') && !isAbsolute(binary)
            ? (host.ssh ? posix.join : join)(host.root, binary)
            : binary,
        environment: {
          ...host.environment,
          ...spec.environment,
          ...item.environment,
        },
        scheduler: profile ? 'slurm' : 'none',
        slurm: host.slurm_profiles[profile] ?? {},
        slurm_profile: profile,
        launcher:
          s.Hosts[host.name].mpi?.launcher ?? (profile ? 'srun' : 'mpirun'),
        script_directory: spec.script_source
          ? spec.script_directory || host.root
          : '',
        mpi_processes: spec.mpi_processes ?? host.mpi_processes,
      }
      delete installations[host.name].name
      delete installations[host.name].display_name
    }
    const t = executable(
      name,
      spec,
      tree.Executables[name].config ?? {},
      hosts[spec.target]
    )
    Object.assign(t, installations[spec.target], { installations })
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
  const nodes = s[NODE_SETTINGS] ?? {}
  for (const [name, spec] of entries(nodes.Parameters)) {
    const key = 'orchestrator::' + name
    if (reserved.includes(key) || targets[key] || names.has(name))
      invalid(
        'Duplicate node type or file target identity.',
        NODE_SETTINGS,
        'Parameters',
        name
      )
    const host = at(hosts, [spec.target])
    if (spec.target && !host)
      invalid(
        'Choose a host defined in Hosts.',
        NODE_SETTINGS,
        'Parameters',
        name,
        'target'
      )
    const template = spec.template || '',
      suffix = template ? extname(template) : '.json',
      filename = spec.filename ?? 'parameters' + suffix
    if (!/^\.(json|prm|ya?ml)$/.test(suffix))
      invalid(
        'Expected a JSON, PRM or YAML template.',
        NODE_SETTINGS,
        'Parameters',
        name,
        'template'
      )
    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*\.(json|prm|ya?ml)$/.test(filename))
      invalid(
        'Expected a plain JSON, PRM or YAML filename.',
        NODE_SETTINGS,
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
      labels: {
        ...(spec.enabled === 'false' ? { hidden: true } : {}),
        overload_group: 'Parameters',
        variant_name: name,
        ...(host
          ? { palette_subsection: host.display_name?.trim() || host.name }
          : {}),
      },
      scheduler: 'none',
      binary: '',
      parameter_generator: true,
      run_policy: spec.run_policy,
      parameter_template: template,
      parameter_schema: spec.schema || '',
      parameter_file: filename,
      dependency_ports: spec.dependency_ports !== 'false',
    }
  }
  for (const name of ['LocalFile', 'RemoteFile']) {
    const target = nodes[name]?.target ?? 'auto'
    if (
      target !== 'auto' &&
      !Object.values(targets).some(
        (t) => t.name === target && Boolean(t.ssh) === (name === 'RemoteFile')
      )
    )
      invalid('Choose a compatible file target.', NODE_SETTINGS, name, 'target')
  }
  for (const name of ['bool', 'int', 'unsigned int', 'double', 'string']) {
    const value = nodes[name]?.initial_value
    for (const bound of ['minimum', 'maximum']) {
      if (nodes[name]?.[bound] === undefined) continue
      try {
        if (['bool', 'string'].includes(name))
          throw new Error('Only numeric nodes have bounds.')
        const limit = scalar(nodes[name][bound], name, name)
        const initial = scalar(value ?? '0', name, name)
        if (bound === 'minimum' ? initial < limit : initial > limit)
          throw new Error('The initial value must be within the bounds.')
      } catch (error) {
        invalid(error.message, NODE_SETTINGS, name, bound)
      }
    }
    if (value !== undefined) {
      try {
        scalar(value, name, name)
      } catch (error) {
        invalid(error.message, NODE_SETTINGS, name, 'initial_value')
      }
    }
  }
  for (const [name, spec] of entries(nodes)) {
    if (name === 'Parameters') continue
    for (const [label, preset] of entries(spec.presets)) {
      const path = [NODE_SETTINGS, name, 'presets', label]
      for (const field of ['selection_choices', 'choices']) {
        if (preset[field] === undefined) continue
        const domain = choices(preset[field], ...path, field)
        if (
          field === 'choices' &&
          domain.some((x) => x.includes('|') || x.trim() !== x)
        )
          invalid(
            'Use choices without | or surrounding spaces.',
            ...path,
            field
          )
      }
      if (preset.initial_value !== undefined) {
        try {
          const value = scalar(preset.initial_value, name, name)
          if (value < Number(spec.minimum) || value > Number(spec.maximum))
            throw new Error('Initial value outside the declared bounds.')
        } catch (error) {
          invalid(error.message, ...path, 'initial_value')
        }
      }
    }
  }
  const selection = choices(
    nodes.Selection?.choices ?? '["first","second"]',
    NODE_SETTINGS,
    'Selection',
    'choices'
  )
  if (selection.some((item) => item.includes('|') || item !== item.trim()))
    invalid(
      'Use choices without | or surrounding spaces.',
      NODE_SETTINGS,
      'Selection',
      'choices'
    )
  return {
    tree,
    root,
    hosts,
    targets,
    locations: locationsFor(s.workflow_locations ?? {}, hosts),
    limit: +(s.General.max_parallel_stages ?? 8),
    nodes,
    selection,
    options: choices(
      nodes[JSON_FIELD]?.selection_choices ?? '["value"]',
      NODE_SETTINGS,
      JSON_FIELD,
      'selection_choices'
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
    if ('General' in tree && !object(tree.General))
      fail('invalid_configuration', 'Expected a settings section.')
    Object.assign(tree, pick(machine.tree, ['Hosts', 'workflow_locations']))
    tree.General = {
      ...machine.tree.General,
      ...tree.General,
      runs_directory: machine.tree.General.runs_directory,
    }
    function restore(group, configured, fields) {
      for (const [key, item] of entries(group)) {
        if (key === '__extra') continue
        for (const field of fields) delete item[field]
        Object.assign(item, pick(at(configured, [key]) ?? {}, fields))
      }
    }
    restore((tree.Executables ??= {}), machine.tree.Executables, [
      'binary',
      'environments',
      'endpoint',
      'script_directory',
      'environment',
    ])
    restore(
      tree[NODE_SETTINGS]?.Parameters,
      machine.tree[NODE_SETTINGS]?.Parameters,
      ['template', 'schema']
    )
  }
  if (restricted() && machine)
    for (const k of ['General', 'Hosts', 'workflow_locations'])
      if (k in machine.tree && !(k in tree)) tree[k] = machine.tree[k]
  const config = configuration(tree)
  if (restricted() && machine) config.locations = machine.locations
  if (
    restricted() &&
    machine &&
    (config.root !== machine.root ||
      digest(config.hosts) !== digest(machine.hosts) ||
      (machine.limit !== 0 &&
        (config.limit === 0 || config.limit > machine.limit)) ||
      Object.values(config.targets).some(
        (t) => t.endpoint || t.environment?.CORAL_PLUGINS
      ))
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
  const base = join(
    process.env.XDG_STATE_HOME || join(homedir(), '.local/state'),
    'dealiix'
  )
  const programs = {}
  for (const [name, command] of [
    ['Python', 'python3'],
    ['Bash', 'bash'],
  ]) {
    for (const dir of (process.env.PATH ?? '').split(delimiter)) {
      const binary = join(dir, command)
      if (!isAbsolute(binary)) continue
      try {
        accessSync(binary, constants.X_OK)
        if (!statSync(binary).isFile()) continue
        programs[name] = {
          kind: 'General interpreter',
          target: 'localhost',
          binary,
          script_source: 'Instance',
        }
        break
      } catch {
        continue
      }
    }
  }
  return configuration({
    General: {
      runs_directory: leaf(
        join(base, 'runs'),
        '[DirectoryName]',
        'Run records'
      ),
      max_parallel_stages: leaf(
        '8',
        '[Integer range 0...128 (inclusive)]',
        'Maximum concurrent stages per run across all hosts. Use 0 for no limit.'
      ),
    },
    Hosts: compile({
      localhost: { connection: 'Local', root: join(base, 'localhost') },
    }),
    workflow_locations: {},
    Executables: compile(programs),
    [NODE_SETTINGS]: structuredClone(schema.properties[NODE_SETTINGS].default),
  })
}
