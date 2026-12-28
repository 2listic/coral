import { basename, join } from 'node:path'
import { configuration } from './configuration.mjs'
import {
  order,
  CONTROL,
  FILE,
  compile,
  entries,
  fail,
  map,
  pick,
} from './core.mjs'
import { registryFor } from './registry.mjs'
import { allocate, usedNames } from './resources.mjs'

const unsupported = (msg) => fail('unsupported_source', msg)
class Graph {
  constructor(registry) {
    this.registry = registry
    this.types = {}
    this.nodes = {}
    this.edges = {}
  }
  add(type, fields) {
    const id = String(Object.keys(this.nodes).length)
    if (+id >= 256) unsupported('Import at most 256 nodes')
    this.types[type] = pick(this.registry[type], [
      'inputs',
      'outputs',
      'dynamic_ports',
    ])
    this.nodes[id] = { id, kind: 'registered', type, ...fields }
    return id
  }
  connect(a, out, b, input) {
    this.edges[Object.keys(this.edges).length] = {
      source: { node: a, port: out },
      target: { node: b, port: input },
    }
  }
  workflow() {
    const parents = map(this.nodes, () => []),
      depth = {},
      rows = {}
    for (const e of Object.values(this.edges))
      parents[e.target.node].push(e.source.node)
    for (const id of order(Object.keys(this.nodes), parents)) {
      const col = (depth[id] = Math.max(
        0,
        ...parents[id].map((p) => depth[p] + 1)
      ))
      rows[col] ??= 0
      this.nodes[id].position = { x: col * 360, y: rows[col]++ * 240 }
    }
    return { nodes: this.nodes, edges: this.edges }
  }
  document() {
    return {
      version: 1,
      registry: 'orchestrator',
      registries: { orchestrator: this.types },
      workflow: this.workflow(),
    }
  }
}

// Parse the supported literal subset. No shell is started during import.
export function parseCommands(source, args = [], remote = false) {
  if (source.includes('\0') || (remote && /[\n\r]/.test(source)))
    unsupported('Expected one command per line')
  const variables = new Map(args.map((v, i) => [String(i + 1), v])),
    commands = []
  let budget = 1048576
  for (const [index, line] of source.split(/\r?\n/).entries()) {
    const reject = (msg) => unsupported('Line ' + (index + 1) + ': ' + msg)
    if (
      !line.trim() ||
      line.trimStart().startsWith('#') ||
      (!commands.length && line.trim() === 'set -euo pipefail')
    )
      continue
    const assignment = line.match(/^[ \t]*([a-z][A-Za-z0-9_]*)=/)
    let started = Boolean(assignment),
      word = '',
      quote = '',
      directory
    const words = []
    function flush() {
      if (started) words.push(word)
      started = false
      word = ''
    }
    for (let i = assignment?.[0].length ?? 0; i < line.length; i++) {
      const c = line[i]
      if (!quote && /[ \t]/.test(c)) {
        flush()
        continue
      }
      if (remote && !quote && line.startsWith('&&', i)) {
        flush()
        if (
          directory ||
          words.length !== 2 ||
          words[0] !== 'cd' ||
          !words[1] ||
          words[1].startsWith('-')
        )
          reject('Use cd DIRECTORY && COMMAND over SSH')
        directory = words[1]
        words.length = 0
        i++
        continue
      }
      if (!started && c === '#') break
      started = true
      if (c === quote) quote = ''
      else if (!quote && ["'", '"'].includes(c)) quote = c
      else if (quote === "'") word += c
      else if (c === '\\') {
        if (!line[++i] || (quote && !'$"\\\x60'.includes(line[i])))
          reject('Unsupported escape')
        word += line[i]
      } else if (c === '$' && quote === '"') {
        const m = line
          .slice(i + 1)
          .match(/^([a-zA-Z_]\w*|[1-9])|^\{([a-zA-Z_]\w*|[1-9]\d*)\}/)
        const v = m && variables.get(m[1] ?? m[2])
        if (v == null) reject('Missing variable or argument')
        budget -= v.length
        if (budget < 0) reject('Expanded script exceeds 1 MiB')
        word += v
        i += m[0].length
      } else if (c === '\x60' || (!quote && !/[\w./:+,@%=-]/.test(c)))
        reject('Use literal words or quoted variables')
      else word += c
    }
    if (quote) reject('Unclosed quote')
    flush()
    if (assignment) {
      if (words.length !== 1) reject('Use a separate line for each assignment')
      variables.set(assignment[1], words[0])
    } else {
      if (
        !words[0] ||
        commands.length >= 128 ||
        (!words[0].startsWith('/') && words[0].includes('='))
      )
        reject('Expected an executable')
      commands.push({ words, directory })
    }
  }
  if (!commands.length) unsupported('No executable commands found')
  return commands
}

