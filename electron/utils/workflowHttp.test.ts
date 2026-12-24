import { afterEach, expect, it, vi } from 'vitest'
import { exchangeOverHttp } from '../../protocol/workflowHttp'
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
