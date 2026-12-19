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

export function sharedFrontendDefaults(theme: FrontendTheme = 'auto') {
  return {
    'Preview refresh interval': frontendPreference(
      '1000',
      'Milliseconds between checks for a new revision of a visible dashboard preview.',
      '[Integer range 100...60000]'
    ),
    'Success notification duration (s)': frontendPreference(
      '',
      'Seconds to display green notifications. Enter 1 to 300, or leave blank for the original durations.'
    ),
    'Error notification duration (s)': frontendPreference(
      '',
      'Seconds to display red notifications. Enter 1 to 300, or leave blank for the original durations.'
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
