const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { basename, delimiter } = require('node:path')
const test = require('node:test')
const { publicRegistry } = require('../../protocol/registry.mjs')
const {
  editorDefinitions,
  editorSource,
  openWorkflow,
  saveWorkflow,
} = require('../../protocol/workflow.mjs')
const { fixture, read, revision, validates, write } = require('./client.cjs')

const coral = require('../../src/lib/data/defaultNodes.json')
const immersx =
  require('../../src/lib/demo/immersxCoupledPoisson.json').registry

const ports = (side) =>
  Object.fromEntries(Object.entries(side).map(([id, p]) => [id, p.type]))

// Native dumps are optional. Exercise the same public signatures used by
// the offline editor, keeping the complete local dumps outside the checkout.
function builds(t, name, reference) {
  const versions = [reference]
  const ids = (registry) =>
    Object.keys(registry).filter((id) => !id.startsWith('__'))
  const paths = process.env[name]?.split(delimiter).filter(Boolean) ?? []
  for (const path of paths) {
    const bytes = readFileSync(path)
    const native = JSON.parse(bytes)
    const digest = createHash('sha256').update(bytes).digest('hex')
    const registry = publicRegistry(native)
    t.diagnostic(basename(path) + ' registry SHA-256 ' + digest)
    for (const prior of versions) {
      const shared = ids(prior).filter((id) => Object.hasOwn(registry, id))
      t.diagnostic(
        `${shared.length} shared type IDs out of ${ids(prior).length} and ${ids(registry).length}`
      )
      for (const id of shared)
        for (const side of ['inputs', 'outputs'])
          assert.deepEqual(
            ports(registry[id][side]),
            ports(prior[id][side]),
            id + ' ' + side
          )
    }
    versions.push(registry)
  }
  return versions
}

// Only the two sample graphs use explicit ID mappings.
// Never silently select another overload by its display name.
function importExample(t, graph, registry, index, alias, inputs) {
  const source = structuredClone(graph)
  const target = source.workflow.nodes[index]
  if (!Object.hasOwn(registry, target.type)) {
    t.diagnostic(
      'Native example requires an explicit ID mapping: ' +
        target.type +
        ' -> ' +
        alias
    )
    target.type = alias
  }
  assert.deepEqual(ports(registry[target.type].inputs), inputs)
  const live = {
    ...registry,
    __backend: { id: 'coral', type_matching: 'coral-cpp' },
  }
  const saved = JSON.parse(JSON.stringify(saveWorkflow(source, live)))
  validates('workflow-v1', saved)
  const reopened = openWorkflow(saved, live, true).network
  const next = saveWorkflow({ ...reopened, [editorSource]: saved }, live)
  assert.deepEqual(next.workflow, saved.workflow)
  assert.equal(
    Object.keys(next.workflow.edges).length,
    Object.keys(source.workflow.edges).length
  )
}

function checkGroup(registries, type, port, expected) {
  // A deliberately different parent definition makes a scope mix-up visible.
  const child = (registry) => ({
    __backend: { id: 'root' },
    [type]: {
      type,
      inputs: { [port]: { name: port, type: 'int' } },
      outputs: {},
    },
    stage: {
      type: 'stage',
      node_type: 'network',
      inputs: {},
      outputs: {},
      value: { registry: { [type]: registry[type] } },
    },
  })
  const group = {
    type: 'coral::Network',
    node_type: 'network',
    inputs: { exposed: registries[0][type].inputs[port] },
    outputs: {},
    group_bindings: { inputs: { exposed: { node: '0', port } }, outputs: {} },
    value: { workflow: { nodes: { 0: { type } }, edges: {} } },
  }
  const graph = { workflow: { nodes: {}, edges: {} } }
  graph.workflow.nodes[0] = {
    type: 'stage',
    node_type: 'network',
    value: { workflow: { nodes: { 0: group }, edges: {} } },
  }
  const saved = JSON.parse(
    JSON.stringify(saveWorkflow(graph, child(registries[0])))
  )
  validates('workflow-v1', saved)
  const stage = saved.workflow.nodes[0]
  assert.equal(
    saved.registries[stage.registry][type].inputs[port].type,
    expected
  )
  assert.deepEqual(stage.workflow.nodes[0].inputs, {
    exposed: { node: '0', port },
  })
  const offline = editorDefinitions(saved, { __backend: { id: 'offline' } })
  for (const registry of [offline, ...registries.map(child)]) {
    const { network } = openWorkflow(saved, registry, true)
    const reopened = network.workflow.nodes[0].value.workflow.nodes[0]
    assert.equal(reopened.inputs.exposed.type, expected)
    assert.deepEqual(
      reopened.group_bindings.inputs,
      group.group_bindings.inputs
    )
    assert.deepEqual(reopened.value.workflow.edges, {})
    const again = saveWorkflow({ ...network, [editorSource]: saved }, registry)
    assert.deepEqual(again.workflow, saved.workflow)
  }
}

test('the disconnected refinement input keeps its CORAL child type', (t) => {
  const versions = builds(t, 'CORAL_DEALII_REGISTRIES', coral)
  const example = require('../../examples/graphs/poisson-step4-solution.json')
  for (const registry of versions)
    importExample(
      t,
      example,
      registry,
      0,
      'GridGenerator::generate_from_name_and_arguments<2>',
      {
        triangulation: 'dealii::Triangulation<2, 2>',
        grid_generator_function_name: 'std::string',
        grid_generator_function_arguments: 'std::string',
      }
    )
  checkGroup(
    versions,
    'Triangulation<2>::refine_global',
    'n_refinements',
    'unsigned int'
  )
})

