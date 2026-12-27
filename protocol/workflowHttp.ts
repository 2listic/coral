import { httpTimeoutMs } from './workflowTimeouts.js'
/** Shared wire transport for a Coral v1 HTTP exchange endpoint. */
export async function exchangeOverHttp(
  endpoint: string,
  token: string,
  request: unknown,
  options: { origin?: string; targetAddressSpace?: 'loopback' } = {}
) {
  const fetchOptions: RequestInit & { targetAddressSpace?: 'loopback' } = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.origin && { Origin: options.origin }),
    },
    body: JSON.stringify(request),
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(httpTimeoutMs),
    ...(options.targetAddressSpace && {
      targetAddressSpace: options.targetAddressSpace,
    }),
  }
  return fetch(endpoint, fetchOptions)
}

export const defaultLocalBackendPort = 8765

export function isLocalBackendPort(port: number) {
  return Number.isInteger(port) && port >= 1 && port <= 65535
}

export function localBackendUrl(port: number) {
  if (!isLocalBackendPort(port))
    throw new Error('Enter a port between 1 and 65535.')
  return `http://127.0.0.1:${port}/exchange`
}

export function remoteBackendUrl(endpoint: string) {
  const url = URL.canParse(endpoint) ? new URL(endpoint) : undefined
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    /[?#]/.test(endpoint)
  )
    throw new Error(
      'Enter the HTTPS exchange URL without credentials, query, or fragment.'
    )
  return url.href
}

export class BackendHttpError extends Error {
  constructor(
    public readonly status: number,
    message = `Backend returned HTTP ${status}.`
  ) {
    super(message)
  }
}

export async function httpExchange(
  endpoint: string,
  token: string,
  request: { operation: string },
  profile?: unknown,
  options?: Parameters<typeof exchangeOverHttp>[3]
): Promise<unknown> {
  const local = endpoint.startsWith('http://127.0.0.1:')
  const pairing = options?.targetAddressSpace === 'loopback'
  try {
    const response = await exchangeOverHttp(
      endpoint,
      token,
      profile ? { request, backend_profile: profile } : request,
      options
    )
    if (response.status === 401)
      throw new BackendHttpError(
        401,
        'Backend rejected the session token (HTTP 401). ' +
          (pairing
            ? 'Open the latest link printed by the server.'
            : 'Enter the current session token.')
      )
    if (response.status === 504)
      throw new BackendHttpError(
        504,
        `Backend request "${request.operation}" timed out (HTTP 504).`
      )
    if (!response.ok) throw new BackendHttpError(response.status)
    return await response.json()
  } catch (cause) {
    if (cause instanceof Error && cause.name === 'TimeoutError')
      throw new DOMException(
        `Backend request "${request.operation}" timed out after ${httpTimeoutMs / 1000} seconds.`,
        'TimeoutError'
      )
    if (cause instanceof TypeError) {
      if (pairing)
        throw new TypeError(
          'Could not reach Local HTTP backend. Check the connector’s port and allow loopback access in your browser’s site settings.'
        )
      throw new TypeError(
        local
          ? 'Could not reach Local HTTP backend. Check the connector’s port and make sure the bridge is running.'
          : 'Could not reach Remote HTTPS backend. Check the HTTPS exchange URL and network connection.'
      )
    }
    throw cause
  }
}
