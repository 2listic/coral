import fs from 'fs'
import store from './storage.js'
import { launchSetting } from './launchEnv.js'
import {
  applySuppliedSettings,
  buildSuppliedSettings,
  parseSettingsPreset,
  type SettingsPreset,
} from '../../src/lib/execution/settingsPreset.js'
import { isValidAppSettings } from '../../src/lib/types/settingsTypes.js'

/**
 * Brings the stored settings up to date with the ones the app supplies (the
 * defaults, overlaid with the preset file named by `CORAL_SETTINGS_PRESET`, or the earlier
 * `DEALIIX_SETTINGS_PRESET`),
 * keeping what the user changed, and records the supplied settings for the
 * next launch.
 * The frontend preference loader uses the stored server and visualizer URLs.
 * Leave stored settings of an unknown shape unchanged.
 *
 * @returns Nothing; the result is written to the electron store.
 */
export function applyStartupSettings(): void {
  const preset = readPreset(
    launchSetting('SETTINGS_PRESET') ??
      process.env.CORAL_DEFAULT_SETTINGS_PRESET
  )
  const stored = store.get('settings')
  if (stored !== undefined && !isValidAppSettings(stored)) {
    console.warn('Stored settings have an unknown shape; preset not applied')
    return
  }

  const lastSupplied = store.get('settings_supplied')
  const previous = isValidAppSettings(lastSupplied) ? lastSupplied : undefined
  const supplied = buildSuppliedSettings(preset.settings)
  store.set('settings', applySuppliedSettings(stored, supplied, previous))
  // Older desktops reject the entire baseline without its execution fields.
  // Preserve those previous defaults separately from the user's overrides.
  store.set('settings_supplied', { ...previous, ...supplied })
}

// ── Private helpers ──

// A missing or broken preset file is logged and skipped, so the app still starts.
const readPreset = (file: string | undefined): SettingsPreset => {
  const none: SettingsPreset = { settings: {} }
  if (!file) return none
  try {
    const { preset, ignored } = parseSettingsPreset(
      JSON.parse(fs.readFileSync(file, 'utf8'))
    )
    if (ignored.length > 0) {
      console.warn(`Settings preset ${file}: ignored ${ignored.join(', ')}`)
    }
    return preset
  } catch (error) {
    console.error(`Settings preset ${file} not applied:`, error)
    return none
  }
}
