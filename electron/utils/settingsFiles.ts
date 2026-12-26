import { realpath } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { readRegularFile } from './localWorkflowFiles.js'
import {
  BrowserWindow,
  dialog,
  type IpcMainInvokeEvent,
  type OpenDialogOptions,
} from 'electron/main'

export async function readSettingsDocument(file: string): Promise<unknown> {
  if (typeof file !== 'string' || !isAbsolute(file))
    throw new Error('Choose a local settings file first.')
  const data = await readRegularFile(await realpath(file), 'settings')
  return JSON.parse(data.toString('utf8'))
}

export async function pickSettingsFile(
  event: IpcMainInvokeEvent,
  title: string,
  defaultPath: string | undefined
): Promise<{ document: unknown; file: string } | undefined> {
  const options: OpenDialogOptions = {
    title,
    defaultPath,
    properties: ['openFile'],
    filters: [{ name: 'Settings JSON', extensions: ['json'] }],
  }
  const parent = BrowserWindow.fromWebContents(event.sender)
  const { canceled, filePaths } = parent
    ? await dialog.showOpenDialog(parent, options)
    : await dialog.showOpenDialog(options)
  if (canceled || !filePaths[0]) return
  return {
    document: await readSettingsDocument(filePaths[0]),
    file: filePaths[0],
  }
}
