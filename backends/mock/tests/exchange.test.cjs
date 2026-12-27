const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { join } = require('node:path')
const { after, test } = require('node:test')
const { leaf } = require('../src/definitions.cjs')
const { ajv, validator, schemaNames } = require('../../../schemas/validator.cjs')
const { prepare } = require('../src/nodeWorkflow.cjs')

const {
  fixture,
  read,
  write,
  revision,
  validates,
  coveredSchemas,
  success,
} = require('./client.cjs')
const edge = (source, source_output, target, target_input) => ({
  source,
  source_output,
  target,
  target_input,
})
const input = (name, type = 'string') => ({
  port_id: name.toLowerCase(),
  name,
  type,
  configuration_path: [name],
})

test('the editor keeps declared group ports, including unwired ports, across save', async () => {
  const { openWorkflow, saveWorkflow } = await import(
    '../../../protocol/workflow.mjs'
  )
  const file = (name) => ({ port_id: name, name, type: 'string' })
  const inputNames = ['unused', 'connected', 'unwired']
  const registry = {
    __backend: { id: 'mock' },
    'test::source': {
      type: 'test::source',
      arguments: [file('result')],
      inputs: [],
      outputs: [0],
    },
    'test::sink': {
      type: 'test::sink',
      arguments: inputNames.map(file),
      inputs: [0, 1, 2],
      outputs: [],
    },
  }
  const document = {
    version: 1,
    registry: 'mock',
    registries: {
      mock: {
        'test::source': { inputs: {}, outputs: { result: file('result') } },
        'test::sink': {
          inputs: Object.fromEntries(inputNames.map((id) => [id, file(id)])),
          outputs: {},
        },
      },
    },
    workflow: {
      nodes: {
        0: { kind: 'registered', type: 'test::source' },
        1: {
          kind: 'group',
          inputs: {
            second: { node: 'sink', port: 'unwired' },
            first: { node: 'sink', port: 'connected' },
          },
          outputs: {},
          workflow: {
            nodes: {
              0: { kind: 'registered', type: 'test::sink', id: 'sink' },
            },
            edges: {},
          },
        },
      },
      edges: {
        0: {
          source: { node: '0', port: 'result' },
          target: { node: '1', port: 'first' },
        },
      },
    },
  }
  const { network: editor } = openWorkflow(document, registry, true)
  assert.deepEqual(Object.keys(editor.workflow.nodes[1].inputs), [
    'second',
    'first',
  ])
  assert.equal(editor.workflow.nodes[1].arguments, undefined)
  assert.equal(editor.workflow.edges[0].target_handle, 'first')
  assert.equal(editor.workflow.edges[0].target_input, undefined)
  const saved = saveWorkflow(editor, registry)
  assert.deepEqual(
    saved.workflow.nodes[1].inputs,
    document.workflow.nodes[1].inputs
  )
  assert.deepEqual(saved.workflow.edges, document.workflow.edges)
  const { network: native } = openWorkflow(document, registry)
  assert.equal(native.workflow.nodes[1].arguments.length, 3)
})

test('the editor round-trips an orchestrator output shared across a group boundary', async () => {
  const { openWorkflow, saveWorkflow } = await import(
    '../../../protocol/workflow.mjs'
  )
  const input = {
    port_id: 'Input files',
    name: 'Input files',
    type: 'orchestrator::file',
  }
  const output = {
    port_id: 'Read by',
    name: 'Read by',
    type: 'orchestrator::file',
    file_path: 'shared.txt',
  }
  const source = 'orchestrator::RemoteFile'
  const sink = 'orchestrator::Stage'
  const registry = {
    __backend: { id: 'orchestrator' },
    [source]: { type: source, arguments: [output], inputs: [], outputs: [0] },
    [sink]: { type: sink, arguments: [input], inputs: [0], outputs: [] },
  }
  const edge = (node, port) => ({
    source: { node: '0', port },
    target: { node, port: 'Input files' },
  })
  const group = {
    kind: 'group',
    workflow: {
      nodes: {
        0: { kind: 'registered', type: source },
        1: { kind: 'registered', type: sink },
      },
      edges: { 0: edge('1', 'Read by') },
    },
    inputs: {},
    outputs: { shared: { node: '0', port: 'Read by' } },
  }
  const document = {
    version: 1,
    registry: 'orchestrator',
    registries: {
      orchestrator: {
        [source]: { inputs: {}, outputs: { 'Read by': output } },
        [sink]: { inputs: { 'Input files': input }, outputs: {} },
      },
    },
    workflow: {
      nodes: {
        0: group,
        1: { kind: 'registered', type: sink },
        2: { kind: 'registered', type: sink },
      },
      edges: { 0: edge('1', 'shared'), 1: edge('2', 'shared') },
    },
  }
  const { network } = openWorkflow(document, registry, true)
  const editorGroup = network.workflow.nodes[0]
  assert.equal(editorGroup.outputs.shared.file_path, 'shared.txt')
  const saved = saveWorkflow(network, registry)
  assert.deepEqual(saved.workflow.nodes[0].outputs, group.outputs)
  assert.deepEqual(saved.workflow.nodes[0].workflow.edges, group.workflow.edges)
  assert.deepEqual(saved.workflow.edges, document.workflow.edges)
  output.max_connections = 1
  assert.throws(
    () => openWorkflow(document, registry, true),
    /Invalid group binding/
  )
})

function workflow() {
  return {
    version: 1,
    backend: { id: 'mock' },
    workflow: {
      nodes: {
        0: {
          type: 'mock::Selection',
          configuration: { choice: leaf('goodbye') },
        },
        1: { type: 'mock::LocalFile' },
        2: {
          type: 'mock::Executable',
          configuration: {
            run_policy: leaf('if_missing'),
            expected_inputs: leaf('{"input.dat":null}'),
          },
          instance_ports: { inputs: [input('log_message')] },
        },
        3: {
          type: 'mock::RemoteFile',
          configuration: { path: leaf('result.txt') },
        },
        4: { type: 'mock::Transfer' },
        5: {
          type: 'mock::LocalFile',
          configuration: { path: leaf('copied.txt') },
        },
      },
      edges: {
        0: {
          source: 0,
          source_output: 0,
          target: 2,
          target_handle: 'log_message',
        },
        1: edge(1, 0, 2, 1),
        2: edge(2, 1, 3, 0),
        3: edge(3, 0, 4, 0),
        4: edge(4, 0, 5, 0),
      },
    },
  }
}

