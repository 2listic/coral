import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { createConnection } from 'node:net'
import { dirname, join, relative, sep } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const [desktopArgument, backendArgument] = process.argv.slice(2)
if (!desktopArgument || process.argv.length > 4)
  throw new Error(
    'Usage: node scripts/check-packaged-local.mjs /path/to/Coral [/path/to/coral-backend]'
  )

const repo = fileURLToPath(new URL('../', import.meta.url))
const desktop = await realpath(desktopArgument)
const resources = join(
  dirname(desktop),
  process.platform === 'darwin' ? '../Resources' : 'resources'
)
const backend = backendArgument
  ? await realpath(backendArgument)
  : join(resources, 'node-backend')
const launcher = join(backend, 'bin', 'coral-backend')
const inTree = (root, path) => {
  const part = relative(root, path)
  return part === '' || (part !== '..' && !part.startsWith('..' + sep))
}
for (const path of [desktop, backend])
  assert.ok(
    !inTree(repo, path),
    'Unpack the installers outside the source checkout'
  )
if (backendArgument)
  assert.ok(
    !inTree(dirname(desktop), backend),
    'Install the backend separately'
  )
assert.ok((await stat(join(resources, 'app.asar'))).isFile())
assert.ok(
  (
    await stat(join(backend, 'schemas', 'execution-service.schema.json'))
  ).isFile()
)

// A Unix socket must fit sockaddr_un and live in a private directory.
const workspace = await mkdtemp('/tmp/coral-pkg-')
const profile = join(workspace, 'backend settings.json')
const gate = join(workspace, 'release probe')
const workdir = join(workspace, 'work')
const env = {
  ...process.env,
  XDG_CACHE_HOME: join(workspace, 'cache'),
  XDG_CONFIG_HOME: join(workspace, 'config'),
  XDG_STATE_HOME: join(workspace, 'state'),
  ELECTRON_USERDATA: join(workspace, 'desktop user'),
  CORAL_CONFIGURATION: profile,
  CORAL_SETTINGS_PRESET: '',
  CORAL_DEV_SERVER_URL: '',
}
delete env.ELECTRON_RUN_AS_NODE
delete env.DEALIIX_BACKEND_COMMAND
if (backendArgument) env.CORAL_BACKEND_COMMAND = JSON.stringify([launcher])
else {
  delete env.CORAL_BACKEND_COMMAND
  env.PATH = '/usr/bin:/bin'
}
let app
let desktopLog = ''

function exchangeAt(path, command) {
  return new Promise((resolve, reject) => {
    const client = createConnection(path)
    client.setTimeout(8000, () =>
      client.destroy(new Error('Desktop socket timed out'))
    )
    client.once('connect', () => client.write(JSON.stringify(command) + '\n'))
    client.once('error', reject)
    client.once('end', () =>
      reject(new Error('Desktop socket closed without a reply'))
    )
    client.setEncoding('utf8')
    let body = ''
    client.on('data', (chunk) => {
      body += chunk
      if (!body.includes('\n')) return
      client.destroy()
      try {
        const { result, error } = JSON.parse(body)
        if (error) reject(new Error(error.message))
        else resolve(result)
      } catch (error) {
        reject(error)
      }
    })
  })
}

async function until(task, description, { retryErrors = false } = {}) {
  const end = Date.now() + 30_000
  let lastError
  do {
    if (app && (app.exitCode !== null || app.signalCode !== null))
      throw new Error(
        `Packaged desktop exited: ${app.exitCode ?? app.signalCode}`
      )
    try {
      const result = await task()
      if (result !== undefined) return result
    } catch (error) {
      if (!retryErrors) throw error
      lastError = error
    }
    await sleep(200)
  } while (Date.now() < end)
  throw new Error(`Timed out: ${description}`, { cause: lastError })
}

