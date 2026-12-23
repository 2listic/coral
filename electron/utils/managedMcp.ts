import { mcpToolTimeoutMs } from '../../protocol/workflowTimeouts.js'
import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, ipcMain } from 'electron/main'
import { clipboard } from 'electron'
import type {
  BackendLaunch,
  DesktopMcpStatus,
  FrontendPreferences,
} from '../../src/lib/types/frontendSettings.js'

type ManagedMcp = {
  platform: string
  backendStatus(): DesktopMcpStatus['backend']
  setBackend(
    launch: BackendLaunch | undefined,
    enabled: boolean,
    override?: string[]
  ): Promise<void>
  close(): void
}

export function desktopMcpSettings(preferences: FrontendPreferences) {
  const enabled = preferences['Enable MCP servers']?.value === 'true'
  const autoBackend =
    preferences['Start backend MCP automatically']?.value !== 'false'
  const portValue = preferences['MCP port']?.value ?? '38123'
  const port = Number(portValue)
  if (
    !/^\d+$/.test(portValue) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  )
    throw new Error('MCP port must be an integer from 1 to 65535.')
  const raw = preferences['Backend MCP command']?.value.trim()
  let override: string[] | undefined
  if (raw) {
    let candidate: unknown
    try {
      candidate = JSON.parse(raw)
    } catch {
      throw new Error(
        'Backend MCP command must be a JSON array of executable and arguments.'
      )
    }
    if (
      !Array.isArray(candidate) ||
      !candidate.every(
        (arg) => typeof arg === 'string' && !arg.includes('\0')
      ) ||
      !candidate.length ||
      !isAbsolute(candidate[0])
    )
      throw new Error(
        'Backend MCP command must start with an absolute executable path.'
      )
    override = candidate
  }
  return { enabled, autoBackend, port, override }
}

function credential(directory: string) {
  const file = join(directory, 'mcp-token')
  try {
    writeFileSync(file, randomBytes(32).toString('hex') + '\n', {
      mode: 0o600,
      flag: 'wx',
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
  const token = readFileSync(file, 'utf8').trim()
  if (!/^[a-f0-9]{64}$/.test(token))
    throw new Error('Invalid desktop MCP credential file')
  return token
}

export function registerManagedMcp(
  appPath: string,
  dispatch: (request: unknown) => Promise<unknown>
) {
  let active: ManagedMcp | undefined
  let activePort: number | undefined
  let companion: string | undefined
  let token: string | undefined
  let error: string | undefined
  let queue = Promise.resolve()
  let quitting = false

  const status = (): DesktopMcpStatus => ({
    platform: active?.platform,
    error,
    backend: active?.backendStatus() ?? { state: 'disabled' },
  })

  ipcMain.handle('frontend-settings:mcp-status', status)
  ipcMain.handle('frontend-settings:mcp-copy', () => {
    if (!active || !token)
      throw new Error('Enable MCP servers and save the settings first.')
    const { platform, backend } = status()
    const sections = [
      ['dealiix-workflow', platform],
      ['dealiix-backend', backend.url],
    ]
    clipboard.writeText(
      sections
        .filter(([, url]) => url)
        .map(
          ([name, url]) =>
            `[mcp_servers.${name}]\nurl = "${url}"\ntool_timeout_sec = ${mcpToolTimeoutMs / 1000}\nhttp_headers = { Authorization = "Bearer ${token}" }\n`
        )
        .join('\n')
    )
  })

  app.once('before-quit', () => {
    quitting = true
    active?.close()
  })

  return (preferences: FrontendPreferences, launch?: BackendLaunch) => {
    const settings = desktopMcpSettings(preferences)
    queue = queue
      .then(async () => {
        if (quitting) return
        error = undefined
        if (!settings.enabled || settings.port !== activePort) {
          active?.close()
          active = undefined
          activePort = undefined
          companion = undefined
        }
        if (!settings.enabled) return
        if (!active) {
          token ??= credential(app.getPath('userData'))
          const bundle = join(
            appPath,
            'dist-electron/tools/workflow-mcp/managed.mjs'
          )
          const runtime = await import(pathToFileURL(bundle).href)
          active = (await runtime.startManagedMcp(
            settings.port,
            token,
            dispatch
          )) as ManagedMcp
          if (quitting) {
            active.close()
            active = undefined
            return
          }
          activePort = settings.port
        }
        const latest = JSON.stringify([
          launch,
          settings.autoBackend,
          settings.override,
        ])
        if (companion !== latest) {
          companion = latest
          void active.setBackend(
            launch,
            settings.autoBackend,
            settings.override
          )
        }
      })
      .catch((cause) => {
        error =
          (cause as NodeJS.ErrnoException).code === 'EADDRINUSE'
            ? `MCP port ${settings.port} is already in use. Choose another port in Frontend Settings.`
            : cause instanceof Error
              ? cause.message
              : String(cause)
      })
    return queue
  }
}
