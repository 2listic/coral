import { frontendSettingsState } from './frontendSettings.svelte'

type ProjectSession = { server: string; token: string; username: string }
let session = $state.raw<ProjectSession>()
let revision = 0

async function loadAuth() {
  const store = globalThis.window?.electron?.store
  if (!store) return
  const start = revision
  const saved = await store.get('project_session')
  // An older read must never undo a login or logout.
  if (start === revision) session = saved
}
void loadAuth()

// Do not send an earlier session to a newly selected server, even if a
// renderer update arrives before the corresponding sign-out completes.
function activeSession() {
  return session?.server === frontendSettingsState.projectServerUrl
    ? session
    : undefined
}

export const auth = {
  get token() {
    return activeSession()?.token ?? null
  },
  get username() {
    return activeSession()?.username ?? null
  },
  async signIn(login: ProjectSession) {
    const start = ++revision
    await globalThis.window?.electron?.store?.set('project_session', login)
    if (start === revision) session = login
  },
  async clearToken() {
    ++revision
    session = undefined
    await globalThis.window?.electron?.store?.remove('project_session')
  },
}
