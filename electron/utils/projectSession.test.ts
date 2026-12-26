import { describe, expect, it, vi } from 'vitest'
import { createProjectSession } from './projectSession.js'

const login = {
  server: 'https://projects.example',
  token: 'fixture-token',
  username: 'owner',
}

function fixture() {
  const disk = new Map<string, string>()
  let server = login.server
  let plaintext = ''
  const keyring = {
    isEncryptionAvailable: vi.fn(() => true),
    getSelectedStorageBackend: vi.fn(
      (): ReturnType<Electron.SafeStorage['getSelectedStorageBackend']> =>
        'gnome_libsecret'
    ),
    encryptString: vi.fn((value: string) => {
      plaintext = value
      return Buffer.from('opaque')
    }),
    decryptString: vi.fn((value: Buffer) => {
      if (value.toString() !== 'opaque') throw new Error('Invalid entry')
      return plaintext
    }),
  }
  return {
    disk,
    keyring,
    open: (platform: NodeJS.Platform = 'linux') =>
      createProjectSession(disk, keyring, () => server, platform),
    switchServer() {
      server = 'https://different.example'
    },
  }
}

describe('project login storage', () => {
  it('drops unscoped plaintext credentials and signs out across restarts', () => {
    const { disk, open, keyring } = fixture()
    disk.set('access_token', login.token)
    disk.set('username', login.username)
    expect(open().get()).toBeUndefined()
    expect(disk.size).toBe(0)
    open().save(login)
    expect(keyring.encryptString).toHaveBeenCalledOnce()
    expect([...disk]).toEqual([
      ['project_session_encrypted', Buffer.from('opaque').toString('base64')],
    ])
    const restored = open()
    expect(restored.get()).toEqual(login)
    restored.clear()
    expect(restored.get()).toBeUndefined()
    expect(open().get()).toBeUndefined()
    expect(disk.size).toBe(0)
  })

  it.each(['basic_text', 'unknown'] as const)(
    'uses only memory with %s on Linux, also for legacy sign-ins',
    (backend) => {
      const { disk, open, keyring } = fixture()
      disk.set('access_token', login.token)
      disk.set('username', login.username)
      keyring.getSelectedStorageBackend.mockReturnValue(backend)
      const active = open()
      expect(active.get()).toBeUndefined()
      active.save(login)
      expect(active.get()).toEqual(login)
      expect(disk.size).toBe(0)
      expect(keyring.encryptString).not.toHaveBeenCalled()
      expect(open().get()).toBeUndefined()
      active.clear()
      expect(active.get()).toBeUndefined()
    }
  )

  it.each(['darwin', 'win32'] as const)(
    'uses the OS keyring on %s without calling Linux-only methods',
    (platform) => {
      const { open, keyring } = fixture()
      open(platform).save(login)
      expect(open(platform).get()).toEqual(login)
      expect(keyring.getSelectedStorageBackend).not.toHaveBeenCalled()
    }
  )

  it('replaces an old login even if the keyring becomes unavailable', () => {
    const { disk, open, keyring } = fixture()
    const active = open()
    active.save(login)
    keyring.isEncryptionAvailable.mockReturnValue(false)
    active.save({ ...login, token: 'new-token' })
    expect(active.get()?.token).toBe('new-token')
    expect(disk.size).toBe(0)
    expect(open().get()).toBeUndefined()
  })

  it('keeps a login in memory if the OS denies access, without logging the token', () => {
    const { disk, open, keyring } = fixture()
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      keyring.encryptString.mockImplementation(() => {
        throw new Error(login.token)
      })
      const active = open()
      active.save(login)
      expect(active.get()).toEqual(login)
      expect(disk.size).toBe(0)
      expect(JSON.stringify(warning.mock.calls)).not.toContain(login.token)
      disk.set('project_session_encrypted', 'corrupted')
      expect(open().get()).toBeUndefined()
    } finally {
      warning.mockRestore()
    }
  })

  it('rejects a stale login response and never restores a token for another server', () => {
    const { switchServer, open } = fixture()
    const active = open()
    active.save(login)
    switchServer()
    expect(open().get()).toBeUndefined()
    expect(active.get()).toBeUndefined()
    expect(() => active.save(login)).toThrow('server changed')
  })
})
