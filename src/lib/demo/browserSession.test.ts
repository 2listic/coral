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

it('rejects invalid graphs before discovery and keeps active runs', async () => {
  const demo = browserMock('starter')
  const profiles: unknown[] = []
  await workflowService.useBrowserBackend(async (request, profile) => {
    if (profile) profiles.push(profile)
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
  expect(profiles).toEqual([])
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
  const { remoteBackend } = await import('./browserTransport')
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
      const { exchange } = remoteBackend(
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
      ).rejects.toThrow('Could not reach Remote HTTPS backend')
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

it('round trips a user-supplied program through a backend directory without configure', async () => {
  const demo = browserMock('starter')
  const reply = await demo.exchange(describe)
  if (!('result' in reply) || reply.operation !== 'describe')
    throw new Error('Missing fixture')
  const header = reply.result.__backend
  header.id = 'orchestrator'
  header.workflow_configuration = true
  header.configuration_digest = ''
  const profile = {
    backend: { id: header.id },
    configuration: {
      Executables: {
        NewTool: {
          binary: {
            value: '/opt/new/tool',
            default_value: '/opt/new/tool',
            pattern: '[Anything]',
            pattern_description: '[Anything]',
            documentation: '',
          },
        },
      },
    },
  }
  const revision = 'sha256:' + '3'.repeat(64)
  const name = 'example.json'
  await workflowService.useBrowserBackend(async (request) => {
    if (request.operation === 'read_workflow')
      return {
        version: 1,
        operation: 'read_workflow',
        result: {
          name,
          revision,
          network: { ...demo.example, backend_configuration: profile },
        },
      }
    if (request.operation === 'write_workflow') {
      expect(request.network).toMatchObject({ backend_configuration: profile })
      expect(request.expected_revision).toBe(revision)
      return {
        version: 1,
        operation: 'write_workflow',
        result: { name, revision },
      }
    }
    return reply
  })
  const { network, source } = await workflowService.readWorkflow(
    'work',
    '',
    name
  )
  expect(
    workflowService.saveBrowserDocument(network, true).backend_configuration
  ).toEqual(profile)
  expect(
    workflowService.saveBrowserDocument(network, false).backend_configuration
  ).toBeUndefined()
  expect(workflowService.inspectingWorkflow).toBe(true)
  const activated = await workflowService.openBrowserDocument(
    workflowService.saveBrowserDocument(network, true)
  )
  expect(workflowService.inspectingWorkflow).toBe(false)
  await workflowService.writeWorkflow(
    'work',
    '',
    name,
    activated,
    source.revision
  )
})

it('isolates offline inspection and keeps the document after failed activation', async () => {
  const demo = browserMock('starter')
  const transport = vi.fn(demo.exchange)
  await workflowService.useBrowserBackend(transport)
  const document = {
    ...demo.example,
    backend_configuration: {
      backend: { id: 'orchestrator' },
      configuration: { Executables: {} },
    },
  }
  const network = await workflowService.openBrowserDocument(
    document,
    undefined,
    undefined,
    'import'
  )
  expect(workflowService.operations).toEqual([])
  expect(workflowService.getConfiguration()).toBeUndefined()
  await expect(workflowService.desktopExchange(describe)).rejects.toThrow(
    /Activate/
  )
  await expect(workflowService.refreshRegistry()).rejects.toThrow(/Activate/)
  await expect(workflowService.openBrowserDocument(document)).rejects.toThrow(
    /support workflow profiles/
  )
  expect(workflowService.inspectingWorkflow).toBe(true)
  expect(
    workflowService.saveBrowserDocument(network, true).backend_configuration
  ).toEqual(document.backend_configuration)
  expect(transport).toHaveBeenCalledTimes(1)
})
