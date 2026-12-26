import type {
  BackendAssociation,
  RegistryDocument,
  SavedWorkflow,
  WorkflowProfile,
  DashboardInputFile,
  DashboardInputFileStatus,
  ExecutionReply,
  ExecutionRequest,
  LocalWorkflowSource,
  LocalWorkflowTarget,
  RegistryProgress,
} from './lib/types/executionService'
import type {
  BackendConnection,
  DesktopMcpStatus,
  FrontendSettingsSave,
  FrontendSettingsSnapshot,
  FrontendPreferences,
  FrontendTheme,
} from './lib/types/frontendSettings'
import type {
  BackendSettingsDocument,
  SettingsDraft,
  SettingsTarget,
} from './lib/types/settingsFile'
import type {
  LinkedWorkflowFile,
  LinkedDocument,
  WorkflowNode,
} from '../protocol/linkedWorkflows'
import type {
  NativePiAPI,
  WorkflowAssistantAPI,
} from './lib/types/workflowAssistant'

// Electron API types exposed over the context bridge
export interface ElectronAPI {
  assistant?: WorkflowAssistantAPI
  nativePi?: NativePiAPI
  importSettingsFile(): Promise<
    (SettingsDraft & { scope: 'frontend' | 'backend' }) | null
  >
  frontendSettings: {
    selectBackend?(): Promise<string | null>
    get(): Promise<FrontendSettingsSnapshot>
    mcpStatus(): Promise<DesktopMcpStatus>
    copyMcpConfiguration(): Promise<void>
    importConfiguration(): Promise<FrontendPreferences | null>
    save(
      configuration: ParameterTree,
      connection?: BackendConnection
    ): Promise<FrontendSettingsSave>
    setTheme(theme: FrontendTheme): Promise<FrontendSettingsSave>
  }
  workflow: {
    serveDesktopSession?(
      handler: (command: unknown) => Promise<unknown>
    ): () => void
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
    readDashboardCsv(directory: string, path: string): Promise<string>
    readDashboardVideo(directory: string, path: string): Promise<ArrayBuffer>
    readLocal(
      file: string
    ): Promise<{ content: string; source: LocalWorkflowSource }>
    saveLocal(
      target: LocalWorkflowTarget,
      content: string,
      expectedRevision?: string | null
    ): Promise<LocalWorkflowSource>
    saveDefault(name: string): Promise<string>
    importConfiguration(): Promise<SettingsDraft | null>
    backendProfileFile(): Promise<string | undefined>
    resolveLinks(
      document: SavedWorkflow,
      origin?: LocalWorkflowTarget
    ): Promise<LinkedDocument>
    insertLink(
      document: SavedWorkflow,
      origin: LocalWorkflowTarget,
      source: LocalWorkflowSource,
      embed: boolean
    ): Promise<LinkedDocument>
    saveLink(
      link: LinkedWorkflowFile,
      group: WorkflowNode,
      registries: SavedWorkflow['registries'],
      scope: string
    ): Promise<LocalWorkflowSource>
    relativeFile(target: LocalWorkflowTarget, file: string): Promise<string>
    inspectProfile(
      association: BackendAssociation,
      origin?: LocalWorkflowTarget,
      locate?: boolean
    ): Promise<WorkflowProfile | null>
    activateProfile(
      document?: BackendSettingsDocument,
      blocked?: boolean
    ): Promise<RegistryDocument | null>
    exchange(
      request: ExecutionRequest,
      target?: SettingsTarget,
      profile?: BackendSettingsDocument
    ): Promise<ExecutionReply>
    subscribeRegistryProgress(
      listener: (batch: RegistryProgress) => void
    ): () => void
    subscribe(
      listener: (response: ExecutionReply, runId: string) => void
    ): () => void
  }
  pickSavePath(options: {
    defaultPath: string
    title?: string
  }): Promise<LocalWorkflowTarget | null>
  openWebLink(url: string): Promise<void>
  openViewer(url: string): Promise<{ success: boolean; error?: string }>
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