function complete(client, run_id) {
  for (let step = 0; step < 20; step++) {
    const status = client.result('status', { run_id })
    if (['succeeded', 'failed', 'cancelled'].includes(status.state))
      return status
  }
  assert.fail('The fixture run did not terminate')
}

test('reports evaluated inputs and choices without submitting pending stages', (t) => {
  const client = fixture(t)
  const network = workflow()
  network.workflow.nodes[6] = { type: 'int', value: '7' }
  const result = client.result('validate', {
    network,
    ...revision(client.result('describe')),
  })
  assert.deepEqual(result, {
    valid: true,
    nodes: {
      0: { qualified_id: '0', state: 'succeeded' },
      1: { qualified_id: '1', state: 'succeeded' },
      6: { qualified_id: '6', state: 'succeeded' },
    },
  })
  const validate = validator('execution-service', '#/$defs/validation')
  assert.equal(validate({ valid: true }), true)
  assert.equal(
    validate({
      valid: true,
      nodes: { 2: { qualified_id: '2', state: 'queued' } },
    }),
    false
  )
})

test('validates the canonical saved workflow with scoped overload and port IDs', () => {
  const document = read(
    join(__dirname, '../../../schemas/examples/workflow-v1.json')
  )
  validates('workflow-v1', document)

  const missingVersion = structuredClone(document)
  delete missingVersion.version
  const legacyVersion = { ...document, version: '1.1' }
  const copiedId = structuredClone(document)
  copiedId.workflow.nodes[0].workflow.nodes[0].qualified_id = '0'
  const missingScope = structuredClone(document)
  delete missingScope.workflow.nodes[0].registry

  for (const invalid of [missingVersion, legacyVersion, copiedId, missingScope])
    assert.equal(validator('workflow-v1')(invalid), false)
})

test('validates the shipped registry and workflow examples and desktop settings schema', () => {
  const examples = join(__dirname, '../../../schemas/examples')
  validates('registry', read(join(examples, 'registry-executables.json')))
  validates(
    'native-registry',
    read(join(examples, 'registry-coral-network.json'))
  )
  validates('network', read(join(examples, 'network-executables.json')))
  validates('native-registry', read(join(__dirname, '../examples/registry.json')))
  validates('network', read(join(__dirname, '../examples/network.json')))
  const frontend = {
    'Backend command': leaf('["/usr/bin/node"]'),
    'Backend configuration file': leaf('/tmp/backend.config.json'),
    Theme: leaf('auto'),
    'VTK visualizer URL': leaf(''),
    'Project server URL': leaf(''),
  }
  validates('parameters', frontend)
  validates('backend-settings', {
    backend: { id: 'mock' },
    configuration: frontend,
  })
  validates('common', { name: 'Path', type: 'string' }, '#/$defs/publicPort')
  validates('frontend-settings', frontend)
  assert.equal(
    validator('frontend-settings')({ ...frontend, Theme: leaf('invalid') }),
    false
  )
  assert.equal(validator('backend-settings')(frontend), false)
})

test('the service accepts a profiled request in exactly one envelope', () => {
  const request = { version: 1, operation: 'describe' }
  const backend_profile = { backend: { id: 'mock' }, configuration: {} }
  validates('execution-service', { request, backend_profile })
  assert.equal(
    validator('execution-service')({ request, backend_profile: {} }),
    false
  )
})

test('discovers registry capabilities, families, file ports and a scoped CORAL registry', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  assert.equal(registry.__backend.id, 'mock')
  assert.ok(registry.__backend.operations.includes('configure'))
  assert.equal(registry.__backend.configuration_file, true)
  assert.ok(registry['mock::Executable'].configuration)
  assert.equal(registry['mock::Executable'].configuration_exposable, true)
  assert.equal(registry['mock::Executable'].overload_group, 'Solver family')
  assert.equal(registry['mock::Executable'].palette_subsection, 'Local')
  assert.equal(registry['mock::Child'].palette_subsection, 'Remote')
  assert.equal(
    registry['mock::Child'].value.registry.__backend.plugin,
    'fixture'
  )
  assert.equal(registry['mock::GenericFile'].hidden, true)
  assert.equal(registry['mock::Executable'].inputs.Files.max_connections, null)
  assert.deepEqual(registry['mock::Selection'].outputs.Choice.choices, [
    'hello',
    'goodbye',
  ])
  assert.equal(registry['mock::Selection'].selection_source, true)
  client.rejection(
    'configure',
    {
      configuration: {},
      configuration_digest: registry.__backend.configuration_digest,
    },
    'invalid_configuration'
  )
})

test('evaluates typed primitive literals before submitting any stages', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const rev = revision(registry)
  const literals = [
    {
      type: 'bool',
      port: 'bool',
      name: 'enabled',
      fallback: 'false',
      value: 'true',
      bound: 'true',
    },
    {
      type: 'int',
      port: 'int',
      name: 'iterations',
      fallback: '0',
      value: '+007',
      bound: '7',
    },
    {
      type: 'double',
      port: 'double',
      name: 'tolerance',
      fallback: '0',
      value: '.125e-2',
      bound: '.125e-2',
    },
    {
      type: 'std::string',
      port: 'string',
      name: 'label',
      fallback: '',
      value: null,
      bound: '',
    },
  ]
  for (const { type, fallback } of literals) {
    const definition = registry[type]
    assert.equal(definition.node_type, 'elementary_constructor')
    assert.equal(definition.value, fallback)
    assert.equal(definition.arguments, undefined)
    assert.deepEqual(definition.inputs, {
      value: { name: 'value', type, configuration_path: ['value'] },
    })
    assert.deepEqual(definition.outputs, { result: { name: 'result', type } })
    assert.equal(definition.configuration, undefined)
  }
  assert.equal(registry.bool.display_name, 'Option')

  const network = {
    backend: { id: 'mock' },
    workflow: {
      nodes: {
        ...Object.fromEntries(
          literals.map(({ type, value }, index) => [index, { type, value }])
        ),
        4: {
          type: 'mock::Executable',
          configuration: {
            log_message: leaf('{enabled}|{iterations}|{tolerance}|{label}'),
          },
          instance_ports: {
            inputs: literals.map(({ name, port }) => input(name, port)),
          },
        },
      },
      edges: Object.fromEntries(
        literals.map(({ name }, source) => [
          source,
          {
            source,
            source_output: 0,
            target: 4,
            target_handle: name.toLowerCase(),
          },
        ])
      ),
    },
  }
  assert.equal(client.result('validate', { network, ...rev }).valid, true)
  const run = client.result('submit', { network, ...rev })
  for (const id of ['0', '1', '2', '3'])
    assert.equal(run.nodes[id].state, 'succeeded')
  assert.equal(run.nodes[4].state, 'queued')

  assert.equal(complete(client, run.run_id).state, 'succeeded')
  assert.equal(
    client.result('logs', { run_id: run.run_id }).logs[4],
    literals.map((item) => item.bound).join('|')
  )
  assert.equal(network.workflow.nodes[1].value, '+007')

  const wrongType = structuredClone(network)
  wrongType.workflow.nodes[4].instance_ports.inputs[0].type = 'int'
  client.rejection('validate', { network: wrongType, ...rev }, 'invalid_edge')

  const wrongBool = structuredClone(network)
  wrongBool.workflow.nodes[0].value = '1'
  delete wrongBool.workflow.edges[0]
  assert.equal(
    client.rejection(
      'validate',
      { network: wrongBool, ...rev },
      'invalid_parameters'
    ).qualified_id,
    '0'
  )
})

