import { exchangeOverHttp } from '../../../protocol/workflowHttp.ts'
import { parseArgs } from 'node:util'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { Backend, fail } from './backend.ts'
import type { JsonObject } from './backend.ts'
import { desktopRequest } from './desktop.ts'
import { createWorkflowServer } from './workflowServer.ts'

const { values } = parseArgs({
  options: {
    backend: { type: 'string' },
    'backend-docs': { type: 'string' },
    'backend-arg': { type: 'string', multiple: true },
    configuration: { type: 'string' },
    'desktop-socket': { type: 'string' },
    'backend-url': { type: 'string' },
    'backend-origin': { type: 'string' },
  },
})
const socket = values['desktop-socket']
const url = values['backend-url']
const origin = values['backend-origin']
if (
  [socket, values.backend, url].filter(Boolean).length !== 1 ||
  (!values.backend && (values.configuration || values['backend-arg'])) ||
  (!url && origin)
)
  throw new Error(
    'Use --desktop-socket PATH, --backend PROGRAM [--backend-arg ARG] [--configuration FILE], or --backend-url URL [--backend-origin ORIGIN]'
  )
const transport = url
  ? httpTransport(url, origin, process.env.CORAL_BACKEND_TOKEN)
  : undefined
const desktop = socket
  ? (request: JsonObject) => desktopRequest(socket, request)
  : undefined
const backend = new Backend(
  values.backend ?? '',
  values['backend-arg'] ?? [],
  values.configuration,
  desktop
    ? (request, configuration_revision) =>
        desktop({ action: 'exchange', request, configuration_revision })
    : transport
)
serveStdio(() => createWorkflowServer(backend, desktop, values['backend-docs']))

function httpTransport(
  endpoint: string,
  origin: string | undefined,
  token: string | undefined
) {
  const url = new URL(endpoint)
  const local = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
  )
    throw new Error(
      'Use HTTPS or loopback HTTP without URL credentials, query, or fragment'
    )
  if (origin && new URL(origin).origin !== origin)
    throw new Error('Pass a browser origin without a path to --backend-origin')
  if (!token)
    throw new Error('Set CORAL_BACKEND_TOKEN for the HTTP exchange endpoint')

  return async (request: JsonObject): Promise<unknown> => {
    const response = await exchangeOverHttp(url.href, token, request, {
      origin,
    }).catch(() =>
      fail('backend_transport', 'Could not reach the HTTP exchange endpoint')
    )
    if (!response.ok)
      fail(
        'backend_transport',
        `The HTTP exchange endpoint returned ${response.status}`
      )
    return response
      .json()
      .catch(() =>
        fail('invalid_backend_response', 'Expected the v1 JSON exchange reply')
      )
  }
}
