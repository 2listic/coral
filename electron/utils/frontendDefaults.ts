import type { FrontendPreferences } from '../../src/lib/types/frontendSettings.js'
import {
  frontendPreference as leaf,
  sharedFrontendDefaults,
} from '../../src/lib/parameters/frontendPreferenceDefaults.js'

export const builtinNode = 'builtin:node'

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
      backendCommand ?? builtinNode,
      'Use builtin:node for the bundled backend or enter a JSON array starting with an absolute executable path. Clear both backend fields for offline editing.'
    ),
    'Backend configuration file': leaf(
      configurationFile ?? '',
      'Optional absolute file path. Used if the backend advertises configuration-file support.'
    ),
    'Enable MCP': {
      ...leaf(
        'true',
        'Allow authenticated local MCP clients to edit settings and workflows and run them with your permissions.',
        '[Bool]'
      ),
      value: 'true',
    },
    'MCP port': leaf(
      '38123',
      'Local port for the Coral MCP server.',
      '[Integer range 1...65535 (inclusive)]'
    ),
    'Workflow directory': leaf(
      '',
      'Absolute local directory shown when opening or saving a workflow. Blank uses the selected backend configuration file directory when supported.'
    ),
    ...sharedFrontendDefaults(
      previousTheme === 'light' || previousTheme === 'dark'
        ? previousTheme
        : 'auto'
    ),
    'VTK visualizer URL': leaf(
      visualizerUrl ?? '',
      'Use the final VTK visualizer URL. If HTTP redirects to HTTPS, enter the HTTPS URL directly. The viewer blocks changes of scheme, host or port.'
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