test('validates a portable profile and exercises optional configure and stale revisions', (t) => {
  const client = fixture(t)
  const first = client.result('describe')
  const validate = ajv.compile(first.__backend.configuration_schema)
  assert.ok(validate(first.__backend.configuration))
  const invalid = {
    ...first.__backend.configuration,
    Archive: leaf('sometimes'),
  }
  assert.equal(validate(invalid), false)
  client.rejection(
    'configure',
    {
      configuration: invalid,
      configuration_digest: first.__backend.configuration_digest,
    },
    'invalid_configuration'
  )
  assert.equal(
    client.result('describe').__backend.configuration_digest,
    first.__backend.configuration_digest
  )
  const configuration = {
    ...first.__backend.configuration,
    Greeting: leaf('salve'),
  }
  const stale = revision(first)
  const draft = {configuration, configuration_digest: stale.configuration_digest, validate_only: true}
  const before = require('node:fs').readFileSync(client.profile)
  assert.deepEqual(client.result('configure',draft),{valid:true,problems:[]})
  const checked = client.result('configure',{...draft,configuration:invalid})
  assert.equal(checked.valid,false)
  assert.deepEqual(checked.problems[0].path,['Archive'])
  client.rejection('configure',{...draft,configuration_digest:'sha256:'+'0'.repeat(64)},'stale_configuration')
  assert.deepEqual(require('node:fs').readFileSync(client.profile),before)
  assert.deepEqual(client.result('describe'),first)
  const updated = client.result('configure', {
    configuration,
    configuration_digest: stale.configuration_digest,
  })
  assert.equal(read(client.profile).backend.id, 'mock')
  assert.equal(read(client.profile).configuration.Greeting.value, 'salve')
  assert.equal(updated.__backend.configuration.Greeting.default_value, 'hello')
  assert.notEqual(
    revision(updated).configuration_digest,
    stale.configuration_digest
  )
  assert.notEqual(revision(updated).registry_digest, stale.registry_digest)
  client.rejection(
    'configure',
    { configuration, configuration_digest: stale.configuration_digest },
    'stale_configuration'
  )
  client.rejection(
    'validate',
    { network: workflow(), ...stale },
    'stale_configuration'
  )
  client.rejection(
    'submit',
    {
      network: workflow(),
      ...revision(updated),
      registry_digest: stale.registry_digest,
    },
    'stale_registry'
  )
  write(client.profile, { backend: { id: 'different' }, configuration })
  client.rejection('describe', {}, 'incompatible_backend')
  write(client.profile, configuration)
  client.rejection('describe', {}, 'invalid_configuration')
})

test('rejects invalid request shapes, nodes, ports, cycles and unavailable input files', (t) => {
  const client = fixture(t)
  const rev = revision(client.result('describe'))
  for (const version of ['1.1', '1', 2, true]) {
    const reply = client.send({ version, operation: 'describe' })
    assert.equal(reply.version, 1)
    assert.equal(reply.error.code, 'incompatible_protocol')
  }
  client.rejection('submit', { network: workflow() }, 'invalid_request')
  client.rejection('status', { run_id: 'run-' + '0'.repeat(32) }, 'unknown_run')
  const cases = [
    [
      'incompatible_backend',
      (network) => {
        network.backend.id = 'coral'
      },
    ],
    [
      'unknown_node',
      ({ workflow }) => {
        workflow.nodes[2].type = 'mock::Unknown'
      },
    ],
    [
      'invalid_edge',
      ({ workflow }) => {
        workflow.edges[1].target_input = 0
      },
    ],
    [
      'invalid_request',
      ({ workflow }) => {
        workflow.edges[0].target_input = 0
      },
    ],
    [
      'cyclic_network',
      ({ workflow }) => {
        workflow.edges[5] = edge(2, 0, 2, 0)
      },
    ],
    [
      'invalid_parameters',
      ({ workflow }) => {
        workflow.nodes[0].configuration.choice.value = 'missing'
      },
    ],
  ]
  for (const [code, edit] of cases) {
    const network = workflow()
    edit(network)
    client.rejection('validate', { network, ...rev }, code)
  }
  const network = workflow()
  network.workflow.nodes[1].configuration = {
    path: leaf('any.dat'),
    available: leaf('false'),
  }
  assert.equal(
    client.rejection('submit', { network, ...rev }, 'missing_input')
      .qualified_id,
    '1'
  )
  network.workflow.nodes[1] = {
    type: 'mock::LocalFile',
    configuration: { path: leaf('input.dat') },
    instance_ports: { inputs: [input('available', 'bool')] },
  }
  network.workflow.nodes[6] = { type: 'bool', value: 'false' }
  network.workflow.edges[5] = {
    source: 6,
    source_output: 0,
    target: 1,
    target_handle: 'available',
  }
  assert.equal(
    client.rejection('validate', { network, ...rev }, 'missing_input')
      .qualified_id,
    '1'
  )
})

