import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'

const storage = vi.hoisted(() => new Map<string, unknown>())

vi.mock('./storage.js', () => ({ default: storage }))

import { applyStartupSettings } from './startupSettings'

afterEach(() => {
  storage.clear()
  vi.unstubAllEnvs()
})

it('keeps the previous preset baseline usable by older desktops after a downgrade', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coral-preset-'))
  const file = join(dir, 'settings.json')
  try {
    writeFileSync(
      file,
      JSON.stringify({
        settings: {
          urlVisualizer: 'http://localhost:8008',
          urlRemoteServer: 'http://localhost:8080',
        },
      })
    )
    vi.stubEnv('CORAL_SETTINGS_PRESET', file)
    // Older versions only compare URLs if both execution targets are present.
    const execution = { local: {}, remote: { host: 'my-worker' } }
    const suppliedExecution = { local: {}, remote: { host: 'preset-worker' } }
    storage.set('settings', {
      urlVisualizer: 'http://previous-viewer:8080',
      urlRemoteServer: 'http://my-server:8080',
      execution,
    })
    storage.set('settings_supplied', {
      urlVisualizer: 'http://previous-viewer:8080',
      urlRemoteServer: '',
      execution: suppliedExecution,
    })

    applyStartupSettings()

    expect(storage.get('settings')).toEqual({
      urlVisualizer: 'http://localhost:8008',
      urlRemoteServer: 'http://my-server:8080',
      execution,
    })
    expect(storage.get('settings_supplied')).toEqual({
      urlVisualizer: 'http://localhost:8008',
      urlRemoteServer: 'http://localhost:8080',
      execution: suppliedExecution,
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

it('stores only the two supplied URLs on a fresh install', () => {
  vi.stubEnv('CORAL_SETTINGS_PRESET', '')
  vi.stubEnv('CORAL_DEFAULT_SETTINGS_PRESET', '')
  vi.stubEnv('DEALIIX_SETTINGS_PRESET', '')
  applyStartupSettings()
  const urls = { urlVisualizer: '', urlRemoteServer: '' }
  expect(storage.get('settings')).toEqual(urls)
  expect(storage.get('settings_supplied')).toEqual(urls)
})
