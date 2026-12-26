import { expect, it, vi } from 'vitest'
import { shell, type WebContents, type IpcMainInvokeEvent } from 'electron'
import { ipcMain } from 'electron/main'
import { bindEditor } from './utils/editorIpc'
import { registerIpcHandlers } from './ipcHandlers'

vi.mock('electron/main', () => ({ ipcMain: { handle: vi.fn() } }))
vi.mock('electron', () => ({ dialog: {}, shell: { openExternal: vi.fn() } }))

it('limits utility IPC to native pickers and external windows', () => {
  registerIpcHandlers()
  const channels = vi.mocked(ipcMain.handle).mock.calls.map(([name]) => name)
  expect(channels.sort()).toEqual([
    'frontend-settings:select-backend',
    'open-external-url',
    'open-web-link',
    'pick-save-path',
  ])
})

it('opens web links only for the editor main frame and valid web URLs', async () => {
  const document = 'file:///coral/dist/index.html'
  const sender = { mainFrame: { url: document }, isDestroyed: () => false }
  bindEditor(sender as unknown as WebContents, document)
  vi.mocked(ipcMain.handle).mockClear()
  registerIpcHandlers()
  const open = vi
    .mocked(ipcMain.handle)
    .mock.calls.find(([key]) => key === 'open-web-link')![1]
  const event = {
    sender,
    senderFrame: sender.mainFrame,
  } as unknown as IpcMainInvokeEvent
  const url = 'https://example.org/guide'
  for (const other of [
    { ...event, senderFrame: {} },
    { ...event, sender: { ...sender } },
  ])
    await expect(
      open(other as unknown as IpcMainInvokeEvent, url)
    ).rejects.toThrow()
  sender.mainFrame.url = 'file:///another/index.html'
  await expect(open(event, url)).rejects.toThrow()
  sender.mainFrame.url = document + '#settings'
  for (const value of ['file:///tmp/test', 'https://me@example.org/', null])
    await expect(open(event, value)).rejects.toThrow()
  expect(shell.openExternal).not.toHaveBeenCalled()
  await open(event, url)
  expect(shell.openExternal).toHaveBeenCalledExactlyOnceWith(url)
})