function absolute(p) {
  if (!p?.startsWith('/') || /[{}\0\n\r]/.test(p))
    unsupported('Expected an absolute path')
  return p
}

export function propose(commands, options, config) {
  const hosts = new Map(),
    hostNames = new Set(Object.keys(config.hosts)),
    used = usedNames(config)
  const edits = [],
    registry = {},
    graph = new Graph(registry),
    tree = structuredClone(config.tree)
  function add(section, key, fields) {
    const entry = compile(fields)
    edits.push({ action: 'add', path: [section, key], entry })
    tree[section][key] = entry
    if (edits.length > 100) unsupported('Too many additions')
  }
  let previous
  for (let { words } of commands) {
    let address = '',
      user = '',
      dir = options.local_workdir
    if (['ssh', '/usr/bin/ssh'].includes(words[0])) {
      const m = words[1]?.match(/^(?:(\w[\w.-]*)@)?([a-zA-Z0-9][\w.-]*)$/)
      if (!m || words.length !== 3)
        unsupported('Expected ssh [user@]host command')
      user = m[1] ?? ''
      address = m[2]
      const remote = parseCommands(words[2], [], true)[0]
      words = remote.words
      dir = remote.directory ?? ''
      if (!dir.startsWith('/')) dir = join(absolute(options.remote_home), dir)
    }
    absolute(dir)
    const id = JSON.stringify([address, user, dir])
    if (!hosts.has(id)) {
      const key = allocate(address || 'local', hostNames)
      hosts.set(id, key)
      add('Hosts', key, {
        connection: address ? 'SSH' : 'Local',
        root: dir,
        ...(address ? { address } : {}),
        directories: { workdir: dir, rundir: join(dir, '.coral-runs') },
        ...(user ? { ssh: { user } } : {}),
      })
    }
    const binary = absolute(words[0]),
      name = allocate(basename(binary), used),
      type = 'orchestrator::' + name
    const argv = ['-C', '{workdir}', binary],
      defaults = {}
    words.slice(1).forEach((v, i) => {
      if (/[{}\0\n\r]/.test(v)) unsupported('Expected plain arguments')
      if (v.startsWith('-')) argv.push(v)
      else {
        const k = 'arg' + (i + 1)
        defaults[k] = v
        argv.push('{config.' + k + '}')
      }
    })
    add('Executables', name, {
      kind: 'General executable',
      target: hosts.get(id),
      node_id: name,
      binary: '/usr/bin/env',
      dependency_ports: true,
      argv: { ...argv },
      config: defaults,
    })
    registry[type] = {
      inputs: {
        After: { name: 'After', type: CONTROL, max_connections: null },
      },
      outputs: { Completed: { name: 'Completed', type: CONTROL } },
    }
    const key = graph.add(type, { configuration: defaults })
    if (previous != null) graph.connect(previous, 'Completed', key, 'After')
    previous = key
  }
  configuration(tree)
  return {
    document: graph.document(),
    edits,
    notes: [
      'Review paths, arguments and host permissions before applying these additions.',
      'Commands run in sequence. Review file dependencies and transfers separately.',
    ],
  }
}

