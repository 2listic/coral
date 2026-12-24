import { describe, expect, it } from 'vitest'
import { launchSetting } from './launchEnv.js'

describe('launchSetting', () => {
  it('prefers the Coral variable', () => {
    expect(
      launchSetting('MCP_SOCKET', {
        CORAL_MCP_SOCKET: '/new',
        DEALIIX_MCP_SOCKET: '/old',
      })
    ).toBe('/new')
  })

  it('falls back to the earlier variable', () => {
    expect(
      launchSetting('CONFIGURATION', { DEALIIX_CONFIGURATION: '/old' })
    ).toBe('/old')
  })

  it('keeps an empty Coral value instead of falling back', () => {
    expect(
      launchSetting('BACKEND_COMMAND', {
        CORAL_BACKEND_COMMAND: '',
        DEALIIX_BACKEND_COMMAND: '["/old"]',
      })
    ).toBe('')
  })

  it('returns undefined when neither is set', () => {
    expect(launchSetting('SETTINGS_PRESET', {})).toBeUndefined()
  })
})
