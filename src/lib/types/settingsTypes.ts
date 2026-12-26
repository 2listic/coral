export const appSettingKeys = ['urlVisualizer', 'urlRemoteServer'] as const

export type AppSettings = Record<(typeof appSettingKeys)[number], string>

// Installation-specific URLs come from a file in docker/presets/.
export const createDefaultSettings = (): AppSettings => ({
  urlVisualizer: '',
  urlRemoteServer: '',
})

/** Accept incomplete older stores without requiring retired execution settings. */
export const isValidAppSettings = (
  value: unknown
): value is Partial<AppSettings> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const settings = value as Record<string, unknown>
  return appSettingKeys.every(
    (key) => !Object.hasOwn(settings, key) || typeof settings[key] === 'string'
  )
}
