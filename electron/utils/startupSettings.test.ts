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

it('preserves active preferences while retiring execution from supplied settings', () => {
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
    const execution = { remote: { host: 'older-worker' } }
    storage.set('settings', {
      urlVisualizer: 'http://previous-viewer:8080',
      urlRemoteServer: 'http://my-server:8080',
      execution,
    })
    storage.set('settings_supplied', {
      urlVisualizer: 'http://previous-viewer:8080',
      urlRemoteServer: '',
      execution,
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
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
