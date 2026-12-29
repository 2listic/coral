import {
  chmodSync,
  closeSync,
  constants,
  openSync,
  fstatSync,
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
} from 'node:fs'
import { basename, delimiter, dirname, isAbsolute, join } from 'node:path'
import { location } from './bindings.mjs'
import { configuration } from './configuration.mjs'
import {
  inside,
  atomic,
  check,
  compile,
  digest,
  editors,
  encode,
  fail,
  files,
  isLeaf,
  locked,
  map,
  object,
  relative,
  reserved,
  sha,
  values,
} from './core.mjs'
import { accessible, call, get, mediated } from './machine.mjs'
import {
  checkOutput,
  parameterText,
  parsePrm,
  parseSchema,
  parseTemplate,
  preview,
} from './parameters.mjs'
import { checkValues } from './values.mjs'
const limit = 4 * 1024 * 1024
const revision = (bytes) => 'sha256:' + sha(bytes)
export function usedNames(config) {
  return new Set([
    ...Object.keys(config.tree.Executables),
    ...Object.values(config.targets).map((t) => t.name),
    ...[...reserved, ...Object.keys(config.targets)].map(
      (k) => k.split('::')[1]
    ),
  ])
}

export function allocate(raw, used, prefix = 'node_') {
  let base = raw.replace(/[^A-Za-z0-9_-]/g, '_')
  if (!/^[a-zA-Z]/.test(base)) base = prefix + base
  base = base.slice(0, 60)
  let name = base
  for (let i = 2; used.has(name); i++) name = base + '_' + i
  used.add(name)
  return name
}

async function candidates(config, r) {
  const scopes = Object.keys(config.hosts)
  if (!scopes.length) scopes.push('local')
  const scope =
    r.scope ?? scopes.find((k) => !config.hosts[k]?.ssh) ?? scopes[0]
  if (!scopes.includes(scope)) fail('unknown_scope', 'Choose a configured host')
  const host = config.hosts[scope] ?? {},
    query = (r.query ?? '').toLowerCase(),
    selected = r.candidate_ids ?? []
  const paths = new Map()
  const path = mediated(host)
    ? (await call(host, ['sh', '-c', 'printf %s "$PATH"'])).stdout.toString()
    : process.env.PATH
  scan: for (const dir of new Set(
    (path ?? '').split(mediated(host) ? ':' : delimiter).filter(isAbsolute)
  )) {
    let names
    try {
      names = mediated(host)
        ? (
            await call(host, [
              'find',
              dir,
              '-maxdepth',
              '1',
              '-type',
              'f',
              '-print0',
            ])
          ).stdout
            .toString()
            .split('\0')
            .filter(Boolean)
            .map((p) => basename(p))
        : readdirSync(dir)
    } catch {
      continue
    }
    for (const name of names.sort()) {
      const file = join(dir, name)
      if (!name.toLowerCase().includes(query) || /\p{C}/u.test(file)) continue
      const id = sha(scope + '\0' + file)
      if (
        (selected.length && !selected.includes(id)) ||
        !(await accessible(host, file))
      )
        continue
      paths.set(id, file)
      if (!selected.length && paths.size > 100) break scan
    }
  }
  if (!selected.length)
    return {
      scope,
      scopes,
      truncated: paths.size > 100,
      candidates: [...paths].slice(0, 100).map(([id, description]) => ({
        id,
        label: basename(description),
        description,
      })),
    }
  const draft = structuredClone(config.tree),
    used = usedNames(config)
  if (!config.hosts[scope])
    draft.Hosts[scope] = compile({
      connection: 'Local',
      root: join(dirname(config.root), 'localhost'),
    })
  const additions = selected.map((id) => {
    const file = paths.get(id)
    if (!file)
      fail(
        'stale_candidate',
        'A command is no longer available on this host. Discover nodes again.'
      )
    const name = allocate(basename(file), used, 'Command_')
    draft.Executables[name] = compile({
      kind: 'General executable',
      target: scope,
      binary: file,
      node_id: name,
      argv: {},
      instance_file_ports: true,
    })
    return name
  })
  configuration(draft)
  return {
    configuration: draft,
    instructions:
      'Commands on PATH can run arbitrary code with the execution account’s permissions. Review ' +
      additions.join(', ') +
      ' under Executables, including fixed arguments, file ports and host directories, before applying this profile.',
  }
}

function eligible(name) {
  return name.length <= 128 && /^[a-zA-Z0-9_][a-zA-Z0-9_. -]*\.json$/.test(name)
}

function content(file, type) {
  if (!existsSync(file))
    fail(
      type === 'workflow' ? 'workflow_not_found' : 'parameter_file_not_found',
      'File does not exist'
    )
  let fd
  const invalidFile =
    type === 'workflow' ? 'invalid_workflow_file' : 'parameter_file_access'
  try {
    fd = openSync(
      file,
      constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW
    )
  } catch (error) {
    fail(invalidFile, error.message)
  }
  try {
    const info = fstatSync(fd)
    if (!info.isFile()) fail(invalidFile, 'Expected a regular file')
    if (info.size > limit)
      fail(
        type === 'workflow' ? 'workflow_too_large' : 'parameter_file_too_large',
        'File exceeds 4 MiB'
      )
    return readFileSync(fd)
  } finally {
    closeSync(fd)
  }
}

