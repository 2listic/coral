import { handleEditor } from './editorIpc.js'
import { mcpToolTimeoutMs } from '../../protocol/workflowTimeouts.js'
import { desktopMcpCredential } from './mcpCredential.js'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app } from 'electron/main'
import { clipboard } from 'electron'
import type {
  DesktopMcpStatus,
  FrontendPreferences,
} from '../../src/lib/types/frontendSettings.js'

type ManagedMcp = {
  platform: string
  close(): void
}

export function desktopMcpSettings(preferences: FrontendPreferences) {
  const enabled = preferences['Enable MCP']?.value === 'true'
  const portValue = preferences['MCP port']?.value ?? '38123'
  const port = Number(portValue)
  if (
    !/^\d+$/.test(portValue) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  )
    throw new Error('MCP port must be an integer from 1 to 65535.')
  return { enabled, port }
}

export function registerManagedMcp(
  appPath: string,
  dispatch: (request: unknown) => Promise<unknown>
) {
  let active: ManagedMcp | undefined
  let activePort: number | undefined
  let token: string | undefined
  let error: string | undefined
  let queue = Promise.resolve()
  let quitting = false

  const status = (): DesktopMcpStatus => ({
    platform: active?.platform,
    error,
  })

  handleEditor('frontend-settings:mcp-status', async () => {
    await queue
    return status()
  })
  handleEditor('frontend-settings:mcp-copy', () => {
    if (!active || !token)
      throw new Error('Enable MCP and save the settings first.')
    clipboard.writeText(
      `[mcp_servers.coral-workflow]\nurl = "${active.platform}"\ntool_timeout_sec = ${mcpToolTimeoutMs / 1000}\nhttp_headers = { Authorization = "Bearer ${token}" }\n`
    )
  })

  app.once('before-quit', () => {
    quitting = true
    active?.close()
  })

  return (preferences: FrontendPreferences) => {
    const settings = desktopMcpSettings(preferences)
    queue = queue
      .then(async () => {
        if (quitting) return
        error = undefined
        if (!settings.enabled || settings.port !== activePort) {
          active?.close()
          active = undefined
          activePort = undefined
        }
        if (!settings.enabled) return
        if (!active) {
          token = desktopMcpCredential(app.getPath('userData'))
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
