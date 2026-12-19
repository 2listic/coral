import type { RegistryDocument } from './executionService'
import type { ParameterLeaf, ParameterTree } from './parameterTypes'

export type BackendLaunch = { command: string[]; configuration?: string }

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
  'Preview refresh interval'?: ParameterLeaf
  'Success notification duration (s)'?: ParameterLeaf
  'Error notification duration (s)'?: ParameterLeaf
  'Activity animation'?: ParameterLeaf & { value: 'pulse' | 'spin' }
  Theme: ParameterLeaf & { value: FrontendTheme }
  'VTK visualizer URL': ParameterLeaf
  'Project server URL': ParameterLeaf
}

export type FrontendSettingsSnapshot = {
  configuration: FrontendPreferences
  warning?: string
}

export type FrontendSettingsSave = FrontendSettingsSnapshot & {
  registry: RegistryDocument | null
  backendChanged: boolean
}