function store(file, bytes) {
  const mode = existsSync(file)
    ? statSync(file).mode & 0o666
    : 0o666 & ~process.umask()
  atomic(file, bytes)
  chmodSync(file, mode)
}

async function archive(config, r) {
  const l = config.locations[r.location_id]
  if (!l)
    fail('unknown_workflow_location', 'Select a configured workflow location')
  if (r.operation === 'write_workflow' && !l.writable)
    fail('workflow_read_only', 'This workflow location is read-only')
  if (mediated(l.host)) return (await import('./remote.mjs')).archive(l, r)
  const name = r.workflow_name
  const entry = (name) => {
    const bytes = content(join(l.directory, name), 'workflow')
    let network
    try {
      network = JSON.parse(bytes)
    } catch {
      fail('invalid_network', 'Stored workflow is not valid JSON')
    }
    if (!object(network?.workflow))
      fail('invalid_network', 'Stored JSON is not a workflow')
    return { name, revision: revision(bytes), network }
  }
  if (r.operation === 'list_workflows') {
    const result = []
    for (const key of readdirSync(l.directory).filter(eligible).sort()) {
      try {
        const item = entry(key)
        result.push({ name: key, revision: item.revision })
      } catch {
        /* Skip inaccessible entries and unrelated JSON documents. */
      }
    }
    return { entries: result }
  }
  if (!eligible(name))
    fail('invalid_workflow_name', 'Expected a workflow JSON basename')
  if (r.operation === 'read_workflow') {
    const result = entry(name)
    check(
      result.network.registries ? 'workflow-v1' : 'network',
      result.network,
      'invalid_network'
    )
    return result
  }
  const file = join(l.directory, name)
  return locked(file, () => {
    const current = existsSync(file)
      ? revision(content(file, 'workflow'))
      : null
    if (current !== r.expected_revision)
      fail('workflow_conflict', 'Workflow changed or already exists')
    let bytes = encode(r.network)
    if (Buffer.byteLength(bytes) > limit) bytes = JSON.stringify(r.network)
    if (Buffer.byteLength(bytes) > limit)
      fail('workflow_too_large', 'Workflow exceeds 4 MiB')
    store(file, bytes)
    return { name, revision: revision(bytes) }
  })
}

function source(t, name, template) {
  const prefix = name.match(/^\{(workdir|workflowdir)\}\//)
  const root =
    prefix?.[1] === 'workflowdir' ? t.workflow_directory : t.directory
  const path = prefix ? name.slice(prefix[0].length) : name
  if (
    !root ||
    !relative(path) ||
    !(template ? /\.(prm|json|ya?ml)$/ : /\.(prm|json)$/).test(path)
  )
    fail(
      'invalid_parameter_path',
      'Use a supported relative parameter file path in a configured workdir or workflowdir'
    )
  const full = join(root, path)
  if (mediated(t)) return full
  if (!existsSync(dirname(full)))
    fail('parameter_file_not_found', 'Directory does not exist')
  const parent = realpathSync(dirname(full))
  if (
    !inside(realpathSync(root), parent) &&
    !(
      root === t.directory &&
      t.parameter_directory &&
      inside(realpathSync(t.parameter_directory), parent)
    )
  )
    fail(
      'parameter_file_access',
      'Parameter file is outside its configured directory'
    )
  return join(parent, basename(full))
}

function nativeSettings(old, changes) {
  return map(changes, (arg, k) => {
    const prev = old?.[k]
    if (!object(arg) || !object(prev)) return arg
    if (!isLeaf(prev)) return nativeSettings(prev, arg)
    const result = { ...arg, default_value: prev.default_value }
    if (!prev.editor && prev.pattern_description !== undefined)
      delete result.editor
    return result
  })
}

async function parameters(t, r) {
  const saving = r.operation === 'write_parameters',
    template = t?.parameter_generator && !saving
  if (!t?.delegated && !template)
    fail('unknown_parameter_target', 'Select an installed CORAL target')
  const file = source(t, r.resource_id, template)
  if (mediated(t))
    return (await import('./remote.mjs')).parameters(t, r, file, nativeSettings)
  function access() {
    const bytes = content(file, 'parameter'),
      rev = revision(bytes)
    let text, tree, wrapper
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      if (template) tree = parseTemplate(file, text).tree
      else if (file.endsWith('.prm')) tree = parsePrm(text)
      else {
        tree = JSON.parse(text)
        if (typeof tree.files?.['parameters.prm'] === 'string') {
          wrapper = tree
          tree = parsePrm(wrapper.files['parameters.prm'])
        }
      }
    } catch (e) {
      if (e.diagnostic) throw e
      fail('invalid_parameter_file', e.message)
    }
    check('parameters', tree, 'invalid_parameters')
    if (!saving) return { parameters: editors(tree), revision: rev }
    if (rev !== r.expected_revision)
      fail(
        'parameter_conflict',
        'Parameters changed. Reopen them before saving.'
      )
    const edited = nativeSettings(tree, r.parameters)
    checkValues(editors(edited), t.name)
    if (digest(tree) === digest(edited)) return { revision: rev }
    if (wrapper) {
      wrapper.files['parameters.prm'] = parameterText(edited, 'parameters.prm')
      text = encode(wrapper)
    } else text = parameterText(edited, file)
    if (Buffer.byteLength(text) > limit)
      fail('parameter_file_too_large', 'Parameter file exceeds 4 MiB')
    store(file, text)
    return { revision: revision(text) }
  }
  return saving ? locked(file, access) : access()
}

