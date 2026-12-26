import { app, BrowserWindow, screen } from 'electron/main'
import squirrelStartup from 'electron-squirrel-startup'
import path from 'path'
import { webUrl } from '../src/lib/execution/webUrl.js'
import { bindEditor } from './utils/editorIpc.js'
import { fileURLToPath, pathToFileURL } from 'url'
import { launchSetting } from './utils/launchEnv.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Must run before any dynamic import that reaches storage.ts / electron-store,
// because electron-store reads app.getPath('userData') at construction time.
// Static imports are hoisted in ESM, so ipcHandlers is imported dynamically below.
if (process.env.ELECTRON_USERDATA) {
  app.setPath('userData', process.env.ELECTRON_USERDATA)
}

let mainWindow: BrowserWindow | null = null

function createWindow() {
  // After compilation the output lands in dist-electron/electron/, so we use
  // app.getAppPath() (project root) for resources that live outside dist-electron/.
  const appPath = app.getAppPath()
  const icon = path.join(appPath, 'electron/assets/coral-orange.png')
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  // Use a fixed size in E2E tests so bounding-box calculations and fitView
  // results are identical across machines and CI environments.
  const windowWidth = process.env.E2E_TEST ? 1280 : Math.round(width * 0.8)
  const windowHeight = process.env.E2E_TEST ? 800 : Math.round(height * 0.8)

  const captureTutorial = Boolean(
    process.env.E2E_TEST &&
      (process.env.CORAL_TUTORIAL_DIR || process.env.CORAL_MANUAL_CAPTURE)
  )
  const hideTutorialWindow =
    captureTutorial && process.env.CORAL_TUTORIAL_INTERACTIVE !== '1'
  const backgroundTest =
    process.platform === 'darwin' &&
    process.env.E2E_TEST === '1' &&
    process.env.DEALIIX_E2E_BACKGROUND === '1' &&
    process.env.CORAL_TUTORIAL_INTERACTIVE !== '1'
  const hidden = backgroundTest || hideTutorialWindow
  if (hidden && process.platform === 'darwin')
    app.setActivationPolicy('accessory')
  mainWindow = new BrowserWindow({
    show: !hidden,
    focusable: !hidden,
    width: windowWidth,
    height: windowHeight,
    icon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      sandbox: true,
      devTools: !app.isPackaged,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      backgroundThrottling: !hidden,
    },
  })

  // The editor alone owns the preload. Only main may load its document.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault())
  mainWindow.webContents.on('will-redirect', (event) => event.preventDefault())

  if (!app.isPackaged) app.dock?.setIcon(icon)

  const developmentUrl =
    process.env.CORAL_DEV_SERVER_URL ?? process.env.DEALIIX_DEV_SERVER_URL
  if (
    !app.isPackaged &&
    developmentUrl &&
    /^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(developmentUrl)
  ) {
    bindEditor(mainWindow.webContents, new URL(developmentUrl).href)
    mainWindow.loadURL(developmentUrl)
  } else {
    const document = path.join(appPath, 'dist/index.html')
    bindEditor(mainWindow.webContents, pathToFileURL(document).href)
    mainWindow.loadFile(document)
  }
}

app.whenReady().then(async () => {
  // Squirrel handles shortcut changes and quits after its helper exits.
  if (squirrelStartup) return

  const { applyStartupSettings } = await import('./utils/startupSettings.js')
  applyStartupSettings()
  const { registerIpcHandlers } = await import('./ipcHandlers.js')
  registerIpcHandlers()
  const { registerFrontendSettings } = await import(
    './utils/frontendSettings.js'
  )
  const { createWorkflowDesktop, serveWorkflowDesktop } = await import(
    './utils/workflowDesktopSession.js'
  )
  const { registerManagedMcp } = await import('./utils/managedMcp.js')
  const dispatch = createWorkflowDesktop(
    () => mainWindow,
    () => frontendSettings.workflowPickerDirectory()
  )
  const configureMcp = registerManagedMcp(app.getAppPath(), dispatch)
  const frontendSettings = registerFrontendSettings(
    app.getAppPath(),
    configureMcp
  )
  const { registerProjectStorage } = await import('./utils/storage.js')
  const projectServer = () =>
    frontendSettings.snapshot().configuration['Project server URL'].value
  registerProjectStorage(projectServer)
  if (app.isPackaged) {
    // The viewer uses its own partition. Only the configured project service
    // receives renderer HTTP requests. Backend transport belongs to main.
    const { defaultSession } = (await import('electron/main')).session
    defaultSession.webRequest.onBeforeRequest(
      { urls: ['https://*/*', 'http://*/*'] },
      ({ url }, respond) => {
        const server = webUrl(projectServer())
        respond({ cancel: !server || webUrl(url)?.origin !== server.origin })
      }
    )
  }
  const { registerWorkflowAssistant } = await import(
    './utils/workflowAssistant.js'
  )
  const { registerNativePi } = await import('./utils/nativePi.js')
  const piProfile = () =>
    frontendSettings.snapshot().configuration['Pi profile directory']?.value
  registerWorkflowAssistant(() => mainWindow, dispatch, piProfile)
  registerNativePi(() => mainWindow, piProfile)
  createWindow()

  const socket = launchSetting('MCP_SOCKET')
  if (socket) {
    try {
      const session = serveWorkflowDesktop(socket, app.getAppPath(), dispatch)
      app.once('before-quit', () => session.close())
    } catch (error) {
      console.error('Cannot open workflow MCP session:', error)
    }
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
