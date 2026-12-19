import { parseArgs } from 'node:util'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { Backend } from './backend.ts'
import type { JsonObject } from './backend.ts'
import { desktopRequest } from './desktop.ts'
import { createWorkflowServer } from './workflowServer.ts'

const { values } = parseArgs({
  options: {
    backend: { type: 'string' },
    'backend-arg': { type: 'string', multiple: true },
    configuration: { type: 'string' },
    'desktop-socket': { type: 'string' },
  },
})
const socket = values['desktop-socket']
if (
  Boolean(socket) === Boolean(values.backend) ||
  (socket && (values.configuration || values['backend-arg']))
)
  throw new Error(
    'Use --desktop-socket PATH or --backend PROGRAM [--backend-arg ARG] [--configuration FILE]'
  )
const desktop = socket
  ? (request: JsonObject) => desktopRequest(socket, request)
  : undefined
const backend = new Backend(
  values.backend ?? '',
  values['backend-arg'] ?? [],
  values.configuration,
  desktop ? (request) => desktop({ action: 'exchange', request }) : undefined
)
serveStdio(() => createWorkflowServer(backend, desktop))
