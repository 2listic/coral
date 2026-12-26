import {
  ipcMain,
  type IpcMainInvokeEvent,
  type WebContents,
} from 'electron/main'

let active: { contents: WebContents; document: string } | undefined

/** Called by main before navigating a new editor, never by viewer windows. */
export function bindEditor(contents: WebContents, document: string) {
  active = { contents, document }
}

export function isEditorFrame(
  event: Pick<IpcMainInvokeEvent, 'sender' | 'senderFrame'>
) {
  const { sender, senderFrame } = event
  return (
    !!active &&
    active.contents === sender &&
    !sender.isDestroyed() &&
    !!senderFrame &&
    senderFrame === sender.mainFrame &&
    senderFrame.url.split('#', 1)[0] === active.document
  )
}

/** Resolve the current editor on every call, including after a macOS reopen. */
export function handleEditor(
  channel: string,
  handler: Parameters<typeof ipcMain.handle>[1]
) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!isEditorFrame(event))
      throw new Error('Expected the active Coral editor.')
    return handler(event, ...args)
  })
}
