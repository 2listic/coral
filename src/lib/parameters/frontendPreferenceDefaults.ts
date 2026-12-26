import type { FrontendTheme } from '../types/frontendSettings.js'
import type { ParameterLeaf } from '../types/parameterTypes.js'

export function frontendPreference(
  value: string,
  documentation: string,
  pattern = '[Anything]'
): ParameterLeaf {
  return {
    value,
    default_value: value,
    documentation,
    pattern,
    pattern_description: pattern,
  }
}

const notificationDurationDefaults = {
  'Success notification duration (ms)': frontendPreference(
    '',
    'Milliseconds to display green notifications, including MCP confirmations. Enter a whole number from 1 to 300000, or leave blank for the original durations.'
  ),
  'Error notification duration (ms)': frontendPreference(
    '',
    'Milliseconds to display red notifications. Enter a whole number from 1 to 300000, or leave blank for the original durations.'
  ),
}

export function dashboardDefaults() {
  return {
    'Dashboard style': frontendPreference(
      'Scientific',
      'Choose typography and spacing in the dashboard player.',
      '[Selection Scientific|Presentation|Compact ]'
    ),
    'Font scale': frontendPreference(
      '100',
      'Scale dashboard text from 80 to 150 percent.',
      '[Integer range 80...150 (inclusive)]'
    ),
    'Layout adaptation': frontendPreference(
      'Automatic',
      'Switch to reading order when panels get narrow, keep the grid with scrolling, or always use one column.',
      '[Selection Automatic|Preserve grid|Single column ]'
    ),
    'Run details': frontendPreference(
      'Collapsed',
      'Show the run identifier in an initially collapsed or expanded section. Errors stay visible.',
      '[Selection Collapsed|Expanded ]'
    ),
    'Plot color palette': frontendPreference(
      'Automatic',
      'Choose CSV curve colors. Line patterns also distinguish the series.',
      '[Selection Automatic|Colorblind friendly|High contrast ]'
    ),
    'Number format': frontendPreference(
      'Automatic',
      'Display numeric results and plot ticks. Automatic keeps the original result text.',
      '[Selection Automatic|Decimal|Scientific|Engineering ]'
    ),
  }
}

export function sharedFrontendDefaults(theme: FrontendTheme = 'auto') {
  return {
    ...notificationDurationDefaults,
    Dashboard: dashboardDefaults(),
    'Preview refresh interval': frontendPreference(
      '1000',
      'Milliseconds between checks for a new revision of a visible dashboard preview.',
      '[Integer range 100...60000]'
    ),
    'Activity animation': {
      ...frontendPreference(
        'pulse',
        'Animation for running nodes and palette discovery.',
        '[Selection pulse|spin ]'
      ),
      value: 'pulse' as const,
    },
    Theme: {
      ...frontendPreference(
        'auto',
        'Follow the system appearance with auto.',
        '[Selection auto|light|dark ]'
      ),
      value: theme,
    },
  }
}

export function migrateNotificationDurations(document: unknown) {
  if (!document || typeof document !== 'object' || Array.isArray(document))
    return document

  const updated = { ...(document as Record<string, unknown>) }
  for (const kind of ['Success', 'Error'] as const) {
    const oldName = `${kind} notification duration (s)` as const
    const name = `${kind} notification duration (ms)` as const
    if (!Object.hasOwn(updated, oldName)) continue
    const previous = updated[oldName]
    delete updated[oldName]
    if (Object.hasOwn(updated, name)) continue

    const seconds = (previous as Partial<ParameterLeaf> | null)?.value
    const value =
      typeof seconds === 'string' && seconds !== ''
        ? String(Number(seconds) * 1000)
        : seconds
    updated[name] = { ...notificationDurationDefaults[name], value }
  }
  return updated
}
