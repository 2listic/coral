// Shared with the Electron main process, whose compiled ESM needs the .js suffix.
import {
  appSettingKeys,
  createDefaultSettings,
  type AppSettings,
} from '../types/settingsTypes.js'

type SettingsPresetValues = Partial<AppSettings>

export type SettingsPreset = { settings: SettingsPresetValues }

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isSettingKey = (key: string): key is keyof AppSettings =>
  appSettingKeys.some((name) => name === key)

/** Pick the two desktop URLs and report obsolete or malformed fields. */
export const parseSettingsPreset = (
  raw: unknown
): { preset: SettingsPreset; ignored: string[] } => {
  if (!isObject(raw)) throw new Error('A settings preset must be a JSON object')
  const ignored: string[] = []
  const settings: SettingsPresetValues = {}
  if (isObject(raw.settings)) {
    for (const [key, value] of Object.entries(raw.settings)) {
      if (isSettingKey(key) && typeof value === 'string') settings[key] = value
      else ignored.push(`settings.${key}`)
    }
  } else if (raw.settings !== undefined) {
    ignored.push('settings')
  }

  for (const key of Object.keys(raw)) {
    if (key !== 'settings') ignored.push(key)
  }
  return { preset: { settings }, ignored }
}

/** Installation defaults never supply execution targets or SSH settings. */
export const buildSuppliedSettings = (
  preset: SettingsPresetValues
): AppSettings => {
  const settings = createDefaultSettings()
  for (const key of appSettingKeys) settings[key] = preset[key] ?? settings[key]
  return settings
}

/**
 * Follow the new preset only for missing values or unchanged supplied values.
 * Leave dormant fields from old stores intact for rollback; do not read them.
 */
export const applySuppliedSettings = (
  stored: Partial<AppSettings> | undefined,
  supplied: AppSettings,
  lastSupplied: Partial<AppSettings> | undefined
): AppSettings => {
  const defaults = createDefaultSettings()
  const result = { ...structuredClone(stored), ...supplied }
  for (const key of appSettingKeys) {
    const current = stored?.[key]
    const previous = lastSupplied?.[key] ?? defaults[key]
    if (current !== undefined && current !== previous) result[key] = current
  }
  return result
}
