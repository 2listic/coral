import { afterEach, expect, it, vi } from 'vitest'
import { exchangeOverHttp, httpExchange } from '../../protocol/workflowHttp'
import { httpTimeoutMs } from '../../protocol/workflowTimeouts'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('leaves the bridge time to report its own timeout', async () => {
  const signal = new AbortController().signal
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(signal)
  const fetch = vi.fn().mockResolvedValue(new Response('{}'))
  vi.stubGlobal('fetch', fetch)

  await exchangeOverHttp('http://127.0.0.1:8765/exchange', 'token', {
    operation: 'describe',
  })

  expect(timeout).toHaveBeenCalledExactlyOnceWith(httpTimeoutMs)
  expect(fetch).toHaveBeenCalledOnce()
  expect(fetch.mock.calls[0][1].signal).toBe(signal)
})

it.each([
  ['http://127.0.0.1:8765/exchange', 'Local HTTP backend'],
  ['https://backend.example/exchange', 'Remote HTTPS backend'],
])(
  'distinguishes authentication, timeout and network errors at %s',
  async (endpoint, label) => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response('', { status: 401 }))
        .mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'))
        .mockRejectedValueOnce(new TypeError('fetch failed'))
    )
    const call = () =>
      httpExchange(endpoint, 'secret', { operation: 'describe' })
    await expect(call()).rejects.toThrow(
      'rejected the session token (HTTP 401)'
    )
    await expect(call()).rejects.toMatchObject({
      name: 'TimeoutError',
      message: expect.stringContaining('"describe" timed out'),
    })
    await expect(call()).rejects.toThrow('Could not reach ' + label)
  }
)
