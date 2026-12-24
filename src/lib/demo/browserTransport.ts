import {
  exchangeOverHttp,
  remotePythonUrl,
  localPythonUrl,
} from '../../../protocol/workflowHttp'
import { httpTimeoutMs } from '../../../protocol/workflowTimeouts'
import network from '../../../backend/examples/network.json'
import type {
  ExecutionReply,
  ExecutionRequest,
  SavedWorkflow,
} from '../types/executionService'
import type { BackendSettingsDocument } from '../types/settingsFile'

export type BrowserExchange = ((
  request: ExecutionRequest,
  profile?: BackendSettingsDocument
) => Promise<ExecutionReply>) & { ephemeral?: true; endpoint?: string }

// Keep the Parameters → LocalFile → CountLines chain from the backend example.
export const pythonExample = {
  version: 1,
  registry: network.registry,
  registries: { orchestrator: network.registries.orchestrator },
  workflow: {
    nodes: {
      '1': { ...network.workflow.nodes['1'], position: { x: 0, y: 0 } },
      '2': { ...network.workflow.nodes['2'], position: { x: 280, y: 0 } },
      '3': { ...network.workflow.nodes['3'], position: { x: 560, y: 0 } },
    },
    edges: {
      '1': network.workflow.edges['1'],
      '2': network.workflow.edges['2'],
    },
  },
} satisfies SavedWorkflow

export function isLocalBrowser({ protocol, hostname }: Location) {
  return (
    (protocol === 'http:' || protocol === 'https:') &&
    ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
  )
}

export function isPagesDemo({
  origin,
  pathname,
}: Pick<Location, 'origin' | 'pathname'>) {
  if (origin !== 'https://2listic.github.io') return false
  const preview = import.meta.env.VITE_CORAL_PREVIEW_PR
  return preview
    ? /^[1-9][0-9]*$/.test(preview) && pathname === `/coral/pr${preview}/demo/`
    : pathname === '/coral/demo/'
}

export {
  defaultLocalPythonPort,
  isLocalPythonPort,
} from '../../../protocol/workflowHttp'

export function localPython(token: string, port: number, pagesPairing = false) {
  if (
    pagesPairing
      ? !isPagesDemo(window.location)
      : !isLocalBrowser(window.location)
  )
    throw new Error('Open the demo using the local connector’s link.')
  return pythonBackend(localPythonUrl(port), token, pagesPairing)
}

export function remotePython(endpoint: string, token: string) {
  return pythonBackend(remotePythonUrl(endpoint), token)
}

export class BrowserHttpError extends Error {
  constructor(
    public readonly status: number,
    message = `Python backend returned HTTP ${status}.`
  ) {
    super(message)
  }
}

function pythonBackend(endpoint: string, token: string, pagesPairing = false) {
  const exchange: BrowserExchange = async (request, profile) => {
    const response = await exchangeOverHttp(
      endpoint,
      token,
      profile ? { request, backend_profile: profile } : request,
      pagesPairing ? { targetAddressSpace: 'loopback' } : undefined
    ).catch((cause) => {
      if (cause?.name === 'TimeoutError')
        throw new DOMException(
          `Python backend request "${request.operation}" timed out after ${httpTimeoutMs / 1000} seconds.`,
          'TimeoutError'
        )
      if (pagesPairing && cause instanceof TypeError)
        throw new TypeError(
          'Could not reach Local Python. Check the connector’s port and allow loopback access in your browser’s site settings.'
        )
      throw cause
    })
    if (pagesPairing && response.status === 401)
      throw new BrowserHttpError(
        401,
        'The local connector rejected the session token. Open the latest link printed by Docker.'
      )
    if (!response.ok) throw new BrowserHttpError(response.status)
    const { browserResponse } = await import('./browserResponse')
    return browserResponse(request, await response.json())
  }
  return {
    exchange: Object.assign(exchange, { endpoint }),
    example: pythonExample,
  }
}
