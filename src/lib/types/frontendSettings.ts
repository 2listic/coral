import type { RegistryDocument } from './executionService'
import type { ParameterLeaf, ParameterTree } from './parameterTypes'

export type BackendLaunch = { command: string[]; configuration?: string }

// Session-only connection details are deliberately outside the preference tree.
export type BackendChoice =
  | { kind: 'command' | 'mock' }
  | { kind: 'local'; port: number; origin: string }
  | { kind: 'remote'; endpoint: string; origin: string }
export type BackendConnection = BackendChoice & { token?: string }

export type DesktopMcpStatus = {
  platform?: string
  error?: string
  backend: {
    state: 'disabled' | 'searching' | 'unavailable' | 'ready' | 'error'
    url?: string
    message?: string
  }
}

export type FrontendTheme = 'auto' | 'light' | 'dark'

export type FrontendPreferences = ParameterTree & {
  'Backend command': ParameterLeaf
  'Backend configuration file': ParameterLeaf
  'Enable MCP servers'?: ParameterLeaf & { value: 'true' | 'false' }
  'Start backend MCP automatically'?: ParameterLeaf & {
    value: 'true' | 'false'
  }
  'MCP port'?: ParameterLeaf
  'Backend MCP command'?: ParameterLeaf
  'Pi profile directory'?: ParameterLeaf
  'Workflow directory'?: ParameterLeaf
  'Success notification duration (ms)'?: ParameterLeaf
  'Error notification duration (ms)'?: ParameterLeaf
  'Preview refresh interval'?: ParameterLeaf
  'Activity animation'?: ParameterLeaf & { value: 'pulse' | 'spin' }
  Shortcuts?: ParameterTree
  Theme: ParameterLeaf & { value: FrontendTheme }
  'VTK visualizer URL': ParameterLeaf
  'Project server URL': ParameterLeaf
}

export type FrontendSettingsSnapshot = {
  configuration: FrontendPreferences
  connection?: BackendChoice
  warning?: string
}

export type FrontendSettingsSave = FrontendSettingsSnapshot & {
  registry: RegistryDocument | null
  backendChanged: boolean
}
