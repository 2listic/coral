import { ipcMain, BrowserWindow, screen } from 'electron/main'
import { dialog, shell } from 'electron'
import { webUrl } from '../src/lib/execution/webUrl.js'
import fs from 'fs'
import path from 'path'
import {
  getParameterFileFilters,
  serializeParametersFile,
} from '../src/lib/parameters/parameterFileFormat.js'
import {
  readLocalParameterFile,
  writeLocalParameterFile,
} from './utils/localParameterFiles.js'

/**
 * Register native file dialogs, local parameter files and external windows.
 * @returns {void}
 */
export function registerIpcHandlers(editor: () => BrowserWindow | null): void {
  ipcMain.handle('frontend-settings:select-backend', async (event) => {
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
  ipcMain.handle('pick-save-path', async (_event, { defaultPath, title }) => {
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

  /**
   * Reads a parameter file from the local working directory.
   * @param workingDirectory - Local working directory the file must stay inside.
   * @param fileName         - Path of the file relative to `workingDirectory`.
   * @returns { filePath, content } — the resolved absolute path and the file text.
   * @throws If the path escapes the working directory, or the file is missing or not a regular file.
   */
  ipcMain.handle(
    'read-local-parameter-file',
    async (_event, { workingDirectory, fileName }) =>
      readLocalParameterFile(workingDirectory, fileName)
  )

  ipcMain.handle(
    'write-local-parameter-file',
    async (_event, { workingDirectory, fileName, content }) =>
      writeLocalParameterFile(workingDirectory, fileName, content)
  )

  /**
   * Shows a native save dialog and writes the parameter file.
   * @param defaultPath - Pre-filled filename shown in the dialog.
   * @param parameters  - ParameterTree to serialise. Takes precedence over `content`.
   * @param content     - Pre-serialised string fallback, used only when `parameters` is absent.
   * @param title       - Dialog window title.
   * @returns { canceled, filePath } — filePath is null when canceled.
   */
  ipcMain.handle(
    'save-parameters-file',
    async (
      _event,
      { defaultPath, parameters, content, title = 'Save Parameters File' }
    ) => {
      const result = await dialog.showSaveDialog({
        title,
        defaultPath,
        filters: getParameterFileFilters(),
      })

      if (result.canceled || !result.filePath) {
        return { canceled: true, filePath: null }
      }

      // Format derived from the confirmed path extension: .prm → PRM text, otherwise JSON.
      // On Linux (GTK) the filter dropdown does not append the extension automatically.
      const fileContent =
        parameters !== undefined
          ? serializeParametersFile(parameters, result.filePath)
          : content
      if (typeof fileContent !== 'string') {
        throw new Error('No parameters content was provided')
      }
      await fs.promises.writeFile(result.filePath, fileContent, 'utf8')
      return { canceled: false, filePath: result.filePath }
    }
  )

  // Only an explicit web link opens the user's browser. Viewer URLs
  // keep their dedicated window and cannot open additional child windows.
  ipcMain.handle('open-web-link', async (event, value: unknown) => {
    const url = webUrl(value)
    if (
      !url ||
      event.sender !== editor()?.webContents ||
      event.senderFrame !== event.sender.mainFrame
    )
      throw new Error('Invalid web link or sender')
    await shell.openExternal(url.href)
  })

  ipcMain.handle('open-external-url', async (_event, value: unknown) => {
    const url = webUrl(value)
    if (!url) return { success: false, error: 'Invalid viewer URL' }
    const { width, height } = screen.getPrimaryDisplay().workAreaSize
    const externalWindow = new BrowserWindow({
      width: Math.round(width * 0.8),
      height: Math.round(height * 0.8),
    })
    externalWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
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