function peer(item, defaultLocation) {
  if (item?.bound || !files.includes(item?.type)) return
  const opts = values(item.configuration ?? {})
  if (!opts.path) return
  return { ...opts, ...location(opts, defaultLocation, 'Connected File') }
}

async function resolveFiles(config, t, c) {
  if (t?.delegated) {
    const choices = new Map(),
      valid = new Set()
    for (const side of ['inputs', 'outputs']) {
      const direction = side.slice(0, -1)
      for (const { port_id, id } of c['file_' + side] ?? [])
        for (const item of c[side][port_id] ?? []) {
          const path = peer(item, 'workdir')?.path
          for (const name of [id, path].filter(Boolean)) {
            valid.add('{' + direction + ':' + name + '}')
            if (side === 'inputs') valid.add('{input_dir:' + name + '}')
          }
          choices.set(
            '{' + direction + ':' + id,
            (direction === 'input' ? 'Input' : 'Output') +
              ' · ' +
              id +
              (path && path !== id ? ' — ' + path : '')
          )
        }
    }
    return {
      choices: [...choices].map(([key, label]) => ({
        token: key + '}',
        label,
      })),
      valid: [...valid].sort(),
    }
  }
  if (!t?.parameter_generator)
    fail(
      'unknown_file_target',
      'Select an installed target that offers a File preview'
    )
  for (const port of ['template', 'schema'])
    if (t['parameter_' + port] && c.inputs[port]?.length)
      fail('invalid_edge', port + ' is fixed by the backend')
  async function connected(item) {
    const opts = peer(item, 'workdir')
    if (!opts || opts.output_file === 'true' || opts.location === 'rundir')
      return
    const owner =
      opts.target && opts.target !== 'auto'
        ? Object.values(config.targets).find((o) => o.name === opts.target)
        : t
    if (!owner || digest(owner.ssh ?? null) !== digest(t.ssh ?? null))
      fail('invalid_file', 'Connect a Transfer between execution hosts')
    const file = source(owner, '{' + opts.location + '}/' + opts.path, true)
    const bytes = mediated(owner)
      ? (
          await (
            await import('./remote.mjs')
          ).parameterFile(owner, '{' + opts.location + '}/' + opts.path, true)
        ).content
      : content(file, 'parameter')
    return [opts.path, bytes.toString()]
  }
  const output = c.outputs['Output files']?.[0],
    dest = peer(output, 'rundir')
  const filename = output ? dest?.path : t.parameter_file
  let label = filename
    ? '{' + (dest?.location ?? 'rundir') + '}/' + filename
    : 'Resolved at execution'
  if (dest?.workdir_collection)
    label =
      '{workdir}/' + dest.workdir_collection + '/<run>/<stage>/' + filename
  const result = { message: 'Parameter file destination: ' + label }
  let template = { tree: {} },
    constrained = false,
    deferred = false,
    schema
  if (c.inputs.template?.length) {
    try {
      const item = await connected(c.inputs.template[0])
      if (item) {
        template = parseTemplate(...item)
        constrained = true
      } else {
        deferred = true
        result.message +=
          '\nTemplate resolved at execution. Edit explicit overrides here.'
      }
    } catch (e) {
      deferred = true
      result.message += '\n' + e.message
    }
  } else if (t.parameter_template) {
    template = parseTemplate(
      t.parameter_template,
      (await get(t, t.parameter_template)).toString()
    )
    constrained = true
  }
  if (t.parameter_schema || c.inputs.schema?.length) {
    checkOutput(filename)
    const item = t.parameter_schema
      ? [t.parameter_schema, (await get(t, t.parameter_schema)).toString()]
      : await connected(c.inputs.schema[0])
    if (item) schema = parseSchema(item[1]).schema
    else result.message += '\nSchema resolved at execution.'
  }
  if (!deferred || schema)
    Object.assign(result, preview(template, schema, constrained))
  return result
}

/** Dispatch discovery, source translation, parameter and workflow storage operations. */
export function access(config, r) {
  if (r.operation === 'import_workflow_source')
    return import('./source.mjs').then((m) => m.importSource(config, r))
  if (r.operation.endsWith('_nodes')) return candidates(config, r)
  if (r.operation.endsWith('_workflow') || r.operation === 'list_workflows')
    return archive(config, r)
  const t = config.targets[r.target_type]
  if (r.operation === 'resolve_files')
    return resolveFiles(config, t, r.connections)
  return parameters(t, r)
}
