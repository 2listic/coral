import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  settings: { visualizerUrl: 'https://visualizer.example' },
  openNewWindow: vi.fn(),
  addToast: vi.fn(),
}))

vi.mock('../stores/frontendSettings.svelte', () => ({
  frontendSettingsState: mocks.settings,
}))
vi.mock('../stores/toastsStore.svelte', () => ({
  toastState: { add: mocks.addToast },
}))
vi.mock('../execution/openNewWindow', () => ({
  openNewWindow: mocks.openNewWindow,
}))
import { openVtkFile } from './vtkActions'

describe('openVtkFile', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.settings.visualizerUrl = 'https://visualizer.example'
  })

  it('opens a dataset in the configured visualizer', async () => {
    await openVtkFile('run-1/solution.pvd')

    const url = new URL(mocks.openNewWindow.mock.calls[0][0])
    expect(url.origin + url.pathname).toBe(
      'https://visualizer.example/api/open'
    )
    expect(url.searchParams.get('file')).toBe('run-1/solution.pvd')
    expect(mocks.addToast).not.toHaveBeenCalled()
  })

  it('explains how to configure the visualizer URL when it is missing', async () => {
    mocks.settings.visualizerUrl = ''
    await openVtkFile('mesh.vtk')

    expect(mocks.openNewWindow).not.toHaveBeenCalled()
    expect(mocks.addToast).toHaveBeenCalledWith({
      message: 'Set the visualizer URL in Frontend Settings',
      type: 'error',
    })
  })
})
