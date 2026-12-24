import { basename } from 'node:path/posix'
import type { SavedWorkflow } from '../../../src/lib/types/executionService.js'
import { checkWorkflow, fail, type JsonObject } from './backend.ts'
import { parseBash, type Invocation } from './bashWords.ts'
import type { ConfigurationEdit } from './configuration.ts'
import { checkGraph } from './graphEditing.ts'

function leaf(value: string) {
  return {
    value,
    default_value: value,
    pattern: '[Anything]',
    pattern_description: '[Anything]',
    documentation: '',
  }
}

function absolute(path: string | undefined, field: string): string {
  if (!path?.startsWith('/') || /[{}\0\n\r]/.test(path))
    fail('unsupported_bash', 'Supply an absolute path for ' + field + '.')
  return path
}

function launch({ line, words }: Invocation, home?: string, local?: string) {
  if (!['ssh', '/usr/bin/ssh'].includes(words[0]))
    return {
      address: '',
      user: '',
      directory: absolute(local, 'local_workdir'),
      words,
    }
  const match =
    /^(?:([A-Za-z0-9_][A-Za-z0-9_.-]*)@)?([A-Za-z0-9][A-Za-z0-9_.-]*)$/.exec(
      words[1] ?? ''
    )
  if (words.length !== 3 || !match)
    fail(
      'unsupported_bash',
      `Line ${line}: use ssh [user@]host 'cd /work && /absolute/program args' without SSH options.`
    )
  const [, user = '', address] = match
  const [command] = parseBash(words[2], [], true)
  if (!command) fail('unsupported_bash', 'Expected a remote executable.')
  const cd = command.directory
  const directory = cd?.startsWith('/')
    ? cd
    : absolute(home, 'remote_home') + (cd ? '/' + cd : '')
  return {
    address,
    user,
    directory: absolute(directory, 'remote working directory'),
    words: command.words,
  }
}

function keyFor(name: string, used: Set<string>) {
  const clean = name.replace(/[^A-Za-z0-9_-]/g, '_')
  const base = (/^[A-Za-z]/.test(clean) ? clean : 'node_' + clean).slice(0, 60)
  let key = base
  for (let i = 2; used.has(key); i++) key = base + '_' + i
  used.add(key)
  return key
}

// Create a reviewable draft without resolving hosts, probing binaries or reading a profile.
export function proposeCommands(
  commands: Invocation[],
  home?: string,
  local?: string
) {
  const edits: ConfigurationEdit[] = []
  const hosts = new Map<string, string>()
  const hostNames = new Set<string>()
  const executableNames = new Set<string>()
  const signatures: JsonObject = {}
  const document: SavedWorkflow = {
    version: 1,
    registry: 'orchestrator',
    registries: { orchestrator: signatures },
    workflow: { nodes: {}, edges: {} },
  }
  const { nodes, edges } = document.workflow
  const dependency = 'orchestrator::dependency'
  for (const [index, command] of commands.entries()) {
    const { address, user, directory, words } = launch(command, home, local)
    const [executable, ...args] = words
    absolute(executable, 'executable')
    if (!basename(executable) || args.some((arg) => /[{}\0\r\n]/.test(arg)))
      fail(
        'unsupported_bash',
        'Expected a program path and plain arguments without backend placeholders.'
      )
    const identity = JSON.stringify([address, user, directory])
    let target = hosts.get(identity)
    if (!target) {
      target = keyFor(address || 'local', hostNames)
      hosts.set(identity, target)
      edits.push({
        action: 'add',
        path: ['Hosts', target],
        entry: {
          address: leaf(address),
          ...(user && { ssh: { user: leaf(user) } }),
          workdir: leaf(directory),
          rundir: leaf(directory.replace(/\/+$/, '') + '/.coral-runs'),
        },
      })
    }
    const name = keyFor(basename(executable), executableNames)
    const type = 'orchestrator::' + name
    const configuration: Record<string, string> = {}
    // A stage normally starts in its run directory. Keep cd separate from the
    // arguments, with no interpolation of user text into a shell command.
    const argv = [
      '-C',
      '{workdir}',
      executable,
      ...args.map((arg, i) => {
        if (arg.startsWith('-')) return arg
        const key = 'arg' + (i + 1)
        configuration[key] = arg
        return '{config.' + key + '}'
      }),
    ]
    edits.push({
      action: 'add',
      path: ['Executables', name],
      entry: {
        target: leaf(target),
        node_id: leaf(name),
        binary: leaf('/usr/bin/env'),
        dependency_ports: leaf('true'),
        argv: Object.fromEntries(argv.map((v, i) => [i, leaf(v)])),
        config: Object.fromEntries(
          Object.entries(configuration).map(([k, v]) => [k, leaf(v)])
        ),
      },
    })
    signatures[type] = {
      inputs: {
        After: { name: 'After', type: dependency, max_connections: null },
      },
      outputs: { Completed: { name: 'Completed', type: dependency } },
    }
    const id = String(index)
    nodes[id] = {
      id,
      kind: 'registered',
      type,
      configuration,
      position: { x: index * 360, y: 0 },
    }
    if (index)
      edges[id] = {
        source: { node: String(index - 1), port: 'Completed' },
        target: { node: id, port: 'After' },
      }
  }
  if (edits.length > 100)
    fail(
      'unsupported_bash',
      'Split this draft into batches of at most 100 host and executable additions.'
    )
  return {
    document: checkGraph(checkWorkflow(document), {}),
    edits,
    notes: [
      'Draft only. Review names and paths, then preview the additions against the Python orchestrator profile. No host or executable has been contacted.',
      'Each target needs /usr/bin/env with -C support and a writable .coral-runs directory. The programs run in the selected work directories.',
      'Commands run in sequence and stop on failure. Arguments are text. Files, transfers and output publication are not inferred.',
    ],
  }
}
