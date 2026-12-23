import { afterEach, expect, it, vi } from 'vitest'
import { workflowService } from '../stores/workflowService.svelte'
import { browserMock } from './browserMock'
import type { ExecutionReply } from '../types/executionService'

afterEach(() => {
  workflowService.adoptBackend(null, true)
  vi.unstubAllGlobals()
})

function pendingReply() {
  let finish!: (value: ExecutionReply) => void
  const promise = new Promise<ExecutionReply>((resolve) => (finish = resolve))
  return { promise, finish }
}

const describe = { version: 1, operation: 'describe' } as const

it('does not replace a newer selection when discovery finishes out of order', async () => {
  const slow = pendingReply()
  const first = workflowService.useBrowserBackend(() => slow.promise)
  await workflowService.useBrowserBackend(browserMock('immersx').exchange)
  slow.finish(await browserMock('sampling').exchange(describe))
  await expect(first).rejects.toThrow(/changed/)
  expect(workflowService.operations).toEqual(['describe', 'validate'])
})

it('rejects a dashboard draft from the previous connection with identical digests', async () => {
  const demo = browserMock('starter')
  await workflowService.useBrowserBackend(demo.exchange)
  const network = workflowService.openDocument(demo.example)
  const prepared = await workflowService.prepareDashboardRun(network)
  const next = vi.fn(browserMock('starter').exchange)
  await workflowService.useBrowserBackend(next)
  await expect(workflowService.validateDashboardRun(prepared)).rejects.toThrow(
    /changed/
  )
  expect(next).toHaveBeenCalledTimes(1)
})

it('ignores a late MCP reply after switching to another service', async () => {
  const slow = pendingReply()
  const demo = browserMock('starter')
  await workflowService.useBrowserBackend((request) =>
    request.operation === 'describe' ? demo.exchange(request) : slow.promise
  )
  const run_id = 'run-' + 'b'.repeat(32)
  const status = workflowService.desktopExchange({
    version: 1,
    operation: 'status',
    run_id,
  })
  await workflowService.useBrowserBackend(browserMock('immersx').exchange)
  slow.finish({
    version: 1,
    operation: 'status',
    result: { run_id, revision: 1, state: 'running', nodes: {} },
  })
  await expect(status).rejects.toThrow(/changed/)
  expect(workflowService.runs).toEqual([])
})

it('does not send an embedded profile to a different backend', async () => {
  const demo = browserMock('starter')
  const response = await demo.exchange(describe)
  if (!('result' in response) || response.operation !== 'describe')
    throw new Error('Missing fixture')
  response.result.__backend.workflow_configuration = true
  const exchange = vi.fn(async () => response)
  await workflowService.useBrowserBackend(exchange)
  await expect(
    workflowService.openBrowserDocument({
      ...demo.example,
      backend_configuration: {
        backend: { id: 'different' },
        configuration: {},
      },
    })
  ).rejects.toThrow(/Settings target/)
  expect(exchange).toHaveBeenCalledTimes(1)
})

it('keeps the active runs if a workflow cannot be decoded after profile discovery', async () => {
  const demo = browserMock('starter')
  await workflowService.useBrowserBackend(async (request, profile) => {
    const reply = await demo.exchange(request)
    if ('result' in reply && reply.operation === 'describe') {
      reply.result.__backend.workflow_configuration = true
      if (profile)
        reply.result.__backend.configuration_digest = 'sha256:' + '2'.repeat(64)
    }
    return reply
  })
  const network = workflowService.openDocument(demo.example)
  const run = await workflowService.desktopExchange({
    version: 1,
    operation: 'submit',
    network: workflowService.saveDocument(network),
    configuration_digest: '',
    registry_digest: 'sha256:' + '1'.repeat(64),
  })
  if (!('result' in run) || run.operation !== 'submit')
    throw new Error('Missing fixture')
  await expect(
    workflowService.openBrowserDocument({
      ...demo.example,
      backend_configuration: {
        backend: { id: 'browser-demo' },
        configuration: {},
      },
      workflow: {
        nodes: {},
        edges: {
          '1': {
            source: { node: '0', port: 'missing' },
            target: { node: '1', port: 'missing' },
          },
        },
      },
    })
  ).rejects.toThrow()
  expect(workflowService.getRun(run.result.run_id)).toMatchObject({
    state: 'queued',
  })
})

