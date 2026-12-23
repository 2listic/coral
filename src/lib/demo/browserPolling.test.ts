import { afterEach, expect, it, vi } from 'vitest'
import { workflowService } from '../stores/workflowService.svelte'
import { browserMock } from './browserMock'
import { BrowserHttpError } from './browserTransport'
import type { ExecutionRequest } from '../types/executionService'

let stop: (() => void) | undefined
afterEach(() => {
  stop?.()
  workflowService.adoptBackend(null, true)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function watch(onStatus: (id: string) => Promise<void>) {
  vi.useFakeTimers()
  vi.stubGlobal('window', globalThis)
  stop = await workflowService.initialize()
  const demo = browserMock('starter')
  await workflowService.useBrowserBackend(async (request: ExecutionRequest) => {
    if (request.operation === 'status') await onStatus(request.run_id)
    return demo.exchange(request)
  })
  const network = workflowService.openDocument(demo.example)
  return async () => {
    const reply = await workflowService.desktopExchange({
      version: 1,
      operation: 'submit',
      network: workflowService.saveDocument(network),
      configuration_digest: '',
      registry_digest: 'sha256:' + '1'.repeat(64),
    })
    if (!('result' in reply) || reply.operation !== 'submit')
      throw new Error('Missing fixture')
    return reply.result.run_id
  }
}

it('backs off after transient errors and observes completion without manual refresh', async () => {
  let count = 0
  const submit = await watch(async () => {
    if (++count === 1) throw new TypeError('Network down')
    if (count === 2) throw new BrowserHttpError(503)
  })
  const id = await submit()
  await vi.advanceTimersByTimeAsync(6000)
  expect(count).toBe(2)
  expect(workflowService.isRunPending(id)).toBe(true)
  await vi.advanceTimersByTimeAsync(60000)
  expect(count).toBe(3)
  expect(workflowService.getRun(id)?.state).toBe('succeeded')
})

it('allows other jobs to finish while a request is stalled', async () => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  let stalled: string
  let blocked = 0
  const submit = await watch(async (id) => {
    if (id === stalled) {
      blocked++
      await gate
    }
  })
  stalled = await submit()
  const other = await submit()
  await vi.advanceTimersByTimeAsync(20000)
  expect(workflowService.getRun(other)?.state).toBe('succeeded')
  expect(blocked).toBe(1)
  release()
  await vi.advanceTimersByTimeAsync(1)
})

it('does not automatically retry rejected credentials', async () => {
  let count = 0
  const submit = await watch(async () => {
    if (++count === 1) throw new BrowserHttpError(401)
  })
  const id = await submit()
  await vi.advanceTimersByTimeAsync(60000)
  expect(count).toBe(1)
  expect(workflowService.isRunPending(id)).toBe(false)
  await workflowService.refreshRuns()
  expect(workflowService.getRun(id)?.state).toBe('succeeded')
})
