import { basename } from 'node:path/posix'
import { isParameterLeaf } from '../../../src/lib/parameters/parameterFileFormat.ts'
import { fail, type Discovery, type JsonObject } from './backend.ts'
import type { Invocation } from './bashWords.ts'

export const fileType = 'orchestrator::LocalFile'

type Field = {
  kind: 'input' | 'output' | 'config'
  key: string
  dynamic?: boolean
  path?: string
}
export type Program = {
  type: string
  target: string
  host: string
  binary: string
  argv: (string | Field)[]
}

function section(entry: unknown): JsonObject {
  return entry && typeof entry === 'object' ? (entry as JsonObject) : {}
}

function value(entry: unknown) {
  return isParameterLeaf(entry) ? entry.value : undefined
}

// Resolve only public command templates for local, non-delegated targets.
// No guessing from the registry label or discovery of commands on PATH.
function programFor(
  profile: JsonObject,
  spec: JsonObject
): Program | undefined {
  const name = value(spec.node_id)
  const host = value(spec.target)
  const binary = value(spec.binary)
  if (!name || !binary?.startsWith('/') || !host) return
  const machine = section(section(profile.Hosts)[host])
  if (
    !value(machine.workdir) ||
    value(machine.address) ||
    (value(machine.scheduler) ?? 'none') !== 'none' ||
    value(spec.plugin) ||
    value(spec.python_plugins) ||
    value(spec.script_directory) ||
    value(spec.instance_argv) === 'true' ||
    value(spec.mpi_enabled) === 'true' ||
    Object.keys(section(spec.environment)).length
  )
    return

  const args = section(spec.argv)
  const argv: Program['argv'] = []
  const ports = new Set<string>()
  const count = Object.keys(args).length
  for (let i = 0; i < count; i++) {
    const raw = value(args[i])
    if (raw === undefined) return
    const config = /^\{config\.([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(raw)
    const alias = /^\{(input|output):([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(raw)
    const fixed = /^\{(input|output)s\.([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(raw)
    if (config) {
      const key = config[1]
      const initial = value(section(spec.config)[key])
      if (initial === undefined || /[{}\0\n\r]/.test(initial)) return
      argv.push({ kind: 'config', key })
    } else if (alias || fixed) {
      const [, side, key] = (alias ?? fixed)!
      const kind = side as 'input' | 'output'
      const port = section(section(spec[side + 's'])[key])
      if (
        alias
          ? value(spec.instance_file_ports) !== 'true' ||
            Object.hasOwn(section(spec[side + 's']), key)
          : value(port.type) !== 'file'
      )
        return
      ports.add(side + ':' + key)
      argv.push({ kind, key, dynamic: !!alias, path: value(port.path) })
    } else if (/[{}]/.test(raw)) return
    else argv.push(raw)
  }
  for (const kind of ['input', 'output']) {
    if (
      Object.keys(section(spec[kind + 's'])).some(
        (key) => !ports.has(kind + ':' + key)
      )
    )
      return
  }
  if (!argv.some((arg) => typeof arg !== 'string' && arg.kind === 'output'))
    return
  return {
    type: 'orchestrator::' + name,
    target: value(spec.file_target_id) ?? name,
    host,
    binary,
    argv,
  }
}

export function programsFor(discovery: Discovery) {
  const { header, registry } = discovery
  if (
    header.id !== 'orchestrator' ||
    !header.operations?.includes('configure') ||
    !header.configuration ||
    !Object.hasOwn(registry, fileType)
  )
    fail(
      'unsupported_backend',
      'Select a Coral orchestrator with a local executable profile.'
    )
  const programs = new Map<string, Program>()
  for (const spec of Object.values(section(header.configuration.Executables))) {
    const program = programFor(header.configuration, section(spec))
    if (program && Object.hasOwn(registry, program.type))
      programs.set(program.type, program)
  }
  return programs
}

function fileName(path: string) {
  // The backend passes resolved paths. Avoid changing argv semantics by
  // turning a file into a command-line option in the flat Bash workspace.
  if (
    !path ||
    path.startsWith('-') ||
    path === '.' ||
    path === '..' ||
    /[/{}\\\0\n\r]/.test(path)
  )
    fail(
      'unsupported_file',
      'Use a single relative file name without a leading dash.'
    )
  return path
}

export function matchCommand(
  programs: Map<string, Program>,
  command: Invocation
) {
  const [binary, ...args] = command.words
  const matches = [...programs.values()].filter(
    (program) =>
      (program.binary === binary || basename(program.binary) === binary) &&
      args.length === program.argv.length &&
      program.argv.every((arg, i) =>
        typeof arg === 'string'
          ? args[i] === arg
          : !arg.path || args[i] === arg.path
      )
  )
  if (matches.length !== 1)
    fail(
      'unsupported_bash',
      `Line ${command.line}: ${matches.length ? 'ambiguous' : 'no'} matching local file command for ${binary}. Check the active profile and literal arguments.`
    )
  const program = matches[0]
  const fields = {
    input: new Map<string, string>(),
    output: new Map<string, string>(),
    config: new Map<string, string>(),
  }
  program.argv.forEach((arg, i) => {
    if (typeof arg === 'string') return
    const values = fields[arg.kind]
    if (values.has(arg.key) && values.get(arg.key) !== args[i])
      fail(
        'unsupported_bash',
        `Line ${command.line}: conflicting values for ${arg.key}.`
      )
    if (arg.kind === 'config' && /[{}\0\n\r]/.test(args[i]))
      fail(
        'unsupported_bash',
        `Line ${command.line}: expected a plain value for ${arg.key}.`
      )
    values.set(arg.key, arg.kind === 'config' ? args[i] : fileName(args[i]))
  })
  return { program, ...fields }
}
