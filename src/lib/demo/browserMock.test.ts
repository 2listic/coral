import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SavedWorkflow } from '../types/executionService'
import { browserMock } from './browserMock'
import type { BrowserMockExample } from './browserMockExamples'

async function fixture(name: BrowserMockExample) {
  const { exchange, example } = browserMock(name)
  const registry = await exchange({ version: 1, operation: 'describe' })
  if (!('result' in registry) || registry.operation !== 'describe')
    throw new Error('Expected the demo registry')
  const { configuration_digest, registry_digest } = registry.result.__backend
  const validate = (network: SavedWorkflow) =>
    exchange({
      version: 1,
      operation: 'validate',
      network,
      configuration_digest,
      registry_digest,
    })
  const submit = (network: SavedWorkflow) =>
    exchange({
      version: 1,
      operation: 'submit',
      network,
      configuration_digest,
      registry_digest,
    })
  return {
    exchange,
    registry: registry.result,
    validate,
    submit,
    document: structuredClone(example),
  }
}

afterEach(() => vi.useRealTimers())

describe('browser demo workflows', () => {
  it('runs the starter and completes the analysis subnetwork in dependency order', async () => {
    vi.useFakeTimers()
    const starter = await fixture('starter')
    expect(await starter.submit(starter.document)).toMatchObject({
      result: { state: 'queued' },
    })
    const { exchange, validate, submit, document } = await fixture('sampling')
    expect(await validate(document)).toMatchObject({ result: { valid: true } })
    const run = await submit(document)
    if (!('result' in run) || run.operation !== 'submit')
      throw new Error(JSON.stringify(run))
    const status = () =>
      exchange({ version: 1, operation: 'status', run_id: run.result.run_id })
    vi.advanceTimersByTime(600)
    expect(await status()).toMatchObject({
      result: {
        state: 'running',
        nodes: { '0': { state: 'running' }, '3_0': { state: 'queued' } },
      },
    })
    vi.advanceTimersByTime(600)
    expect(await status()).toMatchObject({
      result: {
        nodes: { '3_0': { state: 'running' }, '3_1': { state: 'queued' } },
      },
    })
    vi.advanceTimersByTime(2600)
    expect(await status()).toMatchObject({
      result: {
        state: 'succeeded',
        nodes: { '3_1': { state: 'succeeded', node_path: ['3', '1'] } },
      },
    })
  })

  it('rejects a disconnected input, an incompatible connection, and a cycle', async () => {
    const { validate, submit, document } = await fixture('sampling')
    delete document.workflow.edges['1']
    await expect(validate(document)).resolves.toMatchObject({
      error: {
        message: expect.stringMatching(/Missing required input.*samples/),
      },
    })
    document.workflow.edges['1'] = {
      source: { node: '1', port: 'self' },
      target: { node: '3', port: 'samples' },
    }
    await expect(submit(document)).resolves.toMatchObject({
      error: { message: expect.stringMatching(/type mismatch/i) },
    })
    const cyclic = (await fixture('sampling')).document
    const group = cyclic.workflow.nodes['3'] as {
      inputs: Record<string, unknown>
    }
    // A type-correct feedback loop through the filter.
    const child = cyclic.workflow.nodes['3'] as {
      workflow: SavedWorkflow['workflow']
    }
    delete cyclic.workflow.edges['1']
    delete group.inputs.samples
    child.workflow.edges['2'] = {
      source: { node: '0', port: 'samples' },
      target: { node: '0', port: 'samples' },
    }
    await expect(validate(cyclic)).resolves.toMatchObject({
      error: { message: expect.stringMatching(/cycle/) },
    })
  })

  it('validates the native ImmersX port mapping and provides no execution operation', async () => {
    const { registry, validate, submit, document } = await fixture('immersx')
    expect(registry.__backend.operations).toEqual(['describe', 'validate'])
    expect(Object.keys(document.workflow.nodes)).toHaveLength(11)
    expect(Object.keys(document.workflow.edges)).toHaveLength(10)
    await expect(validate(document)).resolves.toMatchObject({
      result: { valid: true },
    })
    await expect(submit(document)).resolves.toMatchObject({
      error: { code: 'unsupported_operation' },
    })
    delete document.workflow.edges['2']
    await expect(validate(document)).resolves.toMatchObject({
      error: {
        message: expect.stringMatching(
          /Missing required input.*parameter_file/
        ),
      },
    })
  })
})
