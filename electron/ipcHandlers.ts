import { app, BrowserWindow, screen } from 'electron/main'
import { dialog, shell } from 'electron'
import { webUrl } from '../src/lib/execution/webUrl.js'
import fs from 'fs'
import path from 'path'
import { handleEditor } from './utils/editorIpc.js'

/**
 * Register native file dialogs and external windows.
 * @returns {void}
 */
export function registerIpcHandlers(): void {
  handleEditor('frontend-settings:select-backend', async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    if (!parent || event.senderFrame !== parent.webContents.mainFrame)
      throw new Error('Select a backend from the editor.')
    const { canceled, filePaths } = await dialog.showOpenDialog(parent, {
      title: 'Select backend directory',
      properties: ['openDirectory'],
    })
    if (canceled || !filePaths[0]) return null
    const windows = process.platform === 'win32'
    const launcher = path.join(
      'bin',
      windows ? 'coral-backend.exe' : 'coral-backend'
    )
    const entry = path.join(filePaths[0], launcher)
    try {
      if (!(await fs.promises.stat(entry)).isFile()) throw new Error()
      await fs.promises.access(
        entry,
        windows ? fs.constants.F_OK : fs.constants.X_OK
      )
    } catch {
      throw new Error(
        `Choose a directory containing an executable ${launcher}.`
      )
    }
    return entry
  })

  /**
   * Shows a native save dialog for a JSON file without writing it.
   * @param defaultPath - Pre-filled file name shown in the dialog.
   * @returns { directory, fileName } of the chosen path, or null when canceled.
   */
  handleEditor('pick-save-path', async (_event, { defaultPath, title }) => {
    const result = await dialog.showSaveDialog({
      defaultPath,
      title,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    })
    if (result.canceled || !result.filePath) return null
    return {
      directory: path.dirname(result.filePath),
      fileName: path.basename(result.filePath),
    }
  })

  // Only an explicit web link opens the user's browser. Viewer URLs
  // keep their dedicated window and cannot open additional child windows.
  handleEditor('open-web-link', async (_event, value: unknown) => {
    const url = webUrl(value)
    if (!url) throw new Error('Invalid web link')
    await shell.openExternal(url.href)
  })

  handleEditor('open-external-url', async (_event, value: unknown) => {
    const url = webUrl(value)
    if (!url) return { success: false, error: 'Invalid viewer URL' }
    const { width, height } = screen.getPrimaryDisplay().workAreaSize
    const externalWindow = new BrowserWindow({
      webPreferences: {
        sandbox: true,
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: true,
        devTools: !app.isPackaged,
        partition: 'coral-viewer',
      },
      width: Math.round(width * 0.8),
      height: Math.round(height * 0.8),
    })
    externalWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    const viewer = externalWindow.webContents
    const stayOnViewer = (event: Electron.Event, destination: string) => {
      if (webUrl(destination)?.origin !== url.origin) event.preventDefault()
    }
    viewer.on('will-navigate', stayOnViewer)
    viewer.on('will-redirect', stayOnViewer)
    viewer.session.setPermissionRequestHandler((_contents, _permission, done) =>
      done(false)
    )
    viewer.session.setPermissionCheckHandler(() => false)
    try {
      await externalWindow.loadURL(url.href)
      return { success: true }
    } catch (error) {
      if (!externalWindow.isDestroyed()) externalWindow.destroy()
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  })
}
