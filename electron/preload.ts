import { contextBridge, ipcRenderer, webUtils } from 'electron'

/**
 * Declaration types at interface.d.ts declaration file to expose them over the context bridge in the renderer process.
 * Docs: https://www.electronjs.org/docs/latest/tutorial/context-isolation#usage-with-typescript
 */
contextBridge.exposeInMainWorld('electron', {
  importSettingsFile: () => ipcRenderer.invoke('settings:import-file'),
  nativePi: {
    start: (options: unknown) => ipcRenderer.invoke('native-pi:start', options),
    input: (text: string) => ipcRenderer.invoke('native-pi:input', text),
    resize: (size: unknown) => ipcRenderer.invoke('native-pi:resize', size),
    stop: () => ipcRenderer.invoke('native-pi:stop'),
    subscribe: (listener: (event: unknown) => void) => {
      const channel = 'native-pi:event'
      const handler = (_event: unknown, update: unknown) => listener(update)
      ipcRenderer.on(channel, handler)
      return () => ipcRenderer.removeListener(channel, handler)
    },
  },
  assistant: {
    status: () => ipcRenderer.invoke('workflow-assistant:status'),
    reload: () => ipcRenderer.invoke('workflow-assistant:reload'),
    prompt: (text: string) =>
      ipcRenderer.invoke('workflow-assistant:prompt', text),
    abort: () => ipcRenderer.invoke('workflow-assistant:abort'),
    apply: () => ipcRenderer.invoke('workflow-assistant:apply'),
    discard: () => ipcRenderer.invoke('workflow-assistant:discard'),
    reset: () => ipcRenderer.invoke('workflow-assistant:reset'),
    subscribe: (listener: (event: unknown) => void) => {
      const channel = 'workflow-assistant:event'
      const handler = (_event: unknown, update: unknown) => listener(update)
      ipcRenderer.on(channel, handler)
      return () => ipcRenderer.removeListener(channel, handler)
    },
  },
  frontendSettings: {
    selectBackend: () => ipcRenderer.invoke('frontend-settings:select-backend'),
    get: () => ipcRenderer.invoke('frontend-settings:get'),
    mcpStatus: () => ipcRenderer.invoke('frontend-settings:mcp-status'),
    copyMcpConfiguration: () =>
      ipcRenderer.invoke('frontend-settings:mcp-copy'),
    importConfiguration: () => ipcRenderer.invoke('frontend-settings:import'),
    save: (configuration: unknown, connection?: unknown) =>
      ipcRenderer.invoke('frontend-settings:save', configuration, connection),
    setTheme: (theme: unknown) =>
      ipcRenderer.invoke('frontend-settings:theme', theme),
  },
  workflow: {
    serveDesktopSession: (handler: (command: unknown) => Promise<unknown>) => {
      const channel = 'workflow:desktop-session'
      const listener = async (
        _event: unknown,
        id: string,
        command: unknown
      ) => {
        const reply = await handler(command)
        ipcRenderer.send(channel + ':reply', id, reply)
      }
      ipcRenderer.on(channel, listener)
      return () => ipcRenderer.removeListener(channel, listener)
    },
    enabled: () => ipcRenderer.invoke('workflow:enabled'),
    downloadArtifact: (request: unknown) =>
      ipcRenderer.invoke('workflow:download-artifact', request),
    openWorkflow: () => ipcRenderer.invoke('workflow:open'),
    inputFileStatus: (file: unknown) =>
      ipcRenderer.invoke('workflow:input-file-status', file),
    chooseInputFile: (file: unknown) =>
      ipcRenderer.invoke('workflow:choose-input-file', file),
    openInputFile: (file: unknown) =>
      ipcRenderer.invoke('workflow:open-input-file', file),
    readDashboardCsv: (directory: string, path: string) =>
      ipcRenderer.invoke('workflow:read-dashboard-csv', directory, path),
    readDashboardVideo: (directory: string, path: string) =>
      ipcRenderer.invoke('workflow:read-dashboard-video', directory, path),
    readLocal: (file: string) =>
      ipcRenderer.invoke('workflow:read-local', file),
    saveLocal: (
      target: unknown,
      content: string,
      expectedRevision?: string | null
    ) =>
      ipcRenderer.invoke(
        'workflow:save-local',
        target,
        content,
        expectedRevision
      ),
    saveDefault: (name: string) =>
      ipcRenderer.invoke('workflow:save-default', name),
    importConfiguration: () =>
      ipcRenderer.invoke('workflow:import-configuration'),
    resolveLinks: (document: unknown, origin?: unknown) =>
      ipcRenderer.invoke('workflow:resolve-links', document, origin),
    insertLink: (
      document: unknown,
      origin: unknown,
      source: unknown,
      embed: boolean
    ) =>
      ipcRenderer.invoke(
        'workflow:insert-link',
        document,
        origin,
        source,
        embed
      ),
    saveLink: (
      link: unknown,
      group: unknown,
      registries: unknown,
      scope: string
    ) =>
      ipcRenderer.invoke('workflow:save-link', link, group, registries, scope),
    relativeFile: (target: unknown, file: string) =>
      ipcRenderer.invoke('workflow:relative-file', target, file),
    backendProfileFile: () =>
      ipcRenderer.invoke('workflow:backend-profile-file'),
    inspectProfile: (
      association: unknown,
      origin?: unknown,
      locate?: boolean
    ) =>
      ipcRenderer.invoke(
        'workflow:inspect-profile',
        association,
        origin,
        locate
      ),
    activateProfile: (document: unknown, blocked = false) =>
      ipcRenderer.invoke('workflow:activate-profile', document, blocked),
    exchange: (request: unknown, target?: unknown, profile?: unknown) =>
      ipcRenderer.invoke('workflow:exchange', request, target, profile),
    subscribeRegistryProgress: (listener: (response: unknown) => void) => {
      const handler = (_event: unknown, response: unknown) => listener(response)
      ipcRenderer.on('workflow:registry-progress', handler)
      return () =>
        ipcRenderer.removeListener('workflow:registry-progress', handler)
    },
    subscribe: (listener: (response: unknown, runId: string) => void) => {
      const handler = (_event: unknown, response: unknown, runId: string) =>
        listener(response, runId)
      ipcRenderer.on('workflow:status', handler)
      return () => ipcRenderer.removeListener('workflow:status', handler)
    },
  },
  send: (channel: string, data?: unknown) => ipcRenderer.send(channel, data),
  on: (channel: string, func: (...args: unknown[]) => void) =>
    ipcRenderer.on(channel, (_event, ...args) => func(...args)),
  invoke: (channel: string, data?: unknown) =>
    ipcRenderer.invoke(channel, data),
  // Original example from the official docs at https://www.electronjs.org/docs/latest/breaking-changes#removed-filepath
  getFilePath(file: File): string {
    // It's best not to expose the full file path to the web content if possible.
    return webUtils.getPathForFile(file)
  },
  // Storage API
  store: {
    get: (key: string, defaultValue?: unknown) =>
      ipcRenderer.invoke('store:get', key, defaultValue),
    set: (key: string, value: unknown) =>
      ipcRenderer.invoke('store:set', key, value),
    remove: (key: string) => ipcRenderer.invoke('store:remove', key),
  },
})
