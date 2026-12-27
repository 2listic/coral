import {
  httpExchange,
  remoteBackendUrl,
  localBackendUrl,
} from '../../../protocol/workflowHttp'
import type {
  ExecutionReply,
  ExecutionRequest,
} from '../types/executionService'
import type { BackendSettingsDocument } from '../types/settingsFile'

export type BrowserExchange = ((
  request: ExecutionRequest,
  profile?: BackendSettingsDocument
) => Promise<ExecutionReply>) & { ephemeral?: true; endpoint?: string }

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
  defaultLocalBackendPort,
  isLocalBackendPort,
} from '../../../protocol/workflowHttp'

export function localBackend(
  token: string,
  port: number,
  pagesPairing = false
) {
  if (
    pagesPairing
      ? !isPagesDemo(window.location)
      : !isLocalBrowser(window.location)
  )
    throw new Error('Open the demo using the local connector’s link.')
  return httpBackend(localBackendUrl(port), token, pagesPairing)
}

export function remoteBackend(endpoint: string, token: string) {
  return httpBackend(remoteBackendUrl(endpoint), token)
}

export { BackendHttpError as BrowserHttpError } from '../../../protocol/workflowHttp'

function httpBackend(endpoint: string, token: string, pagesPairing = false) {
  const exchange: BrowserExchange = async (request, profile) => {
    const document = await httpExchange(
      endpoint,
      token,
      request,
      profile,
      pagesPairing ? { targetAddressSpace: 'loopback' } : undefined
    )
    const { browserResponse } = await import('./browserResponse')
    return browserResponse(request, document)
  }
  return {
    exchange: Object.assign(exchange, { endpoint }),
  }
}
