import type {
  DashboardInputFile,
  DashboardInputFileStatus,
  ExecutionReply,
  ExecutionRequest,
  LocalWorkflowSource,
  LocalWorkflowTarget,
  RegistryProgress,
} from './lib/types/executionService'
import type {
  FrontendSettingsSave,
  FrontendSettingsSnapshot,
  FrontendPreferences,
  FrontendTheme,
} from './lib/types/frontendSettings'
import type { SettingsDraft, SettingsTarget } from './lib/types/settingsFile'

// Electron API types exposed over the context bridge
export interface ElectronAPI {
  importSettingsFile(): Promise<
    (SettingsDraft & { scope: 'frontend' | 'backend' }) | null
  >
  frontendSettings: {
    get(): Promise<FrontendSettingsSnapshot>
    importConfiguration(): Promise<FrontendPreferences | null>
    save(configuration: ParameterTree): Promise<FrontendSettingsSave>
    setTheme(theme: FrontendTheme): Promise<FrontendSettingsSave>
  }
  workflow: {
    enabled(): Promise<boolean>
    downloadArtifact(
      request: Extract<ExecutionRequest, { operation: 'artifact' }>
    ): Promise<boolean>
    openWorkflow(): Promise<{
      content: string
      source: LocalWorkflowSource
    } | null>
    inputFileStatus(file: DashboardInputFile): Promise<DashboardInputFileStatus>
    chooseInputFile(file: DashboardInputFile): Promise<string | null>
    openInputFile(file: DashboardInputFile): Promise<void>
    readLocal(
      file: string
    ): Promise<{ content: string; source: LocalWorkflowSource }>
    saveLocal(
      target: LocalWorkflowTarget,
      content: string,
      expectedRevision?: string
    ): Promise<LocalWorkflowSource>
    saveDefault(name: string): Promise<string>
    importConfiguration(): Promise<SettingsDraft | null>
    exchange(
      request: ExecutionRequest,
      target?: SettingsTarget
    ): Promise<ExecutionReply>
    subscribeRegistryProgress(
      listener: (batch: RegistryProgress) => void
    ): () => void
    subscribe(
      listener: (response: ExecutionReply, runId: string) => void
    ): () => void
  }
  send(channel: string, data?: unknown): void
  on(channel: string, func: (...args: any[]) => void): void
  invoke(channel: string, data?: unknown): Promise<any>
  getFilePath(file: File): string
  store: {
    get(key: string, defaultValue?: any): Promise<any>
    set(key: string, value: any): Promise<boolean>
    remove(key: string): Promise<boolean>
  }
}

declare global {
  interface Window {
    electron: ElectronAPI
  }
}
