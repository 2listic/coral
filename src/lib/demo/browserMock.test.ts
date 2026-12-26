import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { canvasRegistry } from '../../../protocol/registry.mjs'
import {
  flattenGroups,
  openWorkflow,
  saveWorkflow,
} from '../../../protocol/workflow.mjs'
import { dashboardInputControls } from '../dashboard/layout'
import { dashboardPortCatalog } from '../dashboard/catalog'
import { dashboardKey, parseDashboards } from '../dashboard/model'
import { resolveConnectionAndCompatibleNodes } from '../graph/canvasNodeUtils'
import { validateGraphData } from '../graph/graphParser'
import { protocolErrors } from '../testing/protocolSchemas'
import type { SavedWorkflow } from '../types/executionService'
import type { StandardNodeDefinition } from '../types/nodeTypes'
import { browserMock } from './browserMock'
import type { BrowserMockExample } from './browserMockLabels'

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
  it.each(['starter', 'sampling', 'immersx'] as const)(
    'ships a schema-valid %s workflow with saved port signatures',
    (example) => {
      expect(
        protocolErrors('workflow-v1', browserMock(example).example)
      ).toEqual([])
    }
  )

  it.each([
    ['demo::Count', 'count', 'int', 5],
    ['demo::Mean', 'mean', 'double', 0.5],
  ] as const)(
    'connects %s to a new scalar on drop and reports its runtime value',
    async (type, port, scalar, expected) => {
      vi.useFakeTimers()
      const { registry, document, validate, submit, exchange } =
        await fixture('sampling')
      const definitions = canvasRegistry(registry)
      const task = definitions[type] as StandardNodeDefinition
      const resolved = resolveConnectionAndCompatibleNodes(
        { nodeId: '1', handleId: port, handleType: 'source' },
        { id: '1', position: { x: 0, y: 0 }, data: task },
        [definitions.int, definitions.double] as StandardNodeDefinition[]
      )
      expect(resolved?.compatibleOptions).toMatchObject([
        { nodeDefinition: { type: scalar }, handleId: 'value' },
      ])
      const target = resolved!.compatibleOptions[0]
      document.workflow = {
        nodes: {
          '0': { kind: 'registered', type: 'demo::Sample' },
          '1': { kind: 'registered', type },
          '2': {
            kind: 'registered',
            type: target.nodeDefinition.type,
            value: '9',
          },
        },
        edges: {
          '0': {
            source: { node: '0', port: 'samples' },
            target: { node: '1', port: 'samples' },
          },
          '1': {
            source: { node: '1', port },
            target: { node: '2', port: target.handleId },
          },
        },
      }
      delete document.extensions
      expect(await validate(document)).toMatchObject({
        result: { valid: true },
      })
      const run = await submit(document)
      if (!('result' in run) || run.operation !== 'submit')
        throw new Error(JSON.stringify(run))
      vi.advanceTimersByTime(6000)
      expect(
        await exchange({
          version: 1,
          operation: 'status',
          run_id: run.result.run_id,
        })
      ).toMatchObject({
        result: {
          state: 'succeeded',
          nodes: {
            '1': { port_values: { [port]: expected } },
            '2': { input_value: expected, port_values: { result: expected } },
          },
        },
      })
    }
  )

  it('runs Generate samples as one node with a double mean and integer count', async () => {
    vi.useFakeTimers()
    const { registry, document, submit, exchange } = await fixture('starter')
    const { nodes, edges } = document.workflow
    expect(Object.keys(nodes)).toEqual(['0'])
    expect(edges).toEqual({})
    expect(nodes['0']).toMatchObject({
      name: 'Generate samples',
      type: 'demo::SampleStatistics',
    })
    const dashboard = parseDashboards(document.extensions?.[dashboardKey])
    expect(
      dashboard?.views.samples.panels[0].items.map(({ kind }) => kind)
    ).toEqual(['run_controls', 'run_status'])
    expect(registry['demo::SampleStatistics']).toHaveProperty('outputs', {
      mean: { name: 'Sample mean', type: 'double', runtime_value: true },
      count: { name: 'Sample count', type: 'int', runtime_value: true },
    })
    const run = await submit(document)
    if (!('result' in run) || run.operation !== 'submit')
      throw new Error(JSON.stringify(run))
    vi.advanceTimersByTime(1200)
    const status = await exchange({
      version: 1,
      operation: 'status',
      run_id: run.result.run_id,
    })
    expect(status).toMatchObject({
      result: {
        state: 'succeeded',
        nodes: { '0': { port_values: { mean: 0.5, count: 5 } } },
      },
    })
  })

  it('completes the analysis subnetwork in dependency order', async () => {
    vi.useFakeTimers()
    const { exchange, validate, submit, document } = await fixture('sampling')
    expect(await validate(document)).toMatchObject({ result: { valid: true } })
    const run = await submit(document)
    if (!('result' in run) || run.operation !== 'submit')
      throw new Error(JSON.stringify(run))
    expect(run.result.nodes['3']).toMatchObject({
      state: 'queued',
      node_path: ['3'],
    })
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
        nodes: {
          '3': { state: 'running' },
          '3_0': { state: 'running' },
          '3_1': { state: 'queued' },
        },
      },
    })
    vi.advanceTimersByTime(2600)
    const completed = await status()
    expect(completed).toMatchObject({
      result: {
        state: 'succeeded',
        nodes: {
          '3': { state: 'succeeded', node_path: ['3'] },
          '3_1': { state: 'succeeded', node_path: ['3', '1'] },
        },
      },
    })
    vi.setSystemTime(new Date(Date.now() - 60_000))
    vi.advanceTimersByTime(5000)
    expect(await status()).toEqual(completed)
  })

  it('loads a prepared dashboard with an editable input and exposed scalar results', async () => {
    const { registry, document } = await fixture('sampling')
    const definitions = canvasRegistry(registry)
    const { network } = openWorkflow(document, definitions, true)
    const dashboard = parseDashboards(network.extensions?.[dashboardKey])
    expect(dashboard?.views[dashboard.default_view].name).toBe(
      'Sample analysis'
    )

    if (!dashboard) throw new Error('Missing sample dashboard')
    expect(dashboardInputControls(dashboard)).toEqual([
      {
        id: 'threshold',
        kind: 'slider',
        label: 'Threshold',
        destination: { node_path: ['1'], configuration_path: ['value'] },
        start: 0,
        end: 1,
      },
    ])

    const ports = dashboardPortCatalog(
      network,
      (type) => definitions[type] as StandardNodeDefinition
    )
    expect(
      ports.flatMap(({ inputs }) => inputs.map(({ label }) => label))
    ).toContain('Threshold · value')
    expect(
      ports.flatMap(({ outputs }) => outputs.map(({ label }) => label))
    ).toEqual([
      'Raw mean · result',
      'Filtered mean · result',
      'Sample count · result',
    ])
  })

  it('serves the prepared map and profile only for a completed scan', async () => {
    vi.useFakeTimers()
    const { exchange, submit, document } = await fixture('sampling')
    const run = await submit(document)
    if (!('result' in run) || run.operation !== 'submit')
      throw new Error(JSON.stringify(run))
    const { run_id } = run.result
    const list = () => exchange({ version: 1, operation: 'outputs', run_id })
    const map = {
      version: 1,
      operation: 'artifact',
      run_id,
      node_path: ['5'] as string[],
      name: 'map.png',
      offset: 0,
    } as const
    expect(await list()).toMatchObject({ result: { outputs: {} } })
    expect(await exchange(map)).toHaveProperty(
      'error.code',
      'artifact_not_found'
    )
    vi.advanceTimersByTime(1200)
    expect(await list()).toMatchObject({
      result: {
        node_paths: { '5': ['5'] },
        outputs: {
          '5': [
            { name: 'profile.csv', media_type: 'text/csv' },
            { name: 'map.png', media_type: 'image/png' },
          ],
        },
      },
    })
    expect(await exchange(map)).toMatchObject({
      result: {
        data: expect.stringMatching(/^iVBORw0KGgo/),
        next_offset: null,
      },
    })
    expect(await exchange({ ...map, node_path: ['0'] })).toHaveProperty(
      'error.code',
      'artifact_not_found'
    )
    expect(
      await exchange({ ...map, artifact_revision: 'stale' })
    ).toHaveProperty('error.code', 'artifact_changed')
    const csv = await exchange({
      version: 1,
      operation: 'artifact',
      run_id,
      qualified_id: '5',
      name: 'profile.csv',
      offset: 5,
    })
    if (!('result' in csv) || csv.operation !== 'artifact')
      throw new Error(JSON.stringify(csv))
    expect(atob(csv.result.data)).toMatch(/^mean_K,peak_K/)
  })

  it('does not substitute the scalar default for the mean of an empty sample', async () => {
    vi.useFakeTimers()
    const { exchange, submit, document } = await fixture('sampling')
    const threshold = document.workflow.nodes['1'] as {
      configuration: { value: number }
    }
    threshold.configuration.value = 1
    const run = await submit(document)
    if (!('result' in run) || run.operation !== 'submit')
      throw new Error(JSON.stringify(run))
    vi.advanceTimersByTime(6000)
    const status = await exchange({
      version: 1,
      operation: 'status',
      run_id: run.result.run_id,
    })
    if (!('result' in status) || status.operation !== 'status')
      throw new Error(JSON.stringify(status))
    expect(status.result.nodes['4_2'].port_values?.result).toBe(0)
    expect(status.result.nodes['4_1'].port_values?.result).toBeUndefined()
    expect(status.result.nodes['4_1'].port_values).not.toHaveProperty('result')
  })

  it('returns completed scalar results for the selected threshold', async () => {
    vi.useFakeTimers()
    const { exchange, submit, document } = await fixture('sampling')
    const threshold = document.workflow.nodes['1'] as {
      configuration: { value: number }
    }
    threshold.configuration.value = 0.75
    const run = await submit(document)
    if (!('result' in run) || run.operation !== 'submit')
      throw new Error(JSON.stringify(run))
    expect(run.result.nodes['4_1'].port_values).toBeUndefined()
    vi.advanceTimersByTime(3100)
    await expect(
      exchange({ version: 1, operation: 'status', run_id: run.result.run_id })
    ).resolves.toMatchObject({
      result: {
        state: 'succeeded',
        nodes: {
          '4_0': { node_path: ['4', '0'], port_values: { result: 0.5 } },
          '4_1': { node_path: ['4', '1'], port_values: { result: 0.8125 } },
          '4_2': { node_path: ['4', '2'], port_values: { result: 2 } },
        },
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
      source: { node: '1', port: 'result' },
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
    // The fingerprint comes from the native coupled_poisson_2d.json, using
    // registered operation IDs, original node IDs and directional port indices.
    expect(
      createHash('sha256')
        .update(JSON.stringify({ nodes, edges }))
        .digest('hex')
    ).toBe('6996709742d3c21d4270f140159e1603a3ad08b9abcb1607456f859cb900145c')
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
