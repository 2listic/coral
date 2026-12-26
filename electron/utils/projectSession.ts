import type { SafeStorage } from 'electron'

type Session = { server: string; token: string; username: string }
type Keyring = Pick<
  SafeStorage,
  | 'isEncryptionAvailable'
  | 'getSelectedStorageBackend'
  | 'encryptString'
  | 'decryptString'
>
type Persistence = {
  get(
    key: 'access_token' | 'username' | 'project_session_encrypted'
  ): string | undefined
  set(key: 'project_session_encrypted', value: string): void
  delete(key: 'access_token' | 'username' | 'project_session_encrypted'): void
}

function validSession(value: unknown, server: string): value is Session {
  if (!value || typeof value !== 'object') return false
  const data = value as Partial<Session>
  return (
    !!server &&
    data.server === server &&
    typeof data.token === 'string' &&
    data.token.length > 0 &&
    typeof data.username === 'string' &&
    data.username.length > 0
  )
}

/**
 * Keep the whole login together. Without an OS keyring the main process
 * retains it across page reloads, but never writes it to the preferences.
 */
export function createProjectSession(
  store: Persistence,
  keyring: Keyring,
  projectServer: () => string,
  platform = process.platform
) {
  const key = 'project_session_encrypted'
  let current: Session | undefined

  function protectedStorage() {
    if (!keyring.isEncryptionAvailable()) return false
    // Chromium's basic_text backend uses a fixed password on Linux.
    return (
      platform !== 'linux' ||
      ['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6'].includes(
        keyring.getSelectedStorageBackend()
      )
    )
  }

  function clear() {
    current = undefined
    store.delete(key)
  }

  function save(value: unknown) {
    if (!validSession(value, projectServer()))
      throw new Error('Invalid project login or project server changed.')
    clear()
    const { token, username, server } = value
    current = { token, username, server }
    try {
      if (protectedStorage())
        store.set(
          key,
          keyring.encryptString(JSON.stringify(current)).toString('base64')
        )
    } catch {
      // The keyring may be locked or access denied. Do not log its input.
      console.warn('Project login is available for this desktop session only.')
    }
  }

  // The legacy pair never recorded its issuing server. A new preset can
  // select a different server on startup, so require a fresh sign-in.
  for (const old of ['access_token', 'username'] as const) {
    if (store.get(old) !== undefined) store.delete(old)
  }
  const encrypted = store.get(key)
  if (encrypted) {
    try {
      if (protectedStorage()) {
        const restored: unknown = JSON.parse(
          keyring.decryptString(Buffer.from(encrypted, 'base64'))
        )
        if (validSession(restored, projectServer())) current = restored
        else clear()
      }
    } catch {
      // Never restore a partial login or expose keyring errors to the renderer.
      console.warn('Project login could not be restored. Sign in again.')
    }
  }

  return {
    get() {
      if (current && current.server !== projectServer()) clear()
      return current
    },
    save,
    clear,
  }
}
