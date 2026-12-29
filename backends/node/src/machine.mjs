import { pipeline } from 'node:stream/promises'
import { spawn } from 'node:child_process'
import { accessSync, constants, readFileSync, statSync } from 'node:fs'
import { delimiter, isAbsolute, join } from 'node:path'
import { entries, fail } from './core.mjs'

export const quote = (value) =>
  /^[\w@%+=:,./-]+$/.test(value)
    ? String(value)
    : "'" + String(value).replaceAll("'", "'\"'\"'") + "'"
export const shell = (argv) => argv.map(quote).join(' ')
export function sshOptions(c) {
  const opts = [
    'ControlPath=none',
    'ClearAllForwardings=yes',
    'BatchMode=yes',
    'StrictHostKeyChecking=yes',
    'ConnectTimeout=10',
    'ServerAliveInterval=5',
    'ServerAliveCountMax=2',
  ]
  if (c.known_hosts_file)
    opts.push('UserKnownHostsFile=' + JSON.stringify(c.known_hosts_file))
  const args = opts.flatMap((v) => ['-o', v])
  if (c.identity_file)
    args.push('-o', 'IdentitiesOnly=yes', '-i', c.identity_file)
  return args
}

export function invocation(t, argv, cwd, checks) {
  argv = guarded(t, argv, checks)
  const c = t.ssh
  if (!c) return { argv, cwd }
  const prefix = ['ssh', '-T', ...sshOptions(c), '-p', c.port || '22']
  if (c.user) prefix.push('-l', c.user)
  return {
    argv: [
      ...prefix,
      '--',
      c.host,
      (cwd ? 'cd ' + quote(cwd) + ' && exec ' : '') + shell(argv),
    ],
  }
}

export function environment(t, argv, overrides) {
  const vars = entries({ ...t.environment, ...overrides }).sort(([a], [b]) =>
    a < b ? -1 : 1
  )
  return vars.length
    ? ['env', ...vars.map(([key, v]) => key + '=' + v), ...argv]
    : argv
}

export async function call(
  t,
  command,
  { cwd, input, checks, required = true, timeout = 45000 } = {}
) {
  const cmd = invocation(t, command, cwd, checks)
  const child = spawn(cmd.argv[0], cmd.argv.slice(1), {
    cwd: cmd.cwd,
    timeout: Math.max(1, timeout),
    killSignal: 'SIGKILL',
  })
  const out = [],
    err = []
  child.stdout.on('data', (v) => out.push(v))
  child.stderr.on('data', (v) => err.push(v))
  child.stdin.on('error', () => {})
  child.stdin.end(input)
  const code = await new Promise((resolve, reject) => {
    child.on('close', resolve)
    child.on('error', reject)
  })
  const stdout = Buffer.concat(out),
    stderr = Buffer.concat(err)
  if (required && code !== 0)
    fail(
      'target_error',
      t.name +
        ': ' +
        (stderr.toString().trim() || 'command failed: ' + command[0])
    )
  return { code, stdout, stderr }
}

export async function get(t, file) {
  if (!mediated(t)) return readFileSync(file)
  return (await call(t, ['cat', '--', file])).stdout
}

export async function accessible(t, file, flag = '-x') {
  if (mediated(t))
    return (await call(t, ['test', flag, file], { required: false })).code === 0
  try {
    accessSync(file, flag === '-x' ? constants.X_OK : constants.R_OK)
    return statSync(file).isFile()
  } catch {
    return false
  }
}

export async function lookup(t, name) {
  if (isAbsolute(name)) return (await accessible(t, name)) ? name : null
  if (mediated(t)) {
    const result = await call(
      t,
      environment(t, [
        '/bin/sh',
        '-c',
        'IFS=:; set -f; for d in $PATH; do case "$d" in /*) f="$d/$1"; if test -f "$f" && test -x "$f"; then printf "%s\\n" "$f"; exit 0; fi;; esac; done; exit 1',
        'sh',
        name,
      ]),
      { required: false }
    )
    const path = result.stdout.toString().trim()
    return path.startsWith('/') ? path : null
  }
  for (const dir of (t.environment?.PATH ?? process.env.PATH ?? '').split(
    delimiter
  )) {
    const path = join(dir, name)
    if (isAbsolute(path) && (await accessible(t, path))) return path
  }
  return null
}

// A managed local machine uses exactly the same host-side operations as SSH.
// Never fall back to an unrestricted filesystem call if the guard is unavailable.
export const helperDirectory = new URL(
  import.meta.coralHostHelpers ?? '../../python/src/',
  import.meta.url
)
export function hostScript(name) {
  return [
    'python3',
    '-I',
    '-c',
    readFileSync(new URL(name + '.py', helperDirectory), 'utf8'),
  ]
}

export const confined = () =>
  Object.hasOwn(process.env, 'CORAL_DIRECTORY_PERMISSIONS')
export const mediated = (t) => Boolean(t.ssh) || confined()
export function guarded(t, argv, checks = []) {
  if (!confined()) return argv
  const grants = JSON.parse(process.env.CORAL_DIRECTORY_PERMISSIONS)
  if (!Array.isArray(grants) || !grants.length)
    fail('invalid_configuration', 'A directory policy requires explicit grants')
  const guard = readFileSync(
    new URL('directory_guard.py', helperDirectory),
    'utf8'
  )
  return [
    t.ssh ? '/usr/bin/python3' : process.env.PYTHON || 'python3',
    '-I',
    '-S',
    '-c',
    guard,
    JSON.stringify([grants, checks]),
    ...argv,
  ]
}

/** Probe the effective directory permissions before accepting a target or replaying a recorded stage. */
export async function preflight(t) {
  if (!confined()) return
  if (t.endpoint || t.environment?.CORAL_PLUGINS)
    fail(
      'invalid_configuration',
      'Directory permissions require explicit plugin file paths'
    )
  const checks = [],
    root = t.run_directory || t.directory
  for (const file of [
    t.binary,
    t.environment?.CORAL_PLUGIN,
    t.script_directory,
    t.script_path,
  ])
    if (file) checks.push([file, 'read'], [file, 'execute'])
  for (const path of [t.parameter_template, t.parameter_schema])
    if (path) checks.push([path, 'read'])
  checks.push([root, 'read'], [root, 'write'])
  if (t.delegated) checks.push([t.directory, 'write'])
  try {
    await call(t, [], { checks })
  } catch (e) {
    fail('invalid_configuration', e.message)
  }
}

// Pipe remote-to-remote transfers with backpressure. A successful upload is
// insufficient if the reader failed after writing a partial stream.
export async function streamCopy(commands, signal) {
  const children = commands.map(([program, ...args], index) =>
    spawn(program, args, {
      signal,
      stdio: [index ? 'pipe' : 'ignore', index ? 'ignore' : 'pipe', 'pipe'],
    })
  )
  const [reader, writer] = children
  const completion = children.map(
    (child) =>
      new Promise((resolve, reject) => {
        let reason = ''
        child.stderr.setEncoding('utf8').on('data', (data) => {
          reason = (reason + data).slice(-4096)
        })
        child.once('error', reject)
        child.once('close', (code) =>
          code === 0
            ? resolve()
            : reject(new Error(reason || 'Transfer failed with status ' + code))
        )
      })
  )
  try {
    await Promise.all([
      ...completion,
      pipeline(reader.stdout, writer.stdin, { signal }),
    ])
  } finally {
    for (const child of children) if (child.exitCode === null) child.kill()
  }
}