function launch(index) {
  const socket = join(workspace, `desktop-${index}.sock`)
  const args =
    process.env.ELECTRON_DISABLE_SANDBOX === '1' ? ['--no-sandbox'] : []
  const child = spawn(desktop, args, {
    cwd: workspace,
    env: { ...env, CORAL_MCP_SOCKET: socket },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.once('error', (error) => {
    desktopLog += `${error.message}\n`
  })
  for (const stream of [child.stdout, child.stderr])
    stream.on('data', (data) => {
      desktopLog = (desktopLog + data.toString()).slice(-40_000)
    })
  app = child
  return (command) => exchangeAt(socket, command)
}

async function closeDesktop() {
  const child = app
  app = undefined
  if (
    !child ||
    !child.pid ||
    child.exitCode !== null ||
    child.signalCode !== null
  )
    return
  await new Promise((resolve) => {
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000)
    child.once('close', () => {
      clearTimeout(timer)
      resolve()
    })
    child.kill('SIGTERM')
  })
}

const exchange = async (send, operation, fields = {}) => {
  const reply = await send({
    action: 'exchange',
    request: { version: 1, operation, ...fields },
  })
  assert.ok(!reply.error, JSON.stringify(reply.error))
  assert.equal(reply.operation, operation)
  return reply.result
}
const discover = (send) =>
  until(
    async () => {
      const registry = await exchange(send, 'describe')
      return registry.__backend.id === 'orchestrator' ? registry : undefined
    },
    'packaged desktop discovers the orchestrator',
    { retryErrors: true }
  )
const knownRun = async (send, runId) =>
  (await send({ action: 'known_runs', limit: 10 })).runs.find(
    (run) => run.run_id === runId
  )

const line = 'packaged-backend-log-record'
const expectedLog = 'probe-start\n' + `${line}\n`.repeat(800) + 'probe-end\n'
const probe = [
  'set -eu',
  'printf "probe-start\\n"',
  'attempt=0',
  'until [ -e "$1" ]; do',
  '  attempt=$((attempt + 1))',
  '  if [ "$attempt" -ge 1200 ]; then exit 71; fi',
  '  sleep 0.1',
  'done',
  'i=0',
  'while [ "$i" -lt 800 ]; do',
  `  printf '%s\\n' '${line}'`,
  '  i=$((i + 1))',
  'done',
  'printf "probe-end\\n"',
].join('\n')

try {
  await mkdir(workdir)
  const concise = join(workspace, 'concise.json')
  await writeFile(
    concise,
    JSON.stringify({
      General: { runs_directory: join(workspace, 'records') },
      Hosts: {
        local: {
          connection: 'Local',
          root: workspace,
          directories: { workdir, rundir: join(workspace, 'stage runs') },
        },
      },
      Executables: {
        PackageProbe: {
          kind: 'General executable',
          node_id: 'PackageProbe',
          target: 'local',
          binary: '/bin/sh',
          argv: ['-c', probe, 'package-probe', gate],
        },
      },
    })
  )
  // Warm the distributed launcher's own dependency cache and compile a profile.
  await writeFile(
    profile,
    execFileSync(launcher, ['compile-profile', concise], {
      cwd: workspace,
      env,
      encoding: 'utf8',
      timeout: 180_000,
      stdio: ['ignore', 'pipe', 'inherit'],
    })
  )
  let send = launch(1)
  const registry = await discover(send)
  const { configuration_digest, registry_digest } = registry.__backend
  const type = 'orchestrator::PackageProbe'
  const { inputs, outputs } = registry[type]
  const network = {
    version: 1,
    registry: 'root',
    registries: { root: { [type]: { inputs, outputs } } },
    workflow: {
      nodes: { 0: { kind: 'registered', id: 'package-probe', type } },
      edges: {},
    },
  }
  const fields = { network, configuration_digest, registry_digest }
  assert.equal((await exchange(send, 'validate', fields)).valid, true)
  const { run_id } = await exchange(send, 'submit', {
    ...fields,
    request_key: randomUUID(),
  })
  const before = await until(async () => {
    const run = await knownRun(send, run_id)
    return run?.state === 'running' ? run : undefined
  }, 'renderer observes a running job without explicit status polling')
  await until(async () => {
    const { logs } = await exchange(send, 'logs', { run_id, limit: 1024 })
    return Object.values(logs).some((text) => text.includes('probe-start'))
      ? true
      : undefined
  }, 'local stage has actually started')

  await closeDesktop()
  send = launch(2)
  await discover(send)
  assert.equal(await knownRun(send, run_id), undefined)
  const { run } = await send({
    action: 'follow_run',
    run_id,
    document: network,
  })
  assert.equal(run.run_id, run_id)
  assert.equal(run.state, 'running')
  assert.ok(run.revision >= before.revision)
  let revision = run.revision

  await writeFile(gate, '')
  const completed = await until(async () => {
    const current = await knownRun(send, run_id)
    assert.ok(current && current.revision >= revision)
    revision = current.revision
    assert.ok(['running', 'succeeded'].includes(current.state))
    return current.state === 'succeeded' ? current : undefined
  }, 'reattached renderer receives the successful run status')
  assert.ok(completed.revision > run.revision)

  const limit = 1024
  let cursor
  let receivedLog = ''
  let pages = 0
  do {
    const page = await exchange(send, 'logs', {
      run_id,
      limit,
      ...(cursor === undefined ? {} : { cursor }),
    })
    const chunk = Object.values(page.logs).join('')
    assert.ok(Buffer.byteLength(chunk) <= limit)
    assert.notEqual(page.next_cursor, cursor)
    receivedLog += chunk
    cursor = page.next_cursor
    assert.ok(++pages <= 40, 'Log cursor must terminate')
  } while (cursor !== null)
  assert.ok(pages > 1)
  assert.equal(receivedLog, expectedLog)
  console.log(
    JSON.stringify({
      run_id,
      before: before.revision,
      completed: completed.revision,
      pages,
    })
  )
} catch (error) {
  if (desktopLog) console.error(desktopLog)
  throw error
} finally {
  // Let the private local probe exit even after an assertion failure.
  await writeFile(gate, '').catch(() => {})
  await closeDesktop()
  await rm(workspace, { recursive: true, force: true, maxRetries: 3 })
}
