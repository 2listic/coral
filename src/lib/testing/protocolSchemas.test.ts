import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { openWorkflow } from '../../../protocol/workflow.mjs'
import { publicRegistry } from '../../../protocol/registry.mjs'
import { protocolErrors, type ProtocolSchema } from './protocolSchemas'

const ROOT = process.cwd()

const jsonFiles = (folder: string, prefix = ''): string[] =>
  readdirSync(join(ROOT, folder))
    .filter((name) => name.startsWith(prefix) && name.endsWith('.json'))
    .map((name) => `${folder}/${name}`)

const read = (path: string): unknown =>
  JSON.parse(readFileSync(join(ROOT, path), 'utf8'))

const checkedBy =
  (schema: ProtocolSchema) =>
  (path: string): [ProtocolSchema, string] => [schema, path]

const nativeDefault = 'test_files/native-default-nodes.json'
const publishedDefault = 'src/lib/data/defaultNodes.json'

const documents: [ProtocolSchema, string][] = [
  ...jsonFiles('examples/graphs').map(checkedBy('network')),
  ...jsonFiles('examples/workflows').map(checkedBy('workflow-v1')),
  ...jsonFiles('examples/parameters').map(checkedBy('parameters')),
  ['native-registry', nativeDefault],
  ['registry', publishedDefault],
  ...jsonFiles('src/lib/data')
    .filter((file) => file !== publishedDefault)
    .map(checkedBy('native-registry')),
  ...jsonFiles('test_files', 'network-').map(checkedBy('network')),
  ...jsonFiles('test_files', 'poisson-').map(checkedBy('network')),
  ...jsonFiles('e2e/fixtures').map(checkedBy('workflow-v1')),
  ['workflow-v1', 'schemas/examples/workflow-v1.json'],
  ['dashboard-v1', 'schemas/examples/dashboard-v1.json'],
  ['workflow-v1', 'schemas/examples/portable-workflow.json'],
  ['registry', 'schemas/examples/registry.json'],
  ['registry', 'schemas/examples/registry-executables.json'],
  ['native-registry', 'schemas/examples/registry-coral-network.json'],
  ['network', 'schemas/examples/network-executables.json'],
  ['network-execution', 'schemas/examples/network-execution.json'],
  ['execution-service', 'schemas/examples/describe-reply.json'],
  ['execution-service', 'schemas/examples/configure-check.json'],
  ['execution-service', 'schemas/examples/configure-check-reply.json'],
  ['execution-service', 'schemas/examples/configure-check-problem.json'],
  ['execution-service', 'schemas/examples/discover-nodes.json'],
  ['execution-service', 'schemas/examples/import-source.json'],
  ['workflow-v1', 'schemas/examples/linked-profiles.json'],
  ['execution-service', 'schemas/examples/mesh-discovery.json'],
  ['workflow-v1', 'schemas/examples/mesh-workflow.json'],
  ['execution-service', 'schemas/examples/resolve-files.json'],
  ['execution-service', 'schemas/examples/paused-status.json'],
  ['execution-service', 'schemas/examples/output-list.json'],
]