function matchProgram(t, words) {
  if (
    t.ssh ||
    t.scheduler !== 'none' ||
    t.delegated ||
    t.script_directory ||
    t.instance_argv ||
    t.mpi_enabled === 'true' ||
    entries(t.environment).length ||
    !t.argv?.length ||
    t.argv.length !== words.length - 1 ||
    ![t.binary, basename(t.binary)].includes(words[0])
  )
    return
  const fields = { input: {}, output: {}, config: {} },
    settings = {}
  for (const [i, arg] of t.argv.entries()) {
    const v = words[i + 1],
      m = arg.match(
        /^\{(config\.|inputs\.|outputs\.|input:|output:)([a-zA-Z_]\w*)\}$/
      )
    if (!m) {
      if (v !== arg || /[{}]/.test(v)) return
      continue
    }
    const side = m[1].replace(/s?[.:]$/, ''),
      k = m[2]
    if (/[{}\0\n\r]/.test(v)) return
    if (side === 'config') {
      if (!t.config[k]?.value && t.config[k]?.value !== '') return
    } else {
      const p = t.ports[side + 's'][k]
      if (m[1].endsWith(':')) {
        if (p || !t.instance_file_ports) return
        if (!Object.hasOwn(fields[side], k))
          (settings['file_' + side + 's'] ??= []).push({ id: k, port_id: k })
      } else if (p?.type !== FILE || (p.path && p.path !== v)) return
      if (!v || ['.', '..'].includes(v) || v.startsWith('-') || /[/\\]/.test(v))
        fail('unsupported_file', 'Use a single relative file name')
    }
    if (Object.hasOwn(fields[side], k) && fields[side][k] !== v) return
    fields[side][k] = v
  }
  if (!entries(fields.output).length) return
  for (const side of ['input', 'output'])
    if (
      Object.keys(t.ports[side + 's']).some(
        (k) => !Object.hasOwn(fields[side], k)
      )
    )
      return
  if (entries(fields.config).length) settings.configuration = fields.config
  return { fields, settings }
}

export function registered(commands, config, registry) {
  const graph = new Graph(registry),
    files = new Map(),
    hosts = new Set()
  const steps = commands.map(({ words }) => {
    const matches = entries(config.targets)
      .map(([k, t]) => [k, t, registry[k] && matchProgram(t, words)])
      .filter((row) => row[2])
    if (matches.length !== 1)
      unsupported(
        (matches.length ? 'ambiguous' : 'no matching') +
          ' local file command for ' +
          words[0]
      )
    const [type, t, { fields, settings }] = matches[0]
    hosts.add(t.host_name)
    if (hosts.size > 1) unsupported('Use one local host')
    return { id: graph.add(type, settings), target: t.name, fields }
  })
  for (const { id, target, fields } of steps)
    for (const side of ['input', 'output'])
      for (const [port, path] of entries(fields[side])) {
        if (side === 'output' && files.has(path))
          unsupported('Cannot overwrite ' + path)
        if (!files.has(path))
          files.set(
            path,
            graph.add('orchestrator::LocalFile', {
              name: path,
              configuration: {
                target,
                path,
                location: side === 'input' ? 'workdir' : 'rundir',
                input_file: false,
                output_file: false,
              },
            })
          )
        const file = files.get(path)
        graph.nodes[file].configuration[side + '_file'] = true
        if (side === 'input') graph.connect(file, 'Read by', id, port)
        else graph.connect(id, port, file, 'Produced by')
      }
  const names = (produced) =>
    [...files]
      .filter(
        ([, id]) => graph.nodes[id].configuration.output_file === produced
      )
      .map(([name]) => name)
  return {
    document: graph.document(),
    registry_digest: registry.__backend.registry_digest,
    inputs: names(false),
    outputs: names(true),
    notes: [
      'Only declared file dependencies impose ordering. Review the graph before submitting it.',
    ],
  }
}

