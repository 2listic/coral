import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { constants, tmpdir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const script = fileURLToPath(import.meta.url)
const root = dirname(dirname(script))
const require = createRequire(import.meta.url)
const usage = `Usage: npm start -- [--backend mock|node|python|none] [options]

The desktop uses saved preferences or the bundled Node backend on first launch.

Options:
  --python <path>          Interpreter for --backend python (default: python3;
                           python on Windows)
  --configuration <file>   Backend settings file; relative to the caller
  --debug                  Enable the main-process inspector on localhost:9229
  --no-sandbox             Explicit opt-in for trusted development environments
  --help                   Show this help
`

function interpreter(command, cwd) {
  const executable = /[/\\]/.test(command) ? resolve(cwd, command) : command
  const result = spawnSync(
    executable,
    ['-c', 'import sys; print(sys.executable)'],
    { cwd, encoding: 'utf8', windowsHide: true }
  )
  const path = result.stdout?.trim()
  if (result.error || result.status !== 0 || !path || !isAbsolute(path))
    throw new Error(
      `Could not find a Python interpreter for "${command}". Use --python <path>.`
    )
  return path
}

function checkFile(path, message) {
  const file = statSync(path, { throwIfNoEntry: false })
  if (!file?.isFile()) throw new Error(message)
  return file
}

export function prepareLaunch(
  args,
  {
    env = process.env,
    cwd = process.cwd(),
    application = root,
    temp = tmpdir(),
    node = process.execPath,
    python = interpreter,
  } = {}
) {
  const { values } = parseArgs({
    args,
    options: {
      backend: { type: 'string' },
      python: { type: 'string' },
      configuration: { type: 'string' },
      debug: { type: 'boolean' },
      'no-sandbox': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help) return { help: usage }

  const backend = values.backend
  if (
    backend !== undefined &&
    !['mock', 'node', 'python', 'none'].includes(backend)
  )
    throw new Error('Choose --backend mock, node, python or none.')
  if (values.python !== undefined && (backend !== 'python' || !values.python))
    throw new Error('--python <path> requires --backend python.')
  if (
    values.configuration !== undefined &&
    (!values.configuration || backend === 'none')
  )
    throw new Error('--configuration <file> needs a backend.')

  const next = {
    ...env,
    CORAL_DEFAULT_SETTINGS_PRESET:
      env.CORAL_DEFAULT_SETTINGS_PRESET ??
      join(application, 'docker', 'presets', 'dev-stack.json'),
  }
  // A named backend must not inherit another backend's settings file.
  // Empty strings also mask the legacy DEALIIX_* fallbacks in launchSetting.
  if (backend !== undefined) next.CORAL_CONFIGURATION = ''
  if (backend === 'mock') {
    next.CORAL_BACKEND_COMMAND = JSON.stringify([
      node,
      join(application, 'backends', 'mock', 'src', 'backend.cjs'),
    ])
  } else if (backend === 'node') {
    next.CORAL_BACKEND_COMMAND = JSON.stringify([
      node,
      join(application, 'backends', 'node', 'src', 'main.mjs'),
    ])
  } else if (backend === 'python') {
    next.CORAL_BACKEND_COMMAND = JSON.stringify([
      python(
        values.python ?? (process.platform === 'win32' ? 'python' : 'python3'),
        cwd
      ),
      join(application, 'backends', 'python', 'src', 'orchestrator'),
    ])
  } else if (backend === 'none') {
    next.CORAL_BACKEND_COMMAND = ''
  }
  if (values.configuration !== undefined) {
    if ((next.CORAL_BACKEND_COMMAND ?? next.DEALIIX_BACKEND_COMMAND) === '')
      throw new Error(
        'Use --configuration with --backend mock, node or python, or set CORAL_BACKEND_COMMAND.'
      )
    const path = resolve(cwd, values.configuration)
    checkFile(path, `Backend settings file not found: ${path}`)
    next.CORAL_CONFIGURATION = path
  }
  const main = join(application, 'dist-electron', 'electron', 'main.js')
  const renderer = join(application, 'dist', 'index.html')
  const missing =
    'No complete desktop build found. Run npm run build or npm run dev.'
  const builds = [
    `Electron build: ${checkFile(main, missing).mtime.toISOString()}`,
  ]
  // Match createWindow in electron/main.ts, which falls back to dist otherwise.
  const developmentUrl =
    next.CORAL_DEV_SERVER_URL ?? next.DEALIIX_DEV_SERVER_URL
  if (
    !developmentUrl ||
    !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(developmentUrl)
  )
    builds.push(
      `Renderer build: ${checkFile(renderer, missing).mtime.toISOString()}`
    )

  const profile =
    backend !== undefined || values.configuration !== undefined
      ? mkdtempSync(join(temp, 'coral-desktop-'))
      : undefined
  if (profile) next.ELECTRON_USERDATA = profile
  return {
    args: [
      ...(values.debug ? ['--inspect=127.0.0.1:9229'] : []),
      ...(values['no-sandbox'] ? ['--no-sandbox'] : []),
      application,
    ],
    env: next,
    builds,
    profile,
  }
}

async function start(args) {
  const plan = prepareLaunch(args, {
    cwd: process.env.INIT_CWD || process.cwd(),
  })
  if (plan.help) return console.log(plan.help)
  const cleanup = () => {
    if (plan.profile)
      rmSync(plan.profile, { recursive: true, force: true, maxRetries: 3 })
  }
  try {
    plan.builds.forEach((build) => console.log(build))
    const child = spawn(require('electron'), plan.args, {
      cwd: root,
      env: plan.env,
      stdio: 'inherit',
    })
    const signals = ['SIGINT', 'SIGTERM']
    const forward = Object.fromEntries(
      signals.map((signal) => [signal, () => child.kill(signal)])
    )
    signals.forEach((signal) => process.on(signal, forward[signal]))
    try {
      process.exitCode = await new Promise((done, reject) => {
        child.once('error', reject)
        child.once('close', (code, signal) =>
          done(code ?? 128 + (constants.signals[signal] ?? 0))
        )
      })
    } finally {
      signals.forEach((signal) => process.off(signal, forward[signal]))
    }
  } finally {
    cleanup()
  }
}

if (process.argv[1] && resolve(process.argv[1]) === script)
  start(process.argv.slice(2)).catch((error) => {
    console.error(`Coral: ${error.message}`)
    process.exitCode = 1
  })