describe('protocol schemas', () => {
  it('links a schema-checked example from each section of the contract rules', () => {
    const contract = readFileSync(
      join(ROOT, 'schemas/workflow-contract-v1.md'),
      'utf8'
    )
    const validated = documents.map(([, path]) => path)
    const sections = contract.split(/(?=^#{2,3} )/m)
    // The introduction and glossary precede the rules.
    const firstRule = sections.findIndex((section) =>
      /^## Discovery\r?\n/.test(section)
    )
    expect(firstRule).toBeGreaterThan(0)
    sections.forEach((section, index) => {
      const examples = [...section.matchAll(/\]\((examples\/[^)]+\.json)\)/g)]
      if (index >= firstRule)
        expect(examples.length, section.split('\n')[0]).toBeGreaterThan(0)
      for (const [, path] of examples)
        expect(validated).toContain(`schemas/${path}`)
    })
  })

  it('opens the mesh workflow with the checked draft and matching registry', () => {
    const example = (name: string) =>
      JSON.parse(
        readFileSync(join(ROOT, `schemas/examples/${name}.json`), 'utf8')
      )
    const { result } = example('mesh-discovery')
    const draft = example('configure-check')
    const saved = example('mesh-workflow')
    expect(draft.configuration_digest).toBe(
      result.__backend.configuration_digest
    )
    expect(saved.backend_configuration).toEqual({
      backend: { id: result.__backend.id },
      configuration: draft.configuration,
    })
    const { network } = openWorkflow(saved, result)
    expect(network.workflow.nodes[0]).toMatchObject({
      configuration: { Mode: { value: 'pilot' } },
      run_when: { path: ['Mode'], equals: 'pilot' },
    })
  })

  it('resolves both example profiles to the intended sibling groups', () => {
    const { workflow, extensions } = JSON.parse(
      readFileSync(join(ROOT, 'schemas/examples/linked-profiles.json'), 'utf8')
    )
    const paths = Object.values<{ id: string; kind: string }>(workflow.nodes)
      .filter((node) => node.kind === 'group')
      .map((node) => [node.id])
    const profiles = extensions.linked_workflow_profiles
    expect(
      profiles.map((profile: { node_path: string[] }) => profile.node_path)
    ).toEqual(paths)
    expect(
      profiles[0].document.configuration.Mesh['Initial refinement'].value
    ).toBe('1')
    expect(
      profiles[1].document.configuration.Mesh['Initial refinement'].value
    ).toBe('3')
  })

  it('ships the public registry generated from the native CORAL fixture', () => {
    const native = read(nativeDefault) as Record<string, unknown>
    const registry = read(publishedDefault)
    expect(registry).toEqual(
      publicRegistry({
        ...native,
        __backend: { id: 'coral', type_matching: 'coral-cpp' },
      })
    )
    expect(registry).toMatchObject({
      'Triangulation<2>::refine_global': {
        outputs: { triangulation: { passthrough_input: 'triangulation' } },
      },
      'PoissonSolver<1, 1>': {
        outputs: { result: { type: 'PoissonSolver<1, 1>' } },
      },
      int: { inputs: { value: { configuration_path: ['value'] } } },
    })
  })

  it('keeps the canvas tutorial signatures aligned with bundled discovery', () => {
    const { registries, workflow } = JSON.parse(
      readFileSync(join(ROOT, 'e2e/fixtures/two-nodes-no-edges.json'), 'utf8')
    )
    const registry = read(publishedDefault) as Record<
      string,
      { inputs: unknown; outputs: unknown }
    >
    for (const { type } of Object.values<{ type: string }>(workflow.nodes)) {
      const { inputs, outputs } = registry[type]
      expect(registries.root[type]).toEqual({ inputs, outputs })
    }
  })

  it('distinguishes a configuration check from an update', () => {
    const request = {
      version: 1,
      operation: 'configure',
      configuration_digest: 'sha256:' + '0'.repeat(64),
      configuration: {},
    }
    const check = { ...request, validate_only: true }
    const reply = (valid: boolean, problems: object[]) => ({
      version: 1,
      operation: 'configure',
      result: { valid, problems },
    })
    const problem = { path: ['Hosts', 'local'], message: 'Invalid host.' }
    for (const document of [
      request,
      check,
      reply(true, []),
      reply(false, [problem]),
    ]) {
      expect(protocolErrors('execution-service', document)).toEqual([])
    }
    for (const document of [
      { ...request, validate_only: false },
      { ...request, network: {} },
      { version: 1, operation: 'describe', validate_only: true },
      reply(true, [problem]),
      reply(false, []),
      reply(false, [{ ...problem, path: 'Hosts' }]),
    ]) {
      expect(protocolErrors('execution-service', document)).not.toEqual([])
    }
  })

  it.each(documents)('%s accepts %s', (schema, path) => {
    expect(protocolErrors(schema, read(path))).toEqual([])
  })

  it('requires a producer path for images and selected CSV columns for plots', () => {
    const source = { node_path: ['group', 'solver'], name: 'preview.png' }
    const dashboard = (item: object) => ({
      version: 1,
      default_view: 'monitor',
      views: {
        monitor: { name: 'Monitor', panels: [{ id: 'output', items: [item] }] },
      },
    })
    for (const item of [
      { id: 'preview', kind: 'image', source: { ...source, node_path: [] } },
      { id: 'preview', kind: 'image', source, update_interval: 1000 },
      { id: 'plot', kind: 'csv_plot', source, x_column: 'time', y_columns: [] },
    ])
      expect(
        protocolErrors('dashboard-v1', dashboard(item)).length
      ).toBeGreaterThan(0)
  })

  it('reserves extensions and accepts portable editors without native patterns', () => {
    const node = { inputs: {}, outputs: {} }
    expect(
      protocolErrors('registry', {
        opaque: { ...node, supports_run_whem: true },
      }).length
    ).toBeGreaterThan(0)
    expect(
      protocolErrors('registry', {
        opaque: { ...node, extensions: { team: { tag: true } } },
      })
    ).toEqual([])
    expect(
      protocolErrors('parameters', {
        count: {
          value: '3',
          default_value: '1',
          documentation: '',
          editor: { kind: 'integer', minimum: 1, port_type: 'n particles' },
        },
      })
    ).toEqual([])
  })

  it('validates requests, replies and progress through the public service schema', () => {
    const valid = [
      { version: 1, operation: 'describe' },
      {
        version: 1,
        error: { code: 'invalid_request', message: 'Missing operation' },
      },
      {
        version: 1,
        backend: { id: 'demo' },
        completed: 0,
        total: 1,
        nodes: {},
      },
    ]
    for (const message of valid)
      expect(protocolErrors('execution-service', message)).toEqual([])
    for (const message of [
      null,
      {},
      { operation: 'describe' },
      { ...valid[0], unexpected: true },
    ]) {
      expect(
        protocolErrors('execution-service', message).length
      ).toBeGreaterThan(0)
    }
  })

  it('binds a partial offer to a graph operation and artifact continuations to a revision', () => {
    const errors = (message: object) =>
      protocolErrors('execution-service', { version: 1, ...message })
    const diagnostic = {
      code: 'partial_execution_available',
      message: 'Remote solver is unavailable',
      partial: { token: 'offer', unavailable: [['solver']] },
    }
    expect(errors({ operation: 'submit', error: diagnostic })).toEqual([])
    expect(errors({ operation: 'validate', error: diagnostic })).toEqual([])
    expect(errors({ operation: 'status', error: diagnostic })).not.toEqual([])
    expect(
      errors({
        operation: 'submit',
        error: { ...diagnostic, partial: { token: 'offer', unavailable: [] } },
      })
    ).not.toEqual([])
    const chunk = {
      operation: 'artifact',
      run_id: 'run-' + '0'.repeat(32),
      name: 'mesh',
      node_path: ['producer'],
    }
    expect(errors({ ...chunk, offset: 0 })).toEqual([])
    expect(errors({ ...chunk, offset: 10 })).not.toEqual([])
    expect(
      errors({ ...chunk, offset: 10, artifact_revision: 'first' })
    ).toEqual([])
  })

  it('requires a usable service header on discovery replies', () => {
    const digest = 'sha256:' + '0'.repeat(64)
    const header = {
      id: 'catalogue',
      operations: ['describe'],
      registry_digest: digest,
      configuration_digest: '',
    }
    const errors = (result: unknown) =>
      protocolErrors('execution-service', {
        version: 1,
        operation: 'describe',
        result,
      })

    expect(errors({ __backend: header })).toEqual([])
    expect(
      errors({
        __backend: { ...header, operations: ['describe', 'future_operation'] },
      })
    ).toEqual([])
    for (const result of [
      {},
      { __backend: { id: 'catalogue' } },
      { __backend: { ...header, operations: ['', 'describe'] } },
      { __backend: { ...header, operations: ['status'] } },
      { __backend: { ...header, configuration_digest: digest } },
      { __backend: { ...header, configuration: {} } },
      { __backend: { ...header, configuration_file: true } },
      { __backend: { ...header, operations: ['describe', 'submit'] } },
      {
        __backend: {
          ...header,
          operations: ['describe', 'configure'],
          configuration_digest: digest,
        },
      },
    ])
      expect(errors(result).length).toBeGreaterThan(0)
    expect(
      errors({
        __backend: {
          ...header,
          operations: ['describe', 'configure'],
          configuration_digest: digest,
          configuration: {},
          configuration_file: true,
        },
      })
    ).toEqual([])
    expect(
      protocolErrors('registry', { __backend: { id: 'child', plugin: 'demo' } })
    ).toEqual([])
  })

  it('allows configuration ports only when the node has a configuration template', () => {
    const node = { inputs: {}, outputs: {} }
    expect(
      protocolErrors('registry', {
        demo: { ...node, configuration_exposable: true },
      }).length
    ).toBeGreaterThan(0)
    expect(
      protocolErrors('registry', {
        demo: { ...node, configuration: {}, configuration_exposable: true },
      })
    ).toEqual([])
  })

  it('requires a usable target for each editor capability', () => {
    const node = { inputs: {}, outputs: {} }
    const check = (fields: object) =>
      protocolErrors('registry', { stage: { ...node, ...fields } })
    expect(check({ supports_run_when: false })).toEqual([])
    expect(check({ supports_run_when: true })).not.toEqual([])
    expect(check({ supports_run_when: true, configuration: {} })).toEqual([])
    const child = { node_type: 'network', workflow_inputs: true }
    expect(check({ ...child, value: {} })).not.toEqual([])
    expect(check({ ...child, value: { registry: {} } })).toEqual([])
  })

  it('accepts only reusable log cursors or an explicit end of page stream', () => {
    const check = (next_cursor: string | null) =>
      protocolErrors('execution-service', {
        version: 1,
        operation: 'logs',
        result: { run_id: 'run-' + '0'.repeat(32), logs: {}, next_cursor },
      })
    expect(check(null)).toEqual([])
    expect(check('opaque')).toEqual([])
    expect(check('')).not.toEqual([])
  })

  it('publishes selection domains on named ports and rejects positional registries', () => {
    const port = { name: 'Solver', type: 'selection', choices: ['CG', 'GMRES'] }
    const node = {
      value: 'CG',
      selection_source: true,
      inputs: {},
      outputs: { result: port },
    }
    expect(protocolErrors('registry', { choose: node })).toEqual([])
    for (const invalid of [
      { ...node, type: 'choose' },
      { ...node, arguments: [] },
      { ...node, inputs: [] },
      { ...node, outputs: {} },
      { ...node, outputs: { result: { ...port, choices: [] } } },
      { ...node, outputs: { result: { ...port, choices: ['CG', 'CG'] } } },
    ])
      expect(
        protocolErrors('registry', { choose: invalid }).length
      ).toBeGreaterThan(0)
  })

  it('rejects a saved network in the execution form', () => {
    const graph = read('examples/graphs/immersx-poisson-2d-parameter-file.json')

    expect(protocolErrors('network', graph)).toEqual([])
    expect(protocolErrors('network-execution', graph)).not.toEqual([])
  })
})