test('checks nested identity, typed parameter-file ports and materialized workflow schema', (t) => {
  const client = fixture(t)
  const rev = revision(client.result('describe'))
  const child = {
    backend: { id: 'coral', plugin: 'fixture' },
    workflow: {
      nodes: {
        0: { type: 'std::string', value: 'bound into file' },
        1: {
          type: 'std::string',
          value: 'demo-controls',
          parameter_resource: true,
          instance_ports: { inputs: [input('Greeting')] },
        },
      },
      edges: {
        0: {
          source: 0,
          source_output: 0,
          target: 1,
          target_handle: 'greeting',
        },
      },
    },
  }
  const network = {
    backend: { id: 'mock' },
    workflow: {
      nodes: { 0: { type: 'mock::Child', node_type: 'network', value: child } },
      edges: {},
    },
  }
  assert.equal(client.result('validate', { network, ...rev }).valid, true)
  const submitted = client.result('submit', { network, ...rev })
  assert.ok(submitted.nodes['0_1'])
  const finished = complete(client, submitted.run_id)
  assert.equal(finished.state, 'succeeded')
  assert.equal(
    client.result('logs', { run_id: submitted.run_id }).logs['0_1'],
    'bound into file'
  )
  const materialized = structuredClone(network)
  assert.equal(validator('network-execution')(materialized), false)
  materialized.workflow.nodes[0].qualified_id = '0'
  const inner = materialized.workflow.nodes[0].value.workflow
  inner.nodes[0].qualified_id = '0_0'
  inner.nodes[1].qualified_id = '0_1'
  inner.edges = {}
  assert.equal(validator('network-execution')(materialized), false)
  delete inner.nodes[1].parameter_resource
  assert.equal(validator('network-execution')(materialized), false)
  delete inner.nodes[1].instance_ports
  validates('network-execution', materialized)
  child.backend.plugin = 'wrong'
  client.rejection('validate', { network, ...rev }, 'incompatible_backend')
})

function savedWorkflow(registry, nodes, edges) {
  const signature = (definitions, type) => ({
    inputs: definitions[type].inputs,
    outputs: definitions[type].outputs,
  })
  const child = registry['mock::Child'].value.registry
  return {
    version: 1,
    registry: 'mock',
    registries: {
      mock: Object.fromEntries(
        ['int', 'std::string', 'mock::Executable', 'mock::Child'].map(
          (type) => [type, signature(registry, type)]
        )
      ),
      coral: { 'std::string': signature(child, 'std::string') },
    },
    workflow: { nodes, edges },
  }
}

const savedEdge = (source, target, port) => ({
  source: { node: source, port: 'result' },
  target: { node: target, port },
})

test('named stage inputs keep their bindings when reopened without a backend', async (t) => {
  const { editorDefinitions, editorSource, openWorkflow, saveWorkflow } =
    await import('../../../protocol/workflow.mjs')
  const registry = fixture(t).result('describe')
  const greeting = { node: 'settings', port: 'greeting' }
  const document = savedWorkflow(
    registry,
    {
      0: { kind: 'registered', type: 'std::string', value: 'from parent' },
      1: {
        kind: 'delegated',
        type: 'mock::Child',
        registry: 'coral',
        inputs: { greeting },
        workflow: {
          nodes: {
            4: {
              id: 'settings',
              kind: 'registered',
              type: 'std::string',
              value: 'demo-controls',
              parameter_resource: true,
              instance_ports: { inputs: [input('Greeting')] },
            },
          },
          edges: {},
        },
      },
    },
    { 0: savedEdge('0', '1', 'greeting') }
  )
  const offline = editorDefinitions(document, { __backend: { id: 'bundled' } })
  const { network } = openWorkflow(document, offline, true)
  const saved = saveWorkflow({ ...network, [editorSource]: document }, offline)
  assert.deepEqual(saved.workflow.nodes[1].inputs, { greeting })
  assert.deepEqual(saved.workflow.edges, document.workflow.edges)
})

test('the editor binds each typed stage input by its declared port ID', async (t) => {
  const { editorDefinitions, openWorkflow } = await import(
    '../../../protocol/workflow.mjs'
  )
  const registry = fixture(t).result('describe')
  const greeting = { node: 'settings', port: 'greeting' }
  const document = savedWorkflow(
    registry,
    {
      0: { kind: 'registered', type: 'std::string', value: 'from parent' },
      1: {
        kind: 'delegated',
        type: 'mock::Child',
        registry: 'coral',
        inputs: { greeting },
        workflow: {
          nodes: {
            4: {
              id: 'settings',
              kind: 'registered',
              type: 'std::string',
              value: 'demo-controls',
              parameter_resource: true,
              instance_ports: { inputs: [input('Greeting')] },
            },
          },
          edges: {},
        },
      },
    },
    { 0: savedEdge('0', '1', 'greeting') }
  )
  const offline = editorDefinitions(document, { __backend: { id: 'bundled' } })
  const { network } = openWorkflow(document, offline, true)
  const stage = network.workflow.nodes[1]
  assert.deepEqual(stage.stage_inputs, { greeting })
  assert.deepEqual(Object.keys(stage.inputs), ['greeting'])
  assert.equal(stage.inputs.greeting.name, 'greeting')
  assert.equal(stage.inputs.greeting.type, 'std::string')
  assert.equal(stage.arguments, undefined)
  const [edge] = Object.values(network.workflow.edges)
  assert.equal(edge.target_handle, 'greeting')
  assert.equal(edge.target_input, undefined)
})

test('an edge into a primitive value port replaces its literal', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const rev = revision(registry)
  const network = savedWorkflow(
    registry,
    {
      0: { kind: 'registered', type: 'std::string', value: 'from source' },
      1: { kind: 'registered', type: 'std::string', value: 'local' },
      2: {
        kind: 'registered',
        type: 'mock::Executable',
        configuration: { log_message: 'unbound' },
        instance_ports: { inputs: [input('log_message')] },
      },
    },
    {
      0: savedEdge('0', '1', 'value'),
      1: savedEdge('1', '2', 'log_message'),
    }
  )
  validates('workflow-v1', network)
  const checked = client.result('validate', { network, ...rev })
  assert.equal(checked.nodes[1].input_value, 'from source')
  assert.equal(checked.nodes[0].input_value, undefined)
  const run = client.result('submit', { network, ...rev }).run_id
  assert.equal(complete(client, run).state, 'succeeded')
  assert.equal(client.result('logs', { run_id: run }).logs[2], 'from source')

  const typed = savedWorkflow(
    registry,
    {
      0: { kind: 'registered', type: 'int', value: '4' },
      1: { kind: 'registered', type: 'int', value: '2' },
    },
    { 0: savedEdge('0', '1', 'value') }
  )
  assert.equal(
    client.result('validate', { network: typed, ...rev }).nodes[1].input_value,
    4
  )
  typed.workflow.nodes[0] = { kind: 'registered', type: 'std::string' }
  client.rejection('validate', { network: typed, ...rev }, 'invalid_edge')
})

