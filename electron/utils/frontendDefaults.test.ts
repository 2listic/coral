import { describe, expect, it } from 'vitest'
import { frontendDefaults } from './frontendDefaults.js'

describe('frontendDefaults', () => {
  it('starts with bundled Node, with MCP on and the system theme', () => {
    const defaults = frontendDefaults()
    expect(defaults['Backend command'].value).toBe('builtin:node')
    expect(
      frontendDefaults({ backendCommand: '' })['Backend command'].value
    ).toBe('')
    expect(defaults['Enable MCP'].value).toBe('true')
    expect(defaults['MCP port'].value).toBe('38123')
    expect(defaults.Theme.value).toBe('auto')
  })

  it('seeds the launch fields and keeps a stored theme', () => {
    const defaults = frontendDefaults({
      backendCommand: '["/bin/backend"]',
      configurationFile: '/etc/backend.json',
      previousTheme: 'dark',
      visualizerUrl: 'http://viewer',
      projectServerUrl: 'http://projects',
    })
    expect(defaults['Backend command'].value).toBe('["/bin/backend"]')
    expect(defaults['Backend configuration file'].value).toBe(
      '/etc/backend.json'
    )
    expect(defaults.Theme.value).toBe('dark')
    expect(defaults['VTK visualizer URL'].value).toBe('http://viewer')
    expect(defaults['Project server URL'].value).toBe('http://projects')
  })

  it('ignores an unknown stored theme', () => {
    expect(frontendDefaults({ previousTheme: 'sepia' }).Theme.value).toBe(
      'auto'
    )
  })
})
