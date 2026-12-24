import { socketClientTimeoutMs } from '../../../protocol/workflowTimeouts.ts'
import { connect } from 'node:net'
import { DiagnosticError, fail } from './backend.ts'
import type { Diagnostic, JsonObject } from './backend.ts'

export function desktopRequest(
  path: string,
  request: JsonObject
): Promise<unknown> {
  return new Promise<string>((resolve, reject) => {
    const client = connect(path)
    client.on('error', () =>
      reject(
        new DiagnosticError({
          code: 'desktop_unavailable',
          message: 'Cannot reach the desktop workflow session',
        })
      )
    )
    client.setTimeout(socketClientTimeoutMs, () =>
      client.destroy(new Error('Desktop session timed out'))
    )
    client.once('connect', () => client.write(JSON.stringify(request) + '\n'))
    client.setEncoding('utf8')
    let body = ''
    client.on('data', (chunk) => {
      body += chunk
      if (body.length > 32 * 1024 * 1024)
        client.destroy(new Error('Desktop reply is too large'))
      else if (body.includes('\n')) {
        resolve(body)
        client.end()
      }
    })
    client.once('end', () =>
      reject(
        new DiagnosticError({
          code: 'desktop_unavailable',
          message: 'The desktop closed the workflow session',
        })
      )
    )
  }).then((body) => {
    let reply: { result?: unknown; error?: Diagnostic }
    try {
      reply = JSON.parse(body)
    } catch {
      fail(
        'invalid_desktop_response',
        'The desktop session returned invalid JSON'
      )
    }
    if (reply.error) throw new DiagnosticError(reply.error)
    return reply.result
  })
}
