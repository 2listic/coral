import {
  exchangeOverHttp,
  remotePythonUrl,
  localPythonUrl,
} from '../../../protocol/workflowHttp'
import network from '../../../backend/examples/network.json'
import type {
  ExecutionReply,
  ExecutionRequest,
  SavedWorkflow,
} from '../types/executionService'
import type { BackendSettingsDocument } from '../types/settingsFile'

export type BrowserExchange = (
  request: ExecutionRequest,
  profile?: BackendSettingsDocument
) => Promise<ExecutionReply>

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

function pythonBackend(endpoint: string, token: string, pagesPairing = false) {
  const exchange: BrowserExchange = async (request, profile) => {
    const response = await exchangeOverHttp(
      endpoint,
      token,
      profile ? { request, backend_profile: profile } : request,
      pagesPairing ? { targetAddressSpace: 'loopback' } : undefined
    ).catch((cause) => {
      if (
        pagesPairing &&
        (cause instanceof TypeError || cause?.name === 'TimeoutError')
      )
        throw new Error(
          'Could not reach Local Python. Check the connector’s port and allow loopback access in your browser’s site settings.'
        )
      throw cause
    })
    if (pagesPairing && response.status === 401)
      throw new Error(
        'The local connector rejected the session token. Open the latest link printed by Docker.'
      )
    if (!response.ok)
      throw new Error(`Python backend returned HTTP ${response.status}.`)
    const reply = (await response.json()) as ExecutionReply
    if (
      reply.version !== 1 ||
      (!('error' in reply) && reply.operation !== request.operation)
    )
      throw new Error('Expected a Coral v1 reply from the Python backend.')
    return reply
  }
  return { exchange, example: pythonExample }
}