test('the ImmersX child uses its own Poisson signatures and native overloads', (t) => {
  const versions = builds(t, 'CORAL_IMMERSX_REGISTRIES', immersx)
  for (const dim of [1, 2])
    checkGroup(
      versions,
      'ImmersX::PoissonParameters<' + dim + ',2>',
      'subsection',
      'std::string'
    )
  const native = versions.slice(1)
  if (!native.length) return
  const example = require('../../examples/graphs/immersx-poisson-2d-parameter-file.json')
  for (const registry of native)
    importExample(
      t,
      example,
      registry,
      3,
      'Initialize parameters::std::function<void (dealii::ParameterAcceptor &, const std::string &)>',
      {
        parameter_1: 'dealii::ParameterAcceptor',
        parameter_file: 'std::string',
      }
    )
  checkOverloads(native)
})

function checkOverloads(native) {
  for (const registry of native) {
    const overloads = Object.keys(registry).filter((id) =>
      id.startsWith('Dirichlet boundary condition::')
    )
    assert.ok(overloads.length >= 2)
    for (const type of overloads)
      checkGroup([registry], type, 'boundary_id', 'unsigned int')
  }
}

test('checks every native Dirichlet overload regardless of registry order', () => {
  const definition = (id, type = 'unsigned int') => {
    const name = 'Dirichlet boundary condition::' + id
    return {
      [name]: {
        type: name,
        inputs: { boundary_id: { name: 'Boundary ID', type } },
        outputs: {},
      },
    }
  }
  const small = { ...definition('a'), ...definition('b') }
  const large = { ...small, ...definition('c') }
  const invalid = { ...small, ...definition('c', 'int') }
  for (const pair of [
    [small, large],
    [large, small],
  ])
    checkOverloads(pair)
  for (const pair of [
    [small, invalid],
    [invalid, small],
  ])
    assert.throws(() => checkOverloads(pair), /unsigned int/)
})

test('the mock executes a reopened graph with a typed child input and named File ports', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const writer = 'mock::Executable'
  const file = 'mock::LocalFile'
  const stage = {
    kind: 'registered',
    type: writer,
    configuration: {
      log_message: '{iterations}',
      iterations: 1,
      expected_inputs: { seed: 'fixture' },
    },
    file_inputs: [{ port_id: 'seed', path: 'input.txt' }],
    instance_ports: {
      inputs: [
        {
          name: 'Iterations',
          type: 'int',
          configuration_path: ['iterations'],
          port_id: 'count',
        },
      ],
    },
    file_outputs: [{ port_id: 'report', path: 'record.txt' }],
  }
  const group = {
    kind: 'group',
    id: 'producer',
    inputs: {
      count: { node: '0', port: 'count' },
      seed: { node: '0', port: 'seed' },
    },
    outputs: { report: { node: '0', port: 'report' } },
    workflow: { nodes: { 0: stage }, edges: {} },
  }
  const document = {
    version: 1,
    registry: 'mock',
    registries: { mock: {} },
    workflow: { nodes: {}, edges: {} },
  }
  for (const type of ['int', writer, file]) {
    const { inputs, outputs, dynamic_ports } = registry[type]
    document.registries.mock[type] = {
      inputs,
      outputs,
      ...(dynamic_ports && { dynamic_ports }),
    }
  }
  const { nodes, edges } = document.workflow
  nodes[0] = { kind: 'registered', type: 'int', value: '7' }
  nodes[1] = group
  nodes[2] = {
    kind: 'registered',
    type: file,
    configuration: { path: 'record.txt' },
  }
  nodes[3] = {
    kind: 'registered',
    type: file,
    configuration: { path: 'input.txt', contents: 'fixture' },
  }
  edges[2] = {
    source: { node: '3', port: 'Read by' },
    target: { node: 'producer', port: 'seed' },
  }
  edges[0] = {
    source: { node: '0', port: 'self' },
    target: { node: 'producer', port: 'count' },
  }
  edges[1] = {
    source: { node: 'producer', port: 'report' },
    target: { node: '2', port: 'Produced by' },
  }
  validates('workflow-v1', document)
  const { network: edited } = openWorkflow(document, registry, true)
  const path = client.profile + '-workflow.json'
  write(path, saveWorkflow({ ...edited, [editorSource]: document }, registry))
  const saved = read(path)
  validates('workflow-v1', saved)
  const { network: reopened } = openWorkflow(saved, registry, true)
  const network = saveWorkflow({ ...reopened, [editorSource]: saved }, registry)
  assert.deepEqual(network.workflow.edges, edges)
  assert.deepEqual(network.workflow.nodes[1].inputs, group.inputs)
  const request = { network, ...revision(registry) }
  assert.equal(client.result('validate', request).valid, true)
  let status = client.result('submit', request)
  const { run_id } = status
  for (let i = 0; i < 8 && status.state !== 'succeeded'; i++)
    status = client.result('status', { run_id })
  assert.equal(status.state, 'succeeded')
  const result = client.result('artifact', {
    run_id,
    node_path: ['producer', '0'],
    name: 'record.txt',
    offset: 0,
  })
  assert.equal(Buffer.from(result.data, 'base64').toString(), '7\n')
})
