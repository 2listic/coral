import { createServer } from 'node:http'
import { timingSafeEqual } from 'node:crypto'
import { createMcpHandler } from '@modelcontextprotocol/server'
import { toNodeHandler } from '@modelcontextprotocol/node'
import { Backend, DiagnosticError } from './backend.ts'
import type { Diagnostic, JsonObject } from './backend.ts'
import { createWorkflowServer } from './workflowServer.ts'
type Dispatch = (request: JsonObject) => Promise<unknown>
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
  return () => createWorkflowServer(backend, desktop)
}

export async function startManagedMcp(
  port: number,
  token: string,
  dispatch: Dispatch
) {
  const platform = createMcpHandler(desktopWorkflowMcp(dispatch), {
    maxRequestBodySize,
  })
  const platformHandler = toNodeHandler(platform, { maxRequestBodySize })
  const root = `http://127.0.0.1:${port}`
  const expectedAuth = Buffer.from('Bearer ' + token)
  const http = createServer((request, response) => {
    if (
      request.headers.host !== `127.0.0.1:${port}` ||
      request.headers.origin !== undefined
    ) {
      response
        .writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
        .end(
          `Use ${root}/mcp from a local MCP client without an Origin header.`
        )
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
    if (request.url !== '/mcp') {
      response.writeHead(404).end()
      return
    }
    void platformHandler(request, response)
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

  return {
    platform: root + '/mcp',
    close() {
      http.close()
      http.closeAllConnections()
      void platform.close()
    },
  }
}