/** Translate a supported source subset into a workflow proposal without executing the source. */
export async function importSource(config, r, discover = registryFor) {
  const options = r.options ?? {},
    args = r.arguments ?? [],
    result = { configuration_digest: config.digest }
  if (r.language === 'python') {
    const registry = await discover(config)
    const candidates = Object.keys(config.targets).filter(
      (k) => registry[k]?.value?.registry?.__backend?.id === 'coral-python'
    )
    if (!candidates.length)
      fail(
        'unsupported_language',
        'Configure a coral-python target to import Python.'
      )
    if (args.length || Object.keys(options).some((k) => k !== 'target'))
      unsupported('Python accepts only the target option')
    const target =
      options.target ?? (candidates.length === 1 ? candidates[0] : null)
    if (!candidates.includes(target))
      fail(
        'unknown_scope',
        'Select options.target from ' + candidates.join(', ')
      )
    const document = pythonGraph(
      r.source,
      registry,
      target,
      Object.fromEntries(
        entries(registry[target].value.registry).map(([k, v]) => [
          k,
          Object.keys(v.inputs ?? {}),
        ])
      )
    )
    return {
      ...result,
      document,
      registry_digest: registry.__backend.registry_digest,
      notes: [
        'Only data dependencies impose order. Review the graph before submitting it.',
      ],
    }
  }
  if (r.language && r.language !== 'bash')
    fail(
      'unsupported_language',
      'Choose a language advertised by this backend.'
    )
  const commands = parseCommands(r.source, args)
  if (
    options.mode === 'propose' &&
    Object.keys(options).every((k) =>
      ['mode', 'local_workdir', 'remote_home'].includes(k)
    )
  )
    return { ...result, ...propose(commands, options, config) }
  if (
    (options.mode ?? 'registered') === 'registered' &&
    Object.keys(options).every((k) => k === 'mode')
  )
    return {
      ...result,
      ...registered(commands, config, await registryFor(config)),
    }
  unsupported('Unsupported import options')
}

