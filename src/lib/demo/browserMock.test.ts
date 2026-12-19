import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { canvasRegistry } from '../../../protocol/registry.mjs'
import {
  flattenGroups,
  openWorkflow,
  saveWorkflow,
} from '../../../protocol/workflow.mjs'
import { validateGraphData } from '../graph/graphParser'
import type { SavedWorkflow } from '../types/executionService'
import type { StandardNodeDefinition } from '../types/nodeTypes'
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

  it('preserves the native coupled Poisson graph through seven transparent groups', async () => {
    const { registry, validate, submit, document } = await fixture('immersx')
    expect(registry.__backend.operations).toEqual(['describe', 'validate'])
    expect(Object.values(document.workflow.nodes)).toHaveLength(7)
    const definitions = canvasRegistry(registry)
    const { network: editor } = openWorkflow(document, definitions, true)
    const [, dropped] = validateGraphData(
      editor,
      (type) => definitions[type] as StandardNodeDefinition
    )
    expect(dropped).toEqual([])
    const { network, paths } = openWorkflow(
      saveWorkflow(editor, definitions),
      definitions
    )
    const flat = flattenGroups(network.workflow, definitions)
    const originalId = (id: string | number) => paths[id].at(-1)!
    const nodes = Object.entries(flat.nodes)
      .map(([id, node]) => [originalId(id), node.type])
      .sort(([a], [b]) => Number(a) - Number(b))
    const edges = Object.values(flat.edges)
      .map(({ source, source_output, target, target_input }) => [
        originalId(source),
        source_output,
        originalId(target),
        target_input,
      ])
      .sort()
    expect(nodes).toHaveLength(61)
    expect(edges).toHaveLength(81)
    // The fingerprint is from the ungrouped upstream graph after resolving its
    // compiler-specific type spellings, using original node IDs and port indices.
    expect(
      createHash('sha256')
        .update(JSON.stringify({ nodes, edges }))
        .digest('hex')
    ).toBe('c38c3068958d563e42019e626153c8e7e94e296233635f52ac6aa8dcbd724250')
    await expect(validate(document)).resolves.toMatchObject({
      result: { valid: true },
    })
    await expect(submit(document)).resolves.toMatchObject({
      error: { code: 'unsupported_operation' },
    })
  })

  it('rejects missing and mistyped connections across ImmersX subnetwork boundaries', async () => {
    const { validate, document } = await fixture('immersx')
    const missing = structuredClone(document)
    delete missing.workflow.edges['14']
    await expect(validate(missing)).resolves.toMatchObject({
      error: {
        message: expect.stringMatching(/Missing required input.*parameters/),
      },
    })
    document.workflow.edges['29'] = {
      source: { node: '1', port: 'Bulk problem' },
      target: { node: '4', port: 'Embedded problem' },
    }
    await expect(validate(document)).resolves.toMatchObject({
      error: { message: expect.stringMatching(/type mismatch/i) },
    })
  })
})