test('primitives reject duplicate configuration inputs and obsolete path handles', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const rev = revision(registry)
  const network = savedWorkflow(
    registry,
    {
      0: { kind: 'registered', type: 'int', value: '4' },
      1: {
        kind: 'registered',
        type: 'int',
        value: '2',
        instance_ports: { inputs: [input('value', 'int')] },
      },
    },
    {}
  )
  client.rejection('validate', { network, ...rev }, 'incompatible_port')
  delete network.workflow.nodes[1].instance_ports
  network.workflow.edges[0] = savedEdge(
    '0',
    '1',
    'parameter-input-%5B%22value%22%5D'
  )
  client.rejection('validate', { network, ...rev }, 'invalid_request')
})

test('a stage input forwards a parent value to the child input it binds', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const rev = revision(registry)
  const stage = (inputs, edges = {}) => ({
    kind: 'delegated',
    type: 'mock::Child',
    registry: 'coral',
    inputs,
    workflow: {
      nodes: {
        4: {
          kind: 'registered',
          type: 'std::string',
          value: 'demo-controls',
          parameter_resource: true,
          instance_ports: { inputs: [input('Greeting')] },
        },
        5: { kind: 'registered', type: 'std::string', value: 'label' },
      },
      edges,
    },
  })
  const greeting = { node: '4', port: 'greeting' }
  const network = (inputs, port = 'greeting', edges) =>
    savedWorkflow(
      registry,
      {
        0: { kind: 'registered', type: 'std::string', value: 'from parent' },
        1: stage(inputs, edges),
      },
      { 0: savedEdge('0', '1', port) }
    )
  const wrongType = network({ greeting })
  wrongType.workflow.nodes[0] = { kind: 'registered', type: 'int', value: '4' }
  client.rejection('validate', { network: wrongType, ...rev }, 'invalid_edge')
  const forwarded = network({ greeting, label: { node: '5', port: 'value' } })
  validates('workflow-v1', forwarded)
  assert.equal(
    client.result('validate', { network: forwarded, ...rev }).valid,
    true
  )
  const run = client.result('submit', { network: forwarded, ...rev }).run_id
  assert.equal(complete(client, run).state, 'succeeded')
  assert.equal(
    client.result('logs', { run_id: run }).logs['1_4'],
    'from parent'
  )
  const child = network({ label: { node: '5', port: 'value' } }, 'label')
  assert.equal(
    client.result('validate', { network: child, ...rev }).valid,
    true
  )

  const rejected = (document, code, message) =>
    assert.match(
      client.rejection('validate', { network: document, ...rev }, code).message,
      message
    )
  const unbound =
    'parameter-input-' +
    encodeURIComponent(JSON.stringify(['$workflow', '4', 'Greeting']))
  client.rejection(
    'validate',
    { network: network({}, unbound), ...rev },
    'invalid_request'
  )
  rejected(
    network({ greeting, label: { node: '5', port: 'result' } }),
    'invalid_edge',
    /must bind a configuration input/
  )
  rejected(
    network({ greeting }, 'greeting', {
      0: savedEdge('5', '4', 'greeting'),
    }),
    'invalid_edge',
    /connected inside the stage/
  )
})

test('migrates untagged workflows and retains compatible tagged workflows', (t) => {
  const client = fixture(t)
  const network = workflow()
  delete network.backend
  const migrated = client.result('migrate', { document: network })
  assert.equal(migrated.network.backend.id, 'mock')
  assert.equal(migrated.changes.length, 1)
  assert.deepEqual(
    client.result('migrate', { document: migrated.network }).changes,
    []
  )
  client.rejection(
    'migrate',
    { document: { invalid: true } },
    'invalid_network'
  )
})

test('recovers the same submission across processes and rejects reuse for changed input', (t) => {
  const client = fixture(t)
  const args = {
    network: workflow(),
    ...revision(client.result('describe')),
    request_key: 'retry-mock-1',
  }
  const run = client.result('submit', args)
  assert.equal(client.result('submit', args).run_id, run.run_id)
  args.network.workflow.nodes[2].configuration.outcome = leaf('missing_output')
  client.rejection('submit', args, 'request_conflict')
  delete args.request_key
  client.rejection(
    'submit',
    { ...args, accept_partial: 'no-offer' },
    'invalid_consent'
  )
})

// The mock simulates stages without dispatching commands. The Python
// conformance scenario exercises successful export from a recorded run.
const unsupportedRunOperations = ['export_run_bash']

