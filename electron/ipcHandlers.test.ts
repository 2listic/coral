import { expect, it, vi } from 'vitest'
import { ipcMain } from 'electron/main'
import { registerIpcHandlers } from './ipcHandlers'

vi.mock('electron/main', () => ({ ipcMain: { handle: vi.fn() } }))
vi.mock('electron', () => ({ dialog: {} }))

it('limits utility IPC to backend selection, file operations and external windows', () => {
  registerIpcHandlers()
  const channels = vi.mocked(ipcMain.handle).mock.calls.map(([name]) => name)
  expect(channels.sort()).toEqual([
    'frontend-settings:select-backend',
    'open-external-url',
    'pick-save-path',
    'read-local-parameter-file',
    'save-parameters-file',
    'write-local-parameter-file',
  ])
})
