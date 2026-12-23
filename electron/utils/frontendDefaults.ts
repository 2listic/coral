import type { FrontendPreferences } from '../../src/lib/types/frontendSettings.js'
import {
  frontendPreference as leaf,
  sharedFrontendDefaults,
} from '../../src/lib/parameters/frontendPreferenceDefaults.js'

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
    ...sharedFrontendDefaults(
      previousTheme === 'light' || previousTheme === 'dark'
        ? previousTheme
        : 'auto'
    ),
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
