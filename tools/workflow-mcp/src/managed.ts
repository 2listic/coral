import { createServer } from 'node:http'
import { timingSafeEqual } from 'node:crypto'
import { createMcpHandler } from '@modelcontextprotocol/server'
import { toNodeHandler } from '@modelcontextprotocol/node'
import type {
  BackendLaunch,
  DesktopMcpStatus,
} from '../../../src/lib/types/frontendSettings.js'
import { Backend, DiagnosticError } from './backend.ts'
import type { Diagnostic, JsonObject } from './backend.ts'
import { createWorkflowServer } from './workflowServer.ts'
import {
  createAdministrationServer,
  registerConfigurationTools,
} from './administrationServer.ts'
import { companionClient, companionServer, findCompanion } from './companion.ts'

type CompanionStatus = DesktopMcpStatus['backend']
type Dispatch = (request: JsonObject) => Promise<unknown>
type Handler = ReturnType<typeof createMcpHandler>
const maxRequestBodySize = 32 * 1024 * 1024

export function desktopWorkflowMcp(dispatch: Dispatch) {
  const desktop = async (request: JsonObject) => {
    const reply = (await dispatch(request)) as {
      result?: unknown
      error?: Diagnostic
    }
    if (reply.error) throw new DiagnosticError(reply.error)
    return reply.result
  }
  const backend = new Backend(
    '',
    [],
    undefined,
    (request, configuration_revision) =>
      desktop({ action: 'exchange', request, configuration_revision })
  )
  const createServer = () => createWorkflowServer(backend, desktop)
  const configurationContext = () =>
    desktop({ action: 'configuration_context' })
  return {
    backend,
    createServer,
    configurationContext,
    createAssistantServer: () => {
      const server = createServer()
      registerConfigurationTools(
        server,
        backend,
        'describe_backend_configuration',
        undefined,
        configurationContext
      )
      return server
    },
  }
}

export async function startManagedMcp(
  port: number,
  token: string,
  dispatch: Dispatch
) {
  const {
    backend,
    configurationContext,
    createServer: createPlatformServer,
  } = desktopWorkflowMcp(dispatch)
  const platform = createMcpHandler(createPlatformServer, {
    maxRequestBodySize,
  })
  const platformHandler = toNodeHandler(platform, { maxRequestBodySize })
  const root = `http://127.0.0.1:${port}`
  const backendUrl = root + '/backend/mcp'
  const expectedAuth = Buffer.from('Bearer ' + token)
  let companion: Handler | undefined
  let companionHandler: ReturnType<typeof toNodeHandler> | undefined
  let connection: ReturnType<typeof companionClient> | undefined
  let status: CompanionStatus = { state: 'disabled' }
  let generation = 0

  const http = createServer((request, response) => {
    if (
      request.headers.host !== `127.0.0.1:${port}` ||
      request.headers.origin
    ) {
      response.writeHead(403).end()
      return
    }
    const auth = Buffer.from(request.headers.authorization ?? '')
    if (
      auth.length !== expectedAuth.length ||
      !timingSafeEqual(auth, expectedAuth)
    ) {
      response.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end()
      return
    }
    const handler =
      request.url === '/mcp'
        ? platformHandler
        : request.url === '/backend/mcp'
          ? companionHandler
          : undefined
    if (!handler) {
      response.writeHead(404).end()
      return
    }
    void handler(request, response)
  })
  try {
    await new Promise<void>((ready, reject) => {
      http.once('error', reject)
      http.listen(port, '127.0.0.1', () => {
        http.removeListener('error', reject)
        ready()
      })
    })
  } catch (error) {
    await platform.close()
    throw error
  }

  function stopCompanion(next: CompanionStatus) {
    generation++
    status = next
    companionHandler = undefined
    void companion?.close()
    companion = undefined
    const previous = connection
    connection = undefined
    void previous?.client.close().catch(() => {})
  }

  async function setBackend(
    launch: BackendLaunch | undefined,
    enabled: boolean,
    override?: string[]
  ) {
    stopCompanion({ state: enabled ? 'searching' : 'disabled' })
    if (!enabled) return
    if (!launch) {
      status = {
        state: 'unavailable',
        message: 'Select a workflow backend first',
      }
      return
    }
    const version = generation
    try {
      const spec = await findCompanion(launch, override)
      if (version !== generation) return
      if (!spec) {
        status = {
          state: 'unavailable',
          message: 'The selected backend has no MCP descriptor',
        }
        return
      }
      if (spec.kind === 'configuration-admin') {
        // Both HTTP endpoints act on the same backend selected in the editor.
        companion = createMcpHandler(
          () =>
            createAdministrationServer(
              backend,
              spec.documentation,
              configurationContext
            ),
          { maxRequestBodySize }
        )
      } else {
        const candidate = companionClient(spec, launch)
        connection = candidate
        candidate.client.onclose = () => {
          if (connection === candidate && status.state === 'ready')
            stopCompanion({
              state: 'error',
              message: 'The backend MCP process closed',
            })
        }
        await candidate.connect()
        if (version !== generation) return
        companion = createMcpHandler(() => companionServer(candidate.client), {
          maxRequestBodySize,
        })
      }
      companionHandler = toNodeHandler(companion, { maxRequestBodySize })
      status = { state: 'ready', url: backendUrl }
    } catch (error) {
      if (version === generation)
        stopCompanion({
          state: 'error',
          message: error instanceof Error ? error.message : String(error),
        })
    }
  }

  return {
    platform: root + '/mcp',
    backendStatus: () => status,
    setBackend,
    close() {
      stopCompanion({ state: 'disabled' })
      http.close()
      http.closeAllConnections()
      void platform.close()
    },
  }
}
