import { afterEach, expect, it, vi } from 'vitest'

const settings = vi.hoisted(() => ({
  projectServerUrl: 'https://projects.example',
}))
vi.mock('./frontendSettings.svelte', () => ({
  frontendSettingsState: settings,
}))

afterEach(() => {
  settings.projectServerUrl = 'https://projects.example'
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('does not restore a signed-out login when the startup read completes late', async () => {
  let finish!: (value: unknown) => void
  const get = () =>
    new Promise((resolve) => {
      finish = resolve
    })
  const remove = vi.fn()
  vi.stubGlobal('window', { electron: { store: { get, remove } } })
  const { auth } = await import('./auth.svelte')
  await auth.clearToken()
  expect(remove).toHaveBeenCalledWith('project_session')
  finish({
    token: 'fixture',
    username: 'owner',
    server: 'https://projects.example',
  })
  await Promise.resolve()
  expect(auth.token).toBeNull()
  expect(auth.username).toBeNull()
})

it('exposes a login only after the main process accepts it', async () => {
  const set = vi.fn().mockRejectedValueOnce(new Error('Server changed'))
  vi.stubGlobal('window', { electron: { store: { get: vi.fn(), set } } })
  const { auth } = await import('./auth.svelte')
  const session = {
    token: 'fixture',
    username: 'owner',
    server: 'https://projects.example',
  }
  await expect(auth.signIn(session)).rejects.toThrow('Server changed')
  expect(auth.token).toBeNull()
  await auth.signIn(session)
  expect(set).toHaveBeenCalledWith('project_session', session)
  expect(auth.token).toBe(session.token)
  expect(auth.username).toBe(session.username)
})

it('limits the bearer token to its configured API and stops sending it as soon as the server changes', async () => {
  const request = vi.fn(async () => Response.json({}))
  vi.stubGlobal('fetch', request)
  const { auth } = await import('./auth.svelte')
  const { apiRequest } = await import('../requests/api')
  await auth.signIn({
    username: 'owner',
    token: 'fixture',
    server: settings.projectServerUrl,
  })
  await apiRequest('https://projects.example/api/projects')
  expect(request).toHaveBeenLastCalledWith(
    'https://projects.example/api/projects',
    expect.objectContaining({
      redirect: 'error',
      headers: expect.objectContaining({ Authorization: 'Bearer fixture' }),
    })
  )
  await expect(
    apiRequest('https://projects.example.org/api/projects')
  ).rejects.toThrow('destination')
  expect(request).toHaveBeenCalledTimes(1)
  settings.projectServerUrl = 'https://other.example'
  expect(auth.token).toBeNull()
  await apiRequest('https://other.example/api/projects')
  expect(request).toHaveBeenLastCalledWith(
    'https://other.example/api/projects',
    expect.objectContaining({ headers: { 'Content-Type': 'application/json' } })
  )
})

it('rejects login responses when the project server changes during sign-in', async () => {
  const request = vi.fn(async () => {
    settings.projectServerUrl = 'https://other.example'
    return Response.json({ token: 'fixture' })
  })
  vi.stubGlobal('fetch', request)
  const { login } = await import('../requests/authentication')
  await expect(
    login({ username: 'owner', password: 'fixture' })
  ).rejects.toThrow('changed')
  expect(request).toHaveBeenCalledWith(
    'https://projects.example/api/users/login',
    expect.objectContaining({ redirect: 'error' })
  )
})
