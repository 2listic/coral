import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { buildSuppliedSettings, parseSettingsPreset } from './settingsPreset'

// A settings field renamed or retyped in the app fails here, before a
// deployment loads a preset that silently no longer applies.
const PRESETS_DIR = join(process.cwd(), 'docker', 'presets')
const presetFiles = readdirSync(PRESETS_DIR).filter((f) => f.endsWith('.json'))

describe('docker/presets', () => {
  it('has preset files', () => {
    expect(presetFiles.length).toBeGreaterThan(0)
  })

  it('keeps the visualizer and project server defaults used by Electron E2E fixtures', () => {
    const raw = JSON.parse(
      readFileSync(join(PRESETS_DIR, 'dev-stack.json'), 'utf8')
    )
    expect(
      buildSuppliedSettings(parseSettingsPreset(raw).preset.settings)
    ).toEqual({
      urlVisualizer: 'http://localhost:8008',
      urlRemoteServer: 'http://localhost:8080',
    })
  })

  it.each(presetFiles)('%s applies every field it sets', (file) => {
    const raw = JSON.parse(readFileSync(join(PRESETS_DIR, file), 'utf8'))

    expect(parseSettingsPreset(raw).ignored).toEqual([])
  })
})