// Only expression statements, simple bindings and registered modules are
// accepted. Tokens become graph nodes without importing or calling user code.
export function pythonGraph(source, registry, target, orders) {
  const child = registry[target]?.value?.registry
  if (!child || Array.isArray(child))
    fail('target_unavailable', 'Cannot access the Python registry on ' + target)
  const graph = new Graph(child),
    root = new Graph(registry),
    bindings = new Map(),
    modules = new Map()
  const tokens =
    /[ \t]+|#[^\n]*|\r?\n|[A-Za-z_]\w*|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|[=(),.]/y
  const lines = [[]]
  for (let offset = 0; offset < source.length; ) {
    tokens.lastIndex = offset
    const token = tokens.exec(source)?.[0]
    if (!token) unsupported('Unsupported Python syntax')
    offset = tokens.lastIndex
    if (token.endsWith('\n')) lines.push([])
    else if (!/^[ #\t]/.test(token)) lines.at(-1).push(token)
  }
  for (const [index, line] of lines.entries()) {
    if (!line.length) continue
    const reject = (reason) =>
      unsupported('Line ' + (index + 1) + ': ' + reason)
    let pos = 0
    function take(expected) {
      const t = line[pos++]
      if (!t || (expected && t !== expected))
        reject('Expected ' + (expected || 'expression'))
      return t
    }
    function identifier() {
      const name = take()
      if (!/^[a-zA-Z_]\w*$/.test(name)) reject('Expected a name')
      return name
    }
    function expr(depth = 0, required = true) {
      if (depth > 128) reject('Python expression nesting is too deep')
      let name = take(),
        id
      if (bindings.has(name)) return bindings.get(name)
      if (line[pos] === '.') {
        pos++
        if (!modules.has(name)) reject('Unregistered module')
        name = modules.get(name) + '.' + identifier()
      }
      if (line[pos] === '(') {
        const def = child[name]
        if (def?.node_type !== 'function')
          reject('Unregistered Python function ' + name)
        const ports = def.inputs,
          order = orders?.[name],
          args = new Map()
        pos++
        let named = false
        while (line[pos] !== ')') {
          let port
          if (line[pos + 1] === '=') {
            port = identifier()
            pos++
            named = true
          } else {
            if (named) reject('Positional argument after named argument')
            if (
              !order ||
              order.length !== entries(ports).length ||
              new Set(order).size !== order.length ||
              order.some((k) => !Object.hasOwn(ports, k))
            )
              reject('Use named arguments')
            port = order[args.size]
          }
          if (!Object.hasOwn(ports, port) || args.has(port))
            reject('Unknown or repeated argument')
          const arg = expr(depth + 1)
          const expected = ports[port].type,
            actual = arg.port.type
          if (
            !['any', actual].includes(expected) &&
            actual !== 'any' &&
            !(actual === 'int' && expected === 'float') &&
            !(actual === 'bool' && ['int', 'float'].includes(expected)) &&
            !arg.port.bases?.includes(expected)
          )
            reject('Incompatible value for ' + name + '.' + port)
          args.set(port, arg)
          if (line[pos] !== ',') break
          pos++
        }
        take(')')
        if (args.size !== entries(ports).length)
          reject('Supply all inputs for ' + name)
        id = graph.add(name)
        for (const [port, v] of args) graph.connect(v.id, v.key, id, port)
      } else {
        if (!required) reject('Expected a function call')
        let value = name
        if (/^["']/.test(name)) {
          try {
            value = name.startsWith('"')
              ? JSON.parse(name)
              : JSON.parse(
                  '"' +
                    name
                      .slice(1, -1)
                      .replaceAll("\\'", "'")
                      .replaceAll('"', '\\"') +
                    '"'
                )
          } catch {
            reject('Invalid string literal')
          }
          name = 'str'
        } else if (['True', 'False'].includes(name)) {
          value = name.toLowerCase()
          name = 'bool'
        } else if (Number.isFinite(Number(name))) {
          name = /[.Ee]/.test(name) ? 'float' : 'int'
          if (name === 'int' && !Number.isSafeInteger(Number(value)))
            reject('Integer exceeds the safe range')
          value = String(Number(value))
        } else reject('Expected a literal or value')
        if (child[name]?.node_type !== 'primitive' || !value.isWellFormed())
          reject('Unsupported literal')
        id = graph.add(name, { value })
      }
      if (!required) return
      const outputs = entries(child[name].outputs)
      if (outputs.length !== 1)
        reject('Expected exactly one output from ' + name)
      return { id, key: outputs[0][0], port: outputs[0][1] }
    }
    if (line[0] === 'import') {
      pos++
      for (;;) {
        const module = identifier()
        let alias = module
        if (line[pos] === 'as') {
          pos++
          alias = identifier()
        }
        if (
          modules.has(alias) ||
          bindings.has(alias) ||
          !Object.keys(child).some((k) => k.startsWith(module + '.'))
        )
          reject('Expected a registered module')
        modules.set(alias, module)
        if (line[pos] !== ',') break
        pos++
      }
    } else if (line[1] === '=') {
      const name = identifier()
      pos++
      if (modules.has(name)) reject('Cannot reassign a module alias')
      bindings.set(name, expr())
    } else expr(0, false)
    if (pos !== line.length) reject('Unexpected token')
  }
  if (!entries(graph.nodes).length)
    unsupported('Expected a Python expression graph')
  root.add(target, {
    kind: 'delegated',
    registry: 'python',
    workflow: graph.workflow(),
  })
  const doc = root.document()
  doc.registries.python = graph.types
  return doc
}
