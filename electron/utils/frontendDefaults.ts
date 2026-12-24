import type { FrontendPreferences } from '../../src/lib/types/frontendSettings.js'
import type { ParameterLeaf } from '../../src/lib/types/parameterTypes.js'

const leaf = (
  value: string,
  documentation: string,
  pattern = '[Anything]'
): ParameterLeaf => ({
  value,
  default_value: value,
  documentation,
  pattern,
  pattern_description: pattern,
})

export function frontendDefaults({
  backendCommand,
  configurationFile,
  previousTheme,
  visualizerUrl,
  projectServerUrl,
}: {
  backendCommand?: string
  configurationFile?: string
  previousTheme?: string
  visualizerUrl?: string
  projectServerUrl?: string
} = {}): FrontendPreferences {
  return {
    'Backend command': leaf(
      backendCommand ?? '',
      'JSON array of executable and arguments. The first entry must be an absolute path.'
    ),
    'Backend configuration file': leaf(
      configurationFile ?? '',
      'Optional absolute file path. Used if the backend advertises configuration-file support.'
    ),
    'Enable MCP servers': {
      ...leaf(
        'false',
        'Allow local MCP clients to edit and run workflows through the desktop.',
        '[Bool]'
      ),
      value: 'false',
    },
    'Start backend MCP automatically': {
      ...leaf(
        'true',
        "Start the selected backend's MCP server when its descriptor or command is available.",
        '[Bool]'
      ),
      value: 'true',
    },
    'MCP port': leaf(
      '38123',
      'Local port shared by the Platform and backend MCP endpoints.',
      '[Integer range 1...65535 (inclusive)]'
    ),
    'Backend MCP command': leaf(
      '',
      'Optional JSON array of executable and arguments. Blank discovers a server from the selected backend.'
    ),
    'Workflow directory': leaf(
      '',
      'Absolute local directory shown when opening or saving a workflow. Blank uses the selected backend configuration file directory when supported.'
    ),
    'Success notification duration (ms)': leaf(
      '',
      'Milliseconds to display green notifications, including MCP confirmations. Enter a whole number from 1 to 300000, or leave blank for the original durations.'
    ),
    'Error notification duration (ms)': leaf(
      '',
      'Milliseconds to display red notifications. Enter a whole number from 1 to 300000, or leave blank for the original durations.'
    ),
    'Preview refresh interval': leaf(
      '1000',
      'Milliseconds between checks for a new revision of a visible dashboard preview.',
      '[Integer range 100...60000]'
    ),
    'Activity animation': {
      ...leaf(
        'pulse',
        'Animation for running nodes and palette discovery.',
        '[Selection pulse|spin ]'
      ),
      value: 'pulse',
    },
    Theme: {
      ...leaf(
        'auto',
        'Follow the system appearance with auto.',
        '[Selection auto|light|dark ]'
      ),
      value:
        previousTheme === 'light' || previousTheme === 'dark'
          ? previousTheme
          : 'auto',
    },
    'VTK visualizer URL': leaf(
      visualizerUrl ?? '',
      'HTTP(S) endpoint for the VTK visualizer.'
    ),
    'Project server URL': leaf(
      projectServerUrl ?? '',
      'HTTP(S) endpoint for login and shared projects.'
    ),
    'Pi profile directory': leaf(
      '',
      'Absolute path to the Pi profile that supplies the assistant’s credentials and model. Blank uses Pi’s default.'
    ),
  }
}