test('runs a workflow with Selection, file and transfer ports, pause/resume, logs and chunked artifacts', (t) => {
  const client = fixture(t)
  const rev = revision(client.result('describe'))
  const network = workflow()
  assert.equal(client.result('validate', { network, ...rev }).valid, true)
  const submitted = client.result('submit', { network, ...rev })
  const { run_id } = submitted
  assert.equal(submitted.state, 'queued')
  assert.equal(submitted.nodes[0].state, 'succeeded')
  assert.equal(submitted.nodes[1].state, 'succeeded')
  assert.equal(client.result('status', { run_id }).nodes[3].state, 'running')
  assert.deepEqual(client.result('pause', { run_id }).scheduling, {
    state: 'draining',
    revision: 1,
  })
  assert.equal(client.result('pause', { run_id }).scheduling.revision, 1)
  const paused = client.result('status', { run_id })
  assert.equal(paused.scheduling.state, 'paused')
  assert.equal(paused.nodes[3].state, 'succeeded')
  assert.equal(paused.nodes[4].state, 'queued')
  const resumed = client.result('resume', { run_id })
  assert.equal(resumed.run_id, run_id)
  assert.deepEqual(resumed.scheduling, { state: 'resuming', revision: 2 })
  const finished = complete(client, run_id)
  assert.equal(finished.state, 'succeeded')
  assert.equal(finished.nodes[5].state, 'succeeded')
  for (const operation of unsupportedRunOperations)
    client.rejection(operation, { run_id }, 'unsupported_operation')
  assert.equal(client.result('logs', { run_id }).logs[2], 'goodbye')
  const files = client.result('outputs', { run_id }).outputs
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(files).map(([id, entries]) => [
        id,
        entries.map(({ name, media_type }) => ({ name, media_type })),
      ])
    ),
    {
      2: [{ name: 'result.txt', media_type: 'text/plain' }],
      4: [{ name: 'copied.txt', media_type: 'text/plain' }],
    }
  )
  assert.equal(files[2][0].artifact_revision, files[4][0].artifact_revision)
  const args = {
    run_id,
    qualified_id: '2',
    name: 'result.txt',
    artifact_revision: files[2][0].artifact_revision,
  }
  // The same name in another run can identify different bytes.
  const changed = structuredClone(network)
  changed.workflow.nodes[2].configuration.output_ports = leaf(
    '{"result.txt":"edited"}'
  )
  const other = complete(
    client,
    client.result('submit', { network: changed, ...rev }).run_id
  )
  client.rejection(
    'artifact',
    { ...args, run_id: other.run_id, offset: 0 },
    'artifact_changed'
  )
  client.rejection(
    'artifact',
    { ...args, offset: 3, artifact_revision: 'stale' },
    'artifact_changed'
  )
  const chunks = []
  let offset = 0
  while (offset !== null) {
    const piece = client.result('artifact', { ...args, offset })
    args.artifact_revision = piece.artifact_revision
    assert.equal(piece.media_type, 'text/plain')
    chunks.push(Buffer.from(piece.data, 'base64'))
    offset = piece.next_offset
  }
  assert.deepEqual(Buffer.concat(chunks), Buffer.from('goodbye\n'))
  const copy = []
  offset = 0
  do {
    const chunk = client.result('artifact', {
      ...args,
      qualified_id: '4',
      name: 'copied.txt',
      offset,
    })
    copy.push(Buffer.from(chunk.data, 'base64'))
    offset = chunk.next_offset
  } while (offset !== null)
  assert.deepEqual(Buffer.concat(copy), Buffer.concat(chunks))
  client.rejection(
    'artifact',
    { ...args, name: 'missing.txt', offset: 0 },
    'unknown_output'
  )
  const replay = client.result('replay', { run_id })
  assert.equal(replay.source_run_id, run_id)
  assert.notEqual(replay.run_id, run_id)
  assert.equal(complete(client, replay.run_id).nodes[2].reused, true)
})

test('preflight rejects unsupported conditions before accepting the run', (t) => {
  const client = fixture(t)
  const rev = revision(client.result('describe'))
  const network = workflow()
  network.workflow.nodes[4].run_when = {
    path: ['run_policy'],
    equals: 'always',
  }
  for (const operation of ['validate', 'submit'])
    client.rejection(operation, { network, ...rev }, 'unsupported_feature')
})

test('cancels a paused run and reports failed output against its File node', (t) => {
  const client = fixture(t)
  const rev = revision(client.result('describe'))
  const network = workflow()
  const { run_id } = client.result('submit', { network, ...rev })
  client.result('pause', { run_id })
  assert.equal(client.result('status', { run_id }).scheduling.state, 'paused')
  assert.equal(client.result('cancel', { run_id }).cancellation_requested, true)
  client.result('resume', { run_id })
  assert.equal(client.result('status', { run_id }).state, 'cancelled')
  client.rejection('replay', { run_id }, 'replay_unavailable')
  network.workflow.nodes[2].configuration.outcome = leaf('missing_output')
  const failed = complete(
    client,
    client.result('submit', { network, ...rev }).run_id
  )
  assert.equal(failed.state, 'failed')
  assert.equal(failed.nodes[3].error.qualified_id, '3')
  assert.equal(failed.nodes[3].error.code, 'missing_output')
})

test('discovers and previews an ordinary configurable stage', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  assert.deepEqual(registry['mock::LocalFile'].path_source, { path: ['path'] })
  assert.equal(registry['mock::Executable'].configuration_preview, true)
  const args = {
    configuration_digest: registry.__backend.configuration_digest,
    target_type: 'mock::Executable',
    connections: { inputs: {}, outputs: {} },
  }
  assert.deepEqual(client.result('resolve_files', args), {
    inherited_configuration: {
      log_message: registry['mock::Executable'].configuration.log_message,
    },
    message: 'Greeting from the active mock profile',
  })
  client.rejection(
    'resolve_files',
    {
      ...args,
      configuration_digest: 'sha256:' + '0'.repeat(64),
    },
    'stale_configuration'
  )
})

test('previews delegated resource tokens with service-specific syntax', (t) => {
  const client = fixture(t)
  const { configuration_digest } = client.result('describe').__backend
  const connections = {
    file_inputs: [{ id: 'template', port_id: 'p' }],
    inputs: {
      p: [
        { type: 'mock::LocalFile', configuration: { path: leaf('case.json') } },
      ],
    },
    outputs: {},
  }
  assert.deepEqual(
    client.result('resolve_files', {
      configuration_digest,
      target_type: 'mock::Child',
      connections,
    }),
    {
      choices: [{ token: '@in[template]', label: 'template' }],
      valid: ['@in[template]'],
    }
  )
})

test('the shipped dashboard is a valid workflow extension', () => {
  const examples = join(__dirname, '../../../schemas/examples')
  const dashboard = read(join(examples, 'dashboard-v1.json'))
  const network = read(join(examples, 'portable-workflow.json'))
  validates('dashboard-v1', dashboard)
  network.extensions = {
    ...network.extensions,
    'dealiix.dashboard.v1': dashboard,
  }
  validates('workflow-v1', network)
})

after(() => {
  assert.deepEqual([...coveredSchemas].sort(), [...schemaNames].sort())
  const service = read(
    join(__dirname, '../../../schemas/execution-service.schema.json')
  )
  assert.deepEqual(
    [...success, ...unsupportedRunOperations].sort(),
    [...service.$defs.operation.enum].sort()
  )
})

