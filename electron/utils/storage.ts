import Store from 'electron-store'
import { safeStorage } from 'electron'
import { handleEditor } from './editorIpc.js'
import { createProjectSession } from './projectSession.js'
import type { AppSettings } from '../../src/lib/types/settingsTypes.js'

interface StorageSchema {
  project_session_encrypted?: string
  // Read only during migration of pre-keyring profiles.
  access_token?: string
  username?: string
  settings?: AppSettings
  // The settings the app supplied at the last launch (defaults + preset).
  settings_supplied?: AppSettings
  colorMode?: string
  registered_network_nodes?: Record<string, unknown>
}

/**
 * Create Electron-store's new store instance with JSON schema for validation.
 * See documentation at https://github.com/sindresorhus/electron-store
 */
const store = new Store<StorageSchema>({
  name: 'dealiix-storage',
  schema: {
    project_session_encrypted: { type: 'string' },
    access_token: { type: 'string' },
    username: { type: 'string' },
    settings: { type: 'object' },
    settings_supplied: { type: 'object' },
    colorMode: { type: 'string' },
    registered_network_nodes: { type: 'object' },
  },
})

/** Register only the renderer keys used by Coral. The backing keys are private. */
export function registerProjectStorage(projectServer: () => string) {
  const session = createProjectSession(store, safeStorage, projectServer)
  handleEditor('store:get', (_event, key: unknown, defaultValue) => {
    if (key === 'project_session') return session.get()
    if (
      key === 'registered_network_nodes' ||
      key === 'settings' ||
      key === 'settings_supplied' ||
      key === 'colorMode'
    )
      return store.get(key, defaultValue)
    throw new Error('Unknown editor storage key.')
  })
  handleEditor('store:set', (_event, key: unknown, value) => {
    if (key === 'project_session') session.save(value)
    else if (key === 'registered_network_nodes') store.set(key, value)
    else throw new Error('Invalid editor storage update.')
    return true
  })
  handleEditor('store:remove', (_event, key: unknown) => {
    if (key === 'project_session') session.clear()
    else if (key === 'registered_network_nodes') store.delete(key)
    else throw new Error('Invalid editor storage removal.')
    return true
  })
}

export default store
