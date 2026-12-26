import { afterEach, expect, it, vi } from 'vitest'
import { bindEditor } from './editorIpc'
import type { WebContents, BrowserWindow } from 'electron/main'
import { createWorkflowDesktop } from './workflowDesktopSession'
import {
  backendTimeoutMs,
  httpTimeoutMs,
  desktopTimeoutMs,
  socketTimeoutMs,
  socketClientTimeoutMs,
  mcpToolTimeoutMs,
} from '../../protocol/workflowTimeouts'

const { on } = vi.hoisted(() => ({ on: vi.fn() }))
vi.mock('electron/main', () => ({ ipcMain: { on } }))
afterEach(() => vi.useRealTimers())

it('accepts slow backend replies and still bounds a stalled renderer', async () => {
  vi.useFakeTimers()
  const target = {
    id: 5,
    mainFrame: { url: 'file:///app/index.html' },
    isDestroyed: () => false,
    isLoadingMainFrame: () => false,
    send: vi.fn(),
  }
  bindEditor(target as unknown as WebContents, target.mainFrame.url)
  const dispatch = createWorkflowDesktop(
    () => ({ webContents: target }) as unknown as BrowserWindow,
    () => undefined
  )
  const reply = on.mock.calls.at(-1)![1]
  const command = { action: 'exchange', request: { operation: 'validate' } }
  const pending = dispatch(command)
  await vi.advanceTimersByTimeAsync(76_000)
  const result = { result: { valid: true } }
  reply({ sender: target, senderFrame: {} }, target.send.mock.calls[0][1], {
    error: 'wrong frame',
  })
  reply(
    { sender: target, senderFrame: target.mainFrame },
    target.send.mock.calls[0][1],
    result
  )
  await expect(pending).resolves.toEqual(result)
  const stalled = dispatch(command)
  await vi.advanceTimersByTimeAsync(desktopTimeoutMs)
  await expect(stalled).resolves.toMatchObject({
    error: { code: 'desktop_unavailable' },
  })
  expect(backendTimeoutMs).toBeLessThan(httpTimeoutMs)
  expect(httpTimeoutMs).toBeLessThan(desktopTimeoutMs)
  expect(desktopTimeoutMs).toBeLessThan(socketTimeoutMs)
  expect(socketTimeoutMs).toBeLessThan(socketClientTimeoutMs)
  expect(socketClientTimeoutMs).toBeLessThan(mcpToolTimeoutMs)
})