test('discovers workflow locations and reads and writes graphs with revision checks', (t) => {
  const client = fixture(t)
  const settings = read(client.profile)
  settings.configuration.Archive = leaf('true')
  write(client.profile, settings)
  const header = client.result('describe').__backend
  assert.deepEqual(
    header.workflow_locations.map(({ id, writable }) => [id, writable]),
    [
      ['shared', true],
      ['examples', false],
    ]
  )
  const context = {
    location_id: 'shared',
    configuration_digest: header.configuration_digest,
  }
  const file = { ...context, workflow_name: 'ADAN56.network.json' }
  client.rejection(
    'list_workflows',
    {
      ...context,
      configuration_digest: 'sha256:' + '0'.repeat(64),
    },
    'stale_configuration'
  )
  const network = workflow()
  const create = { ...file, network, expected_revision: null }
  assert.deepEqual(client.result('list_workflows', context), { entries: [] })
  const created = client.result('write_workflow', create)
  assert.deepEqual(client.result('list_workflows', context).entries, [created])
  assert.deepEqual(client.result('read_workflow', file), {
    ...created,
    network,
  })
  client.rejection('write_workflow', create, 'workflow_conflict')
  const updated = client.result('write_workflow', {
    ...create,
    network: { ...network, author: 'next' },
    expected_revision: created.revision,
  })
  assert.notEqual(updated.revision, created.revision)
  client.rejection(
    'write_workflow',
    { ...create, expected_revision: created.revision },
    'workflow_conflict'
  )
  client.rejection(
    'write_workflow',
    { ...create, location_id: 'examples' },
    'workflow_read_only'
  )
  client.rejection(
    'read_workflow',
    { ...file, workflow_name: '../ADAN56.network.json' },
    'invalid_request'
  )
  client.rejection(
    'read_workflow',
    { ...file, workflow_name: 'missing.json' },
    'workflow_not_found'
  )
  client.rejection(
    'list_workflows',
    { ...context, location_id: 'other' },
    'unknown_workflow_location'
  )
})

test('describe can stream verified node batches and advertises editable section collections', (t) => {
  const { profile } = fixture(t)
  const settings = read(profile)
  settings.configuration.Hosts = { local: { address: leaf('') } }
  settings.configuration.Greeting = leaf('')
  write(profile, settings)
  const measure = spawnSync(
    process.execPath,
    [join(__dirname, '../src/backend.cjs'), '--configuration', profile, 'exchange'],
    {
      env: { ...process.env, CORAL_REGISTRY_PROGRESS: '1' },
      input: JSON.stringify({ version: 1, operation: 'describe' }),
      encoding: 'utf8',
      timeout: 5000,
    }
  )
  assert.equal(measure.status, 0, measure.stderr)
  const final = JSON.parse(measure.stdout)
  validates('execution-service', final, '#/$defs/response')
  const { __backend, ...nodes } = final.result
  assert.ok(nodes['mock::Executable'])
  assert.equal(nodes['mock::Stage'], undefined)
  assert.match(
    __backend.unavailable_targets['mock::Stage'],
    /configuration\/message\/value/
  )
  assert.deepEqual(__backend.configuration_section_renames[0].references, [
    ['Executables', '*', 'target'],
  ])
  const merged = {}
  const batches = measure.stderr.trim().split('\n')
  assert.equal(batches.length, 2)
  for (const [index, line] of batches.entries()) {
    const prefix = 'dealiix-registry-progress '
    assert.ok(line.startsWith(prefix))
    const batch = JSON.parse(line.slice(prefix.length))
    validates('execution-service', batch, '#/$defs/registryProgress')
    assert.equal(batch.backend.id, __backend.id)
    assert.equal(batch.completed, index)
    assert.ok(batch.completed <= batch.total)
    if (index === batches.length - 1) assert.equal(batch.completed, batch.total)
    Object.assign(merged, batch.nodes)
  }
  assert.deepEqual(merged, nodes)
})

test('configure omits a node with an invalid template and restores it when corrected', (t) => {
  const client = fixture(t)
  const initial = client.result('describe')
  const stage = initial['mock::Stage']
  assert.ok(ajv.compile(stage.configuration_schema)(stage.configuration))

  const configureGreeting = (registry, greeting) =>
    client.result('configure', {
      configuration_digest: registry.__backend.configuration_digest,
      configuration: { Greeting: leaf(greeting) },
    })
  const broken = configureGreeting(initial, '')
  assert.equal(broken['mock::Stage'], undefined)
  assert.ok(broken['mock::Executable'])
  assert.match(
    broken.__backend.unavailable_targets['mock::Stage'],
    /configuration\/message\/value/
  )
  assert.notEqual(
    broken.__backend.registry_digest,
    initial.__backend.registry_digest
  )
  assert.deepEqual(client.result('describe'), broken)

  const recovered = configureGreeting(broken, 'ready')
  assert.equal(recovered['mock::Stage'].configuration.message.value, 'ready')
  assert.equal(recovered.__backend.unavailable_targets, undefined)
})

test('validate and submit check effective stage settings and static bindings against the node schema', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const type = 'mock::Stage'
  const { inputs, outputs } = registry[type]
  const string = registry['std::string']
  const stage = {
    kind: 'registered',
    id: 'report',
    type,
    configuration: { mode: 'solve' },
  }
  const network = {
    version: 1,
    registry: 'mock',
    registries: {
      mock: {
        [type]: { inputs, outputs },
        'std::string': { inputs: string.inputs, outputs: string.outputs },
      },
    },
    workflow: { nodes: { 0: stage }, edges: {} },
  }
  const request = { network, ...revision(registry) }
  assert.equal(client.result('validate', request).valid, true)

  const reject = (path) => {
    for (const operation of ['validate', 'submit']) {
      const error = client.rejection(operation, request, 'invalid_parameters')
      assert.deepEqual(error.node_path, ['report'])
      assert.ok(error.message.includes(path), error.message)
    }
  }
  stage.configuration.mode = 'invalid'
  reject('configuration/mode/value')
  stage.configuration.mode = 'solve'
  stage.configuration.message = ''
  reject('configuration/message/value')

  delete stage.configuration.message
  stage.instance_ports = { inputs: [input('message')] }
  const text = { kind: 'registered', type: 'std::string', value: '' }
  network.workflow.nodes[1] = text
  network.workflow.edges[0] = {
    source: { node: '1', port: 'result' },
    target: { node: 'report', port: 'message' },
  }
  reject('configuration/message/value')
  text.value = 'Bound message'
  assert.equal(
    complete(client, client.result('submit', request).run_id).state,
    'succeeded'
  )
})

