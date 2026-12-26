import { describe, it, expect } from 'vitest'
import {
  applySuppliedSettings,
  buildSuppliedSettings,
  parseSettingsPreset,
} from './settingsPreset'
import {
  createDefaultSettings,
  isValidAppSettings,
} from '../types/settingsTypes'

const release = buildSuppliedSettings({
  urlVisualizer: 'http://coral-visualizer:8080',
  urlRemoteServer: 'http://coral-remote-server:8080',
})
const debug = buildSuppliedSettings({
  urlVisualizer: 'http://localhost:8008',
  urlRemoteServer: 'http://localhost:8080',
})
const legacyExecution = {
  remote: { host: 'older-worker', port: 2222 },
}

describe('parseSettingsPreset', () => {
  it('keeps the active URL fields and ignores the retired execution subtree', () => {
    const { preset, ignored } = parseSettingsPreset({
      settings: { ...release, execution: legacyExecution },
    })
    expect(preset).toEqual({ settings: release })
    expect(ignored).toEqual(['settings.execution'])
  })

  it('reports misspellings, wrong types and unknown top-level fields', () => {
    const { preset, ignored } = parseSettingsPreset({
      settings: { urlVisualizer: 8008, urlRemotServer: 'typo' },
      extra: true,
    })
    expect(preset).toEqual({ settings: {} })
    expect(ignored).toEqual([
      'settings.urlVisualizer',
      'settings.urlRemotServer',
      'extra',
    ])
  })

  it('reports a malformed settings block and rejects a non-object preset', () => {
    expect(parseSettingsPreset({ settings: [] })).toEqual({
      preset: { settings: {} },
      ignored: ['settings'],
    })
    expect(() => parseSettingsPreset([])).toThrow()
    expect(() => parseSettingsPreset(null)).toThrow()
  })
})

describe('desktop settings migration', () => {
  it('accepts both URL-only stores and older stores without requiring execution keys', () => {
    expect(isValidAppSettings(release)).toBe(true)
    expect(isValidAppSettings({ urlVisualizer: release.urlVisualizer })).toBe(
      true
    )
    expect(isValidAppSettings({ ...release, execution: legacyExecution })).toBe(
      true
    )
    expect(isValidAppSettings({ urlVisualizer: 8008 })).toBe(false)
    expect(isValidAppSettings([])).toBe(false)
  })

  it('supplies only desktop URLs on first launch', () => {
    expect(buildSuppliedSettings({})).toEqual(createDefaultSettings())
    expect(applySuppliedSettings(undefined, release, undefined)).toEqual(
      release
    )
  })

  it('updates unchanged defaults and keeps customer overrides', () => {
    const stored = { ...release, urlRemoteServer: 'http://my-server:8081' }
    expect(applySuppliedSettings(stored, debug, release)).toEqual({
      urlVisualizer: debug.urlVisualizer,
      urlRemoteServer: stored.urlRemoteServer,
    })
  })

  it('fills missing values and compares absent prior values with defaults', () => {
    const stored = { urlRemoteServer: '' }
    expect(applySuppliedSettings(stored, release, {})).toEqual(release)
  })

  it('does not rewrite dormant settings or mutate inputs when applying a new preset', () => {
    const stored = { ...release, execution: legacyExecution, oldField: 17 }
    const before = structuredClone(stored)
    const result = applySuppliedSettings(stored, debug, stored)
    expect(result).toEqual({
      ...debug,
      execution: legacyExecution,
      oldField: 17,
    })
    expect(stored).toEqual(before)
  })
})
