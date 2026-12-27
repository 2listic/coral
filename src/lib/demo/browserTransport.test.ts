import { afterEach, expect, it, vi } from 'vitest'
import type { ExecutionRequest } from '../types/executionService'
import { httpTimeoutMs } from '../../../protocol/workflowTimeouts'
import { isPagesDemo, localBackend, remoteBackend } from './browserTransport'

const accepts = (path: string, origin = 'https://2listic.github.io') =>
  isPagesDemo(new URL(path, origin))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('only pairs production builds at the official demo path', () => {
  vi.stubEnv('VITE_CORAL_PREVIEW_PR', '')
  expect(accepts('/coral/demo/')).toBe(true)
  expect(accepts('/coral/pr377/demo/')).toBe(false)
})

it('only pairs a preview at its own Pages path', () => {
  vi.stubEnv('VITE_CORAL_PREVIEW_PR', '377')
  expect(accepts('/coral/pr377/demo/')).toBe(true)
  expect(accepts('/coral/pr377/demo/', 'https://other.invalid')).toBe(false)
  expect(accepts('/coral/pr378/demo/')).toBe(false)
  expect(accepts('/coral/demo/')).toBe(false)
  expect(accepts('/coral/pr377/demo/other/')).toBe(false)
})

const describe = { version: 1, operation: 'describe' } as const
const run_id = 'run-' + '1'.repeat(32)
const endpoint = 'https://bridge.example/exchange'

it('distinguishes a Pages timeout from a loopback connection failure', async () => {
  vi.stubEnv('VITE_CORAL_PREVIEW_PR', '377')
  vi.stubGlobal('window', {
    location: new URL('https://2listic.github.io/coral/pr377/demo/'),
  })
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockRejectedValueOnce(new DOMException('Timed out', 'TimeoutError'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
  )
  const { exchange } = localBackend('test-token', 8765, true)
  await expect(exchange(describe)).rejects.toMatchObject({
    name: 'TimeoutError',
    message: expect.stringContaining(
      `timed out after ${httpTimeoutMs / 1000} seconds`
    ),
  })
  await expect(exchange(describe)).rejects.toThrow('allow loopback access')
})

async function requestWith(
  reply: unknown,
  request: ExecutionRequest = describe
) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(reply))
  )
  return remoteBackend(endpoint, 'test-token').exchange(request)
}

it.each([
  null,
  {
    ...describe,
    result: {
      __backend: {
        id: 'a',
        configuration_digest: '',
        registry_digest: '',
        operations: [],
      },
    },
  },
  { ...describe, error: {} },
  {
    version: 1,
    operation: 'submit',
    error: { code: 'failed', message: 'wrong operation' },
  },
])(
  'rejects invalid or unrelated HTTP replies before switching backends',
  async (reply) => {
    await expect(requestWith(reply)).rejects.toThrow(
      /invalid execution response|different operation/i
    )
  }
)

it('rejects a valid status for a different run', async () => {
  const request = { version: 1, operation: 'status', run_id } as const
  const result = {
    run_id: 'run-' + '2'.repeat(32),
    state: 'running',
    revision: 1,
    nodes: {},
  }
  await expect(
    requestWith({ version: 1, operation: 'status', result }, request)
  ).rejects.toThrow(/different run/i)
})

it('keeps the HTTP token out of the URL and body and refuses redirects', async () => {
  const reply = { version: 1, error: { code: 'busy', message: 'Try again' } }
  await expect(requestWith(reply)).resolves.toEqual(reply)
  expect(fetch).toHaveBeenCalledWith(
    endpoint,
    expect.objectContaining({
      body: JSON.stringify(describe),
      headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    })
  )
})