test('a nested override inherits sibling defaults before schema validation', () => {
  const type = 'mock::NestedSettings'
  const configuration = { time: { value: leaf('2'), unit: leaf('s') } }
  const registry = {
    __backend: { id: 'mock' },
    [type]: {
      type,
      arguments: [],
      inputs: [],
      outputs: [],
      configuration,
      configuration_schema: {
        required: ['time'],
        properties: {
          time: {
            required: ['value', 'unit'],
            properties: { unit: { properties: { value: { const: 's' } } } },
          },
        },
      },
    },
  }
  const override = { time: { value: leaf('3') } }
  const network = {
    backend: { id: 'mock' },
    workflow: { nodes: { 0: { type, configuration: override } }, edges: {} },
  }
  assert.deepEqual(prepare(network, registry, {}).effective[0], {
    time: { value: leaf('3'), unit: leaf('s') },
  })
  assert.deepEqual(configuration.time, { value: leaf('2'), unit: leaf('s') })
  override.time.unit = leaf('ms')
  assert.throws(() => prepare(network, registry, {}), {
    code: 'invalid_parameters',
    qualified_id: '0',
    message: /configuration\/time\/unit\/value/,
  })
})

test('edits a JSON parameter resource with revision protection', (t) => {
  const client = fixture(t)
  const { configuration_digest } = client.result('describe').__backend
  const scope = {
    configuration_digest,
    target_type: 'mock::Child',
    resource_id: 'demo-controls',
  }
  const file = client.result('read_parameters', scope)
  const controls = client.result('describe')['mock::Controls']
  assert.deepEqual(controls.parameter_resource, {
    target_type: 'mock::Child',
    resource_id: 'demo-controls',
  })
  assert.deepEqual(
    client.result('read_parameters', {
      ...scope,
      ...controls.parameter_resource,
    }),
    file
  )
  assert.equal(file.parameters['Time step'].value, '0.001')
  const replacement = {
    ...scope,
    expected_revision: file.revision,
    parameters: {
      'Time step': { ...file.parameters['Time step'], value: '0.002' },
    },
  }
  const stored = client.result('write_parameters', {
    ...replacement,
    parameters: {
      'Time step': {
        ...replacement.parameters['Time step'],
        default_value: '0.002',
      },
    },
  })
  assert.notEqual(stored.revision, file.revision)
  assert.deepEqual(client.result('read_parameters', scope), {
    ...stored,
    parameters: replacement.parameters,
  })
  client.rejection('write_parameters', replacement, 'parameter_conflict')
  client.rejection(
    'read_parameters',
    { ...scope, target_type: 'mock::Executable' },
    'unknown_parameter_target'
  )
})

test('validates independent named scalar inputs and File outputs on a registered instance', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const signatures = Object.fromEntries(
    ['double', 'mock::Stage', 'mock::LocalFile'].map((type) => [
      type,
      {
        inputs: registry[type].inputs,
        outputs: registry[type].outputs,
        dynamic_ports: registry[type].dynamic_ports,
      },
    ])
  )
  const network = {
    version: 1,
    registry: 'mock',
    registries: { mock: signatures },
    workflow: {
      nodes: {
        0: { kind: 'registered', type: 'double', value: '5' },
        1: {
          kind: 'registered',
          type: 'mock::Stage',
          instance_ports: {
            inputs: [{ port_id: 'p7', name: 'Measured flow', type: 'double' }],
          },
          file_outputs: [{ port_id: 'volume-grid', id: 'mesh' }],
        },
        2: { kind: 'registered', type: 'mock::LocalFile' },
      },
      edges: {
        0: {
          source: { node: '0', port: 'result' },
          target: { node: '1', port: 'p7' },
        },
        1: {
          source: { node: '1', port: 'volume-grid' },
          target: { node: '2', port: 'Produced by' },
        },
      },
    },
  }
  validates('workflow-v1', network)
  assert.equal(
    client.result('validate', { network, ...revision(registry) }).valid,
    true
  )
  network.workflow.nodes[1].instance_ports.inputs[0].type = 'int'
  client.rejection(
    'validate',
    { network, ...revision(registry) },
    'incompatible_port'
  )
})

test('empty instance port lists have the same meaning as omitted directions', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const document = read(
    join(__dirname, '../../../schemas/examples/portable-workflow.json')
  )
  const placed = Object.values(document.workflow.nodes)[0]
  placed.instance_ports = { inputs: [], outputs: [] }
  assert.equal(
    client.result('validate', { network: document, ...revision(registry) })
      .valid,
    true
  )
  placed.instance_ports.outputs.push({
    port_id: 'p',
    name: 'x',
    type: 'double',
  })
  client.rejection(
    'validate',
    { network: document, ...revision(registry) },
    'incompatible_port'
  )
})

test('discover a function and explicitly apply the draft before it enters the registry', (t) => {
  const client = fixture(t)
  const before = client.result('describe')
  const {configuration_digest} = before.__backend
  const {scope,candidates} = client.result('discover_nodes',{configuration_digest,query:'gain'})
  assert.equal(candidates.length,1)
  const selection = {scope, configuration_digest,candidate_ids:[candidates[0].id]}
  const {configuration} = client.result('inspect_discovered_nodes',selection)
  assert.deepEqual(client.result('describe'),before)
  assert.equal(before['mock::Gain'],undefined)
  const after = client.result('configure',{configuration_digest,configuration})
  assert.deepEqual(after['mock::Gain'], after['mock::Scale'])
  assert.ok(!Object.hasOwn(after['mock::Gain'], 'type'))
  client.rejection('inspect_discovered_nodes',selection,'stale_configuration')
})

test('discovery leaves a user-defined Functions leaf intact', (t) => {
  const client = fixture(t)
  const original = read(client.profile)
  original.configuration.Functions = leaf('custom')
  write(client.profile, original)
  const { configuration_digest } = client.result('describe').__backend
  const { scope, candidates } = client.result('discover_nodes', { configuration_digest })
  assert.deepEqual(candidates, [])
  client.rejection(
    'inspect_discovered_nodes',
    { scope, configuration_digest, candidate_ids: ['f17'] },
    'stale_candidate'
  )
  assert.deepEqual(read(client.profile), original)
})

test('imports mock instructions without Bash or profile changes', (t) => {
  const client = fixture(t)
  const before = read(client.profile)
  const rev = revision(client.result('describe'))
  const source = {
    configuration_digest: rev.configuration_digest,
    source: 'value 7\nvalue @0',
    arguments: ['42'],
  }
  const { document } = client.result('import_workflow_source', source)
  assert.equal(document.workflow.nodes[1].value, 42)
  assert.equal(client.result('validate', { ...rev, network: document }).valid, true)
  client.rejection('import_workflow_source', { ...source, language: 'bash' }, 'unsupported_language')
  client.rejection('import_workflow_source', { ...source, source: 'echo 1' }, 'unsupported_source')
  assert.deepEqual(read(client.profile), before)
})