it('rejects a slow profile import when a newer plain document has opened', async () => {
  const demo = browserMock('starter')
  const slow = pendingReply()
  const reply = await demo.exchange(describe)
  if (!('result' in reply) || reply.operation !== 'describe')
    throw new Error('Missing fixture')
  reply.result.__backend.workflow_configuration = true
  await workflowService.useBrowserBackend(async (_, profile) =>
    profile ? slow.promise : reply
  )
  const first = workflowService.openBrowserDocument({
    ...demo.example,
    backend_configuration: {
      backend: { id: 'browser-demo' },
      configuration: {},
    },
  })
  const second = await workflowService.openBrowserDocument(demo.example)
  slow.finish(reply)
  await expect(first).rejects.toThrow(/workflow changed/)
  expect(
    workflowService.saveBrowserDocument(second, true).backend_configuration
  ).toBeUndefined()
})

it('rejects an old file read even when the profile needs no discovery', async () => {
  const demo = browserMock('starter')
  await workflowService.useBrowserBackend(demo.exchange)
  const attempt = workflowService.beginBrowserImport()
  await workflowService.openBrowserDocument(demo.example)
  await expect(
    workflowService.openBrowserDocument(demo.example, attempt)
  ).rejects.toThrow(/workflow changed/)
})

it('retries an uncertain submission only on the same HTTP endpoint', async () => {
  const { remotePython } = await import('./browserTransport')
  const storage = new Map<string, string>()
  const demo = browserMock('starter')
  const calls: { request_key: string; accept_partial?: string }[] = []
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  })
  vi.stubGlobal('fetch', async (_url: string, options: RequestInit) => {
    const req = JSON.parse(String(options.body))
    if (req.operation === 'submit') {
      calls.push(req)
      throw new TypeError('Connection lost')
    }
    return Response.json(await demo.exchange(req))
  })
  try {
    for (const host of ['a', 'b', 'a']) {
      const { exchange } = remotePython(
        'https://' + host + '.example/exchange',
        'test-' + calls.length
      )
      await workflowService.useBrowserBackend(exchange)
      const run = await workflowService.prepareDashboardRun(
        workflowService.openDocument(demo.example)
      )
      await expect(
        workflowService.submitDashboardRun(
          run,
          calls.length ? undefined : 'offer'
        )
      ).rejects.toThrow('Connection lost')
    }
    expect(calls[1].accept_partial).toBeUndefined()
    expect(calls[1].request_key).not.toBe(calls[0].request_key)
    expect(calls[2]).toMatchObject({
      request_key: calls[0].request_key,
      accept_partial: 'offer',
    })
  } finally {
    vi.unstubAllGlobals()
  }
})

it('keeps the previous runs and profile if exporting the proposed configuration fails', async () => {
  const demo = browserMock('starter')
  await workflowService.useBrowserBackend(async (request, profile) => {
    const reply = await demo.exchange(request)
    if ('result' in reply && reply.operation === 'describe') {
      reply.result.__backend.workflow_configuration = true
      if (profile)
        reply.result.__backend.configuration_digest = 'sha256:' + '2'.repeat(64)
    }
    return reply
  })
  const network = workflowService.openDocument(demo.example)
  const run = await workflowService.desktopExchange({
    version: 1,
    operation: 'submit',
    network: workflowService.saveDocument(network),
    configuration_digest: '',
    registry_digest: 'sha256:' + '1'.repeat(64),
  })
  if (!('result' in run) || run.operation !== 'submit')
    throw new Error('Missing fixture')
  const settings = { configuration: {}, digest: '' }
  const writer = {
    write: vi.fn(async (_blob: Blob) => {}),
    close: vi
      .fn(async () => {})
      .mockRejectedValueOnce(new Error('Download failed')),
    abort: vi.fn(async () => {}),
  }
  const picker = vi.fn(async () => ({ createWritable: async () => writer }))
  vi.stubGlobal('window', { showSaveFilePicker: picker })
  const save = () =>
    workflowService.saveBrowserProfile(network, settings, 'test.json')
  picker.mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'))
  await expect(save()).resolves.toBe(false)
  expect(workflowService.getRun(run.result.run_id)).toBeDefined()
  await expect(save()).rejects.toThrow('Download failed')
  expect(writer.abort).toHaveBeenCalledOnce()
  expect(workflowService.getRun(run.result.run_id)).toBeDefined()
  expect(
    workflowService.saveBrowserDocument(network, true).backend_configuration
  ).toBeUndefined()
  await expect(save()).resolves.toBe(true)
  expect(
    JSON.parse(await writer.write.mock.calls[1][0].text()).backend_configuration
  ).toMatchObject({ configuration: {} })
  expect(workflowService.getRun(run.result.run_id)).toBeUndefined()
})
