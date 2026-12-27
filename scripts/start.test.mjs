import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { prepareLaunch } from './start.mjs'

let root
let app
let cwd
let electron
let renderer
let config

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'coral-launch-test-'))
  app = join(root, 'Coral checkout')
  cwd = join(root, 'Caller directory')
  electron = join(app, 'dist-electron', 'electron', 'main.js')
  renderer = join(app, 'dist', 'index.html')
  config = join(cwd, 'settings file.json')
  for (const file of [electron, renderer, config]) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, '')
  }
})

afterEach(() => rmSync(root, { force: true, recursive: true }))

function launch(args, options = {}) {
  return prepareLaunch(args, {
    env: {},
    cwd,
    application: app,
    temp: root,
    ...options,
  })
}

it('keeps saved preferences, inherited variables and sandboxing by default', () => {
  const env = {
    ELECTRON_USERDATA: join(root, 'real profile'),
    CORAL_SETTINGS_PRESET: 'custom.json',
    CORAL_BACKEND_COMMAND: '["/example"]',
    DEALIIX_CONFIGURATION: '/legacy.json',
  }
  const plan = launch([], { env })
  expect(plan.env).toEqual({
    ...env,
    CORAL_DEFAULT_SETTINGS_PRESET: join(
      app,
      'docker',
      'presets',
      'dev-stack.json'
    ),
  })
  expect(plan.profile).toBeUndefined()
  expect(plan.args).toEqual([app])
  expect(plan.builds).toEqual([
    expect.stringMatching(/^Electron build: \d/),
    expect.stringMatching(/^Renderer build: \d/),
  ])
})

it('isolates the selected mock and resolves config paths from the caller', () => {
  const original = join(root, 'real profile')
  const env = { CORAL_BACKEND_COMMAND: '["/old"]', ELECTRON_USERDATA: original }
  const plan = launch(
    ['--backend', 'mock', '--configuration', 'settings file.json'],
    { env }
  )
  expect(JSON.parse(plan.env.CORAL_BACKEND_COMMAND)).toEqual([
    process.execPath,
    join(app, 'backends', 'mock', 'src', 'backend.cjs'),
  ])
  expect(plan.env.CORAL_CONFIGURATION).toBe(config)
  expect(plan.env.ELECTRON_USERDATA).toBe(plan.profile)
  expect(plan.profile).not.toBe(original)
  expect(launch(['--backend', 'mock'], { env }).profile).not.toBe(plan.profile)
  expect(env.ELECTRON_USERDATA).toBe(original)
})

it('accepts a configuration file with the built-in backend', () => {
  const plan = launch(['--configuration', 'settings file.json'])
  expect(plan.env.CORAL_BACKEND_COMMAND).toBeUndefined()
  expect(plan.env.CORAL_CONFIGURATION).toBe(config)
  expect(plan.env.ELECTRON_USERDATA).toBeTruthy()
})

it('launches the Node orchestrator with the current runtime', () => {
  const plan = launch(['--backend', 'node'])
  expect(JSON.parse(plan.env.CORAL_BACKEND_COMMAND)).toEqual([
    process.execPath,
    join(app, 'backends', 'node', 'src', 'main.mjs'),
  ])
})

it('uses the selected Python interpreter without shell quoting', () => {
  const binary = join(root, 'python env', 'python')
  const python = vi.fn(() => binary)
  const plan = launch(
    ['--backend', 'python', '--python', './python env/python'],
    { python }
  )
  expect(python).toHaveBeenCalledWith('./python env/python', cwd)
  expect(JSON.parse(plan.env.CORAL_BACKEND_COMMAND)).toEqual([
    binary,
    join(app, 'backends', 'python', 'src', 'orchestrator'),
  ])
})

it.each(['mock', 'node', 'python'])(
  'isolates the %s configuration unless supplied explicitly',
  (backend) => {
    const env = {
      CORAL_CONFIGURATION: '/other-backend.json',
      DEALIIX_CONFIGURATION: '/legacy.json',
    }
    const options = { env, python: () => join(app, 'python') }
    const args = ['--backend', backend]
    expect(launch(args, options).env.CORAL_CONFIGURATION).toBe('')
    expect(
      launch([...args, '--configuration', config], options).env
        .CORAL_CONFIGURATION
    ).toBe(config)
    expect(launch([], options).env.CORAL_CONFIGURATION).toBe(
      env.CORAL_CONFIGURATION
    )
  }
)

it('disables the inherited backend and config for offline launches', () => {
  const plan = launch(['--backend', 'none', '--debug'], {
    env: {
      DEALIIX_BACKEND_COMMAND: '["/old"]',
      CORAL_CONFIGURATION: '/previous.json',
    },
  })
  expect(plan.env.CORAL_BACKEND_COMMAND).toBe('')
  expect(plan.env.CORAL_CONFIGURATION).toBe('')
  expect(plan.args).toEqual(['--inspect=127.0.0.1:9229', app])
  expect(launch(['--no-sandbox']).args).toEqual(['--no-sandbox', app])
})

it('reports missing artifacts and invalid options without launching Electron', () => {
  expect(() => launch(['--backend', 'unknown'])).toThrow('--backend')
  expect(() => launch(['--python', 'python'])).toThrow('--backend python')
  expect(() =>
    launch(['--backend', 'none', '--configuration', 'settings file.json'])
  ).toThrow('needs a backend')
  expect(() =>
    launch(['--configuration', 'settings file.json'], {
      env: { CORAL_BACKEND_COMMAND: '' },
    })
  ).toThrow('CORAL_BACKEND_COMMAND')
  expect(() =>
    launch(['--backend', 'mock', '--configuration', 'missing.json'])
  ).toThrow('settings file not found')
  rmSync(renderer)
  expect(() => launch([])).toThrow('npm run build')
  expect(launch(['--help']).help).toContain('--backend mock|node|python|none')
})

it('only skips the renderer for a development URL accepted by Electron', () => {
  rmSync(renderer)
  for (const key of ['CORAL_DEV_SERVER_URL', 'DEALIIX_DEV_SERVER_URL']) {
    const builds = (url) => launch([], { env: { [key]: url } }).builds
    expect(builds('http://127.0.0.1:5173')).toHaveLength(1)
    for (const url of [
      'http://localhost:5173',
      'http://127.0.0.1:5173/',
      'https://example.org',
    ])
      expect(() => builds(url)).toThrow('npm run build')
  }
})
