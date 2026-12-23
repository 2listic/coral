import { backendTimeoutMs } from './workflowTimeouts.js'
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
    signal: AbortSignal.timeout(backendTimeoutMs),
    ...(options.targetAddressSpace && {
      targetAddressSpace: options.targetAddressSpace,
    }),
  }
  return fetch(endpoint, fetchOptions)
}

export const defaultLocalPythonPort = 8765

export function isLocalPythonPort(port: number) {
  return Number.isInteger(port) && port >= 1 && port <= 65535
}

export function localPythonUrl(port: number) {
  if (!isLocalPythonPort(port))
    throw new Error('Enter a port between 1 and 65535.')
  return `http://127.0.0.1:${port}/exchange`
}

export function remotePythonUrl(endpoint: string) {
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
