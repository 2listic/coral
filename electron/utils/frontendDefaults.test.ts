import { describe, expect, it } from 'vitest'
import { frontendDefaults } from './frontendDefaults.js'

describe('frontendDefaults', () => {
  it('starts blank, with MCP off and the system theme', () => {
    const defaults = frontendDefaults()
    expect(defaults['Backend command'].value).toBe('')
    expect(defaults['Enable MCP servers'].value).toBe('false')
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
