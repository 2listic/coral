import { expect, test, vi } from 'vitest'
import { registerProjectStorage } from './storage.js'

const handlers = vi.hoisted(
  () => new Map<string, (...args: unknown[]) => unknown>()
)
vi.mock('./editorIpc.js', () => ({
  handleEditor: (channel: string, handler: (...args: unknown[]) => unknown) =>
    handlers.set(channel, handler),
}))
vi.mock('electron', () => ({
  safeStorage: { isEncryptionAvailable: () => false },
}))
vi.mock('electron-store', () => ({
  default: class extends Map {
    constructor() {
      super()
      this.set('access_token', 'fixture')
      this.set('username', 'owner')
    }
  },
}))

test('renderer storage accepts only the project session and designated application keys', () => {
  const server = 'http://localhost:8080'
  registerProjectStorage(() => server)
  const get = handlers.get('store:get')!
  const set = handlers.get('store:set')!
  const remove = handlers.get('store:remove')!
  expect(get({}, 'project_session')).toBeUndefined()
  set({}, 'project_session', { server, token: 'fixture', username: 'owner' })
  expect(get({}, 'project_session')).toEqual({
    server,
    token: 'fixture',
    username: 'owner',
  })
  for (const key of [
    'access_token',
    'username',
    'project_session_encrypted',
    'project_session.token',
    'settings.urlRemoteServer',
    { access_token: 'fixture' },
  ]) {
    expect(() => get({}, key)).toThrow()
    expect(() => set({}, key, 'fixture')).toThrow()
    expect(() => remove({}, key)).toThrow()
  }
  expect(() =>
    set({}, 'project_session', {
      server: 'https://other.example',
      token: 'fixture',
      username: 'owner',
    })
  ).toThrow()
  remove({}, 'project_session')
  expect(get({}, 'project_session')).toBeUndefined()
  set({}, 'registered_network_nodes', { node: 1 })
  expect(get({}, 'registered_network_nodes')).toEqual({ node: 1 })
})
