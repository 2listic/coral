import { contextBridge, ipcRenderer, webUtils } from 'electron'

/**
 * Declaration types at interface.d.ts declaration file to expose them over the context bridge in the renderer process.
 * Docs: https://www.electronjs.org/docs/latest/tutorial/context-isolation#usage-with-typescript
 */
contextBridge.exposeInMainWorld('electron', {
  importSettingsFile: () => ipcRenderer.invoke('settings:import-file'),
  frontendSettings: {
    get: () => ipcRenderer.invoke('frontend-settings:get'),
    importConfiguration: () => ipcRenderer.invoke('frontend-settings:import'),
    save: (configuration: unknown) =>
      ipcRenderer.invoke('frontend-settings:save', configuration),
    setTheme: (theme: unknown) =>
      ipcRenderer.invoke('frontend-settings:theme', theme),
  },
  workflow: {
    enabled: () => ipcRenderer.invoke('workflow:enabled'),
    downloadArtifact: (request: unknown) =>
      ipcRenderer.invoke('workflow:download-artifact', request),
    openWorkflow: () => ipcRenderer.invoke('workflow:open'),
    readLocal: (file: string) =>
      ipcRenderer.invoke('workflow:read-local', file),
    saveLocal: (target: unknown, content: string, expectedRevision?: string) =>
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
    relativeFile: (target: unknown, file: string) =>
      ipcRenderer.invoke('workflow:relative-file', target, file),
    defaultProfileFile: () =>
      ipcRenderer.invoke('workflow:default-profile-file'),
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
    configureProfileFile: (
      file: string,
      configuration: unknown,
      digest: string,
      target?: unknown
    ) =>
      ipcRenderer.invoke(
        'workflow:configure-profile-file',
        file,
        configuration,
        digest,
        target
      ),
    activateProfile: (document: unknown, blocked = false) =>
      ipcRenderer.invoke('workflow:activate-profile', document, blocked),
    exchange: (request: unknown, target?: unknown) =>
      ipcRenderer.invoke('workflow:exchange', request, target),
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
