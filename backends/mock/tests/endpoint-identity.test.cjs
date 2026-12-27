const assert = require('node:assert/strict')
const test = require('node:test')
const { nativeGroups } = require('../src/mockDecode.mjs')
const { prepare } = require('../src/nodeWorkflow.cjs')
const {
  canvasRegistry,
  nativeRegistry,
  publicRegistry,
} = require('../../../protocol/registry.mjs')
const {
  openWorkflow,
  saveWorkflow,
  flattenGroups,
} = require('../../../protocol/workflow.mjs')

test('different declarations on the same pass-through ID survive editing', () => {
  const definition = {
    node_type: 'function',
    inputs: { io: { name: 'incoming', type: 'sample', min_connections: 1 } },
    outputs: {
      io: {
        name: 'published',
        type: 'sample',
        min_connections: 0,
        runtime_value: true,
        passthrough_input: 'io',
      },
    },
  }
  const registry = canvasRegistry({
    __backend: { id: 'independent' },
    sample: definition,
  })
  assert.deepEqual(registry.sample.inputs, definition.inputs)
  assert.deepEqual(registry.sample.outputs, definition.outputs)
  const native = nativeRegistry(registry)
  assert.deepEqual(publicRegistry(native).sample, definition)
  const workflow = { nodes: { 0: { type: 'sample' } }, edges: {} }
  assert.throws(
    () => prepare({ backend: { id: 'independent' }, workflow }, native, {}),
    { code: 'invalid_edge' }
  )
})

test('nested scoped endpoints preserve duplicate labels, logical IDs and internal fan-out', () => {
  const port = { type: 'independent particle', name: 'Result' }
  const sig = {
    source: { inputs: {}, outputs: { right: port, left: port } },
    sink: { inputs: { consume: port }, outputs: {} },
  }
  const registry = canvasRegistry({
    __backend: { id: 'independent' },
    source: sig.source,
    sink: sig.sink,
  })
  const edge = (from, out, into, input) => ({
    source: { node: from, port: out },
    target: { node: into, port: input },
  })
  const registered = (type, id) => ({ kind: 'registered', type, id })
  const inner = {
    kind: 'group',
    id: 'inner',
    inputs: {},
    outputs: {
      a: { node: 'emitter', port: 'left' },
      b: { node: 'emitter', port: 'right' },
    },
    workflow: {
      nodes: {
        0: registered('source', 'emitter'),
        1: registered('sink', 'reader'),
      },
      edges: { 0: edge('emitter', 'right', 'reader', 'consume') },
    },
  }
  const outer = {
    kind: 'group',
    id: 'outer',
    inputs: {},
    outputs: {
      x: { node: 'inner', port: 'b' },
      y: { node: 'inner', port: 'a' },
    },
    workflow: { nodes: { 0: inner }, edges: {} },
  }
  const doc = {
    version: 1,
    registry: 'opaque',
    registries: { opaque: sig },
    workflow: {
      nodes: { 0: outer, 1: registered('sink', 'last') },
      edges: { 0: edge('outer', 'x', 'last', 'consume') },
    },
  }
  const edited = openWorkflow(doc, registry, true).network
  assert.deepEqual(
    saveWorkflow(edited, registry).workflow.edges,
    doc.workflow.edges
  )
  const native = openWorkflow(doc, registry).network
  const flat = flattenGroups(native.workflow, registry)
  assert.deepEqual(
    nativeGroups(native.workflow, nativeRegistry(registry)),
    flat
  )
  const grouped = native.workflow.nodes[0]
  assert.equal(
    grouped.arguments[grouped.outputs[0]].port_id,
    JSON.stringify(['0', JSON.stringify(['0', 'right'])])
  )
  grouped.outputs.reverse()
  assert.equal(
    flattenGroups(native.workflow, registry).edges[0].source_output,
    1
  )
  assert.equal(
    saveWorkflow(native, registry).workflow.edges[0].source.port,
    grouped.arguments[grouped.outputs[0]].port_id
  )
  grouped.arguments[grouped.outputs[0]].port_id = 'missing'
  assert.throws(() => flattenGroups(native.workflow, registry), {
    code: 'invalid_edge',
  })
  assert.throws(() => saveWorkflow(native, registry), { code: 'invalid_edge' })
  assert.deepEqual(
    Object.values(flat.edges)
      .map((e) => [e.source, e.source_output, e.target])
      .sort(),
    [
      ['0_0_0', 0, '0_0_1'],
      ['0_0_0', 0, '1'],
    ]
  )
})

test('the manual discovery-only example returns valid replies', () => {
  const { spawnSync } = require('node:child_process')
  const { resolve } = require('node:path')
  const { validator } = require('../../../schemas/validator.cjs')
  const validate = validator('execution-service', '#/$defs/response')
  for (const operation of ['describe', 'validate']) {
    const run = spawnSync(
      process.execPath,
      [
        resolve(__dirname, '../../../examples/manual/discovery/backend.cjs'),
        'exchange',
      ],
      {
        input: JSON.stringify({ version: 1, operation }),
        encoding: 'utf8',
      }
    )
    assert.equal(run.status, 0, run.stderr)
    const reply = JSON.parse(run.stdout)
    assert.ok(validate(reply), JSON.stringify(validate.errors))
    assert.equal(reply.operation, operation)
    if (operation === 'describe') {
      assert.deepEqual(reply.result.__backend.operations, ['describe'])
      assert.deepEqual(reply.result['sample::Inspect'], {
        inputs: {},
        outputs: {},
      })
    } else {
      assert.equal(reply.error.code, 'unsupported_operation')
    }
  }
})

test('configuration IDs survive a moved leaf, both directions, groups and named families', () => {
  const {
    configurationPortId,
    editorDefinitions,
  } = require('../../../protocol/workflow.mjs')
  const path = ['Domain', 'Initial refinement']
  assert.equal(
    configurationPortId(
      path,
      new Set(['initial_refinement', 'initial_refinement_2'])
    ),
    'initial_refinement_3'
  )
  const sig = {
    settings: {
      inputs: {},
      outputs: {},
      dynamic_ports: {
        inputs: { type: 'double', binding: 'name', label: 'Value' },
      },
    },
  }
  const registry = canvasRegistry({
    __backend: { id: 'independent' },
    settings: sig.settings,
  })
  const port = { type: 'int', configuration_path: path }
  const sensor = { port_id: 'sample', name: 'Sensor', type: 'double' }
  const settings = {
    kind: 'registered',
    type: 'settings',
    instance_ports: {
      inputs: [sensor, { ...port, port_id: 'set', name: 'Set level' }],
      outputs: [{ ...port, port_id: 'read', name: 'Read level' }],
    },
  }
  const group = {
    kind: 'group',
    inputs: { level: { node: '0', port: 'set' } },
    outputs: { current: { node: '0', port: 'read' } },
    workflow: { nodes: { 0: settings }, edges: {} },
  }
  const doc = {
    version: 1,
    registry: 'opaque',
    registries: { opaque: sig },
    workflow: {
      nodes: { 0: group, 1: settings },
      edges: {
        0: {
          source: { node: '0', port: 'current' },
          target: { node: '1', port: 'set' },
        },
      },
    },
  }
  const { validator } = require('../../../schemas/validator.cjs')
  assert.equal(validator('workflow-v1')(doc), true)
  const renamed = ['Solver', 'Levels']
  for (const definitions of [
    registry,
    editorDefinitions(doc, { __backend: registry.__backend }),
  ]) {
    const edited = openWorkflow(doc, definitions, true).network
    const node = edited.workflow.nodes[0].value.workflow.nodes[0]
    const [leaf] = node.configuration_exposures.exposures
    assert.deepEqual([leaf.input_port_id, leaf.output_port_id], ['set', 'read'])
    leaf.path = renamed
    const saved = saveWorkflow(edited, definitions)
    assert.equal(validator('workflow-v1')(saved), true)
    assert.deepEqual(saved.workflow.edges, doc.workflow.edges)
    const outer = saved.workflow.nodes[0]
    assert.deepEqual(outer.inputs, group.inputs)
    assert.deepEqual(outer.outputs, group.outputs)
    const { inputs, outputs } = outer.workflow.nodes[0].instance_ports
    assert.deepEqual(inputs, [
      sensor,
      { ...settings.instance_ports.inputs[1], configuration_path: renamed },
    ])
    assert.deepEqual(outputs, [
      { ...settings.instance_ports.outputs[0], configuration_path: renamed },
    ])
    const reopened = openWorkflow(saved, definitions, true).network
    assert.deepEqual(
      saveWorkflow(reopened, definitions).workflow,
      saved.workflow
    )
    const native = openWorkflow(saved, registry).network
    const flat = flattenGroups(native.workflow, registry)
    assert.deepEqual(
      nativeGroups(native.workflow, nativeRegistry(registry)),
      flat
    )
    assert.equal(
      native.workflow.nodes[0].arguments[native.workflow.nodes[0].outputs[0]]
        .port_id,
      JSON.stringify(['0', renamed])
    )
    assert.deepEqual(Object.values(flat.edges), [
      {
        source: '0_0',
        source_handle: 'read',
        target: '1',
        target_handle: 'set',
      },
    ])
  }
  settings.instance_ports.inputs[1].port_id = sensor.port_id
  assert.throws(() => openWorkflow(doc, registry), {
    code: 'incompatible_port',
  })
})

test('old bindings and path handles are invalid in public workflows and native imports', () => {
  const { validator } = require('../../../schemas/validator.cjs')
  const node = { type: 'settings' }
  const inner = { workflow: { nodes: { 0: node }, edges: {} } }
  const outer = {
    workflow: {
      nodes: { 0: { type: 'network', node_type: 'network', value: inner } },
      edges: {},
    },
  }
  const doc = {
    version: 1,
    registry: 'r',
    registries: { r: { settings: { inputs: {}, outputs: {} } } },
    workflow: {
      nodes: { 0: { kind: 'registered', type: 'settings' } },
      edges: {},
    },
  }
  const registry = canvasRegistry({
    __backend: { id: 'r' },
    settings: { inputs: {}, outputs: {} },
  })
  assert.equal(validator('network')(outer), true)
  for (const key of ['parameter_bindings', 'configuration_exposures']) {
    node[key] = doc.workflow.nodes[0][key] = { exposures: [] }
    assert.equal(validator('network')(outer), false)
    assert.equal(validator('workflow-v1')(doc), false)
    assert.throws(() => openWorkflow(doc, registry, true), {
      code: 'invalid_network',
    })
    delete node[key]
    delete doc.workflow.nodes[0][key]
  }
  inner.workflow.edges[0] = {
    source: 0,
    source_output: 0,
    target: 0,
    target_handle: 'parameter-input-%5B%22value%22%5D',
  }
  assert.equal(validator('network')(outer), false)
})

test('allocation reserves declared and explicit IDs independently per direction', () => {
  const { configurationInstancePorts } = require('../../../protocol/workflow.mjs')
  const first = { path: ['A', 'Level'], type: 'int', input: true, output: true }
  const second = { ...first, path: ['B', 'Level'], input_port_id: 'level_2' }
  const reserved = { inputs: ['level'] }
  const ids = ({ port_id }) => port_id
  const ports = configurationInstancePorts([first, second], reserved)
  assert.deepEqual(ports.inputs.map(ids), ['level_3', 'level_2'])
  assert.deepEqual(ports.outputs.map(ids), ['level', 'level_2'])
  assert.throws(
    () => configurationInstancePorts([second], { inputs: ['level_2'] }),
    { code: 'incompatible_port' }
  )
  assert.throws(() => configurationInstancePorts([second, second]), {
    code: 'incompatible_port',
  })
})

test('empty resource bindings retain ownership without copying registry metadata', () => {
  const type = 'std::string'
  const definition = {
    type,
    node_type: 'elementary_constructor',
    inputs: {},
    outputs: { result: { name: 'result', type } },
  }
  const registry = { __backend: { id: 'r' }, [type]: definition }
  for (const explicit of [true, false]) {
    if (!explicit)
      definition.parameter_resource = { target_type: 'mock', resource_id: 'r' }
    const node = {
      type,
      value: 'settings.prm',
      parameter_resource: explicit || definition.parameter_resource,
    }
    const saved = saveWorkflow(
      { workflow: { nodes: { 0: node }, edges: {} } },
      registry
    )
    assert.equal(
      saved.workflow.nodes[0].parameter_resource,
      explicit || undefined
    )
    const editor = openWorkflow(saved, registry, true).network
    assert.deepEqual(editor.workflow.nodes[0].parameter_bindings, {
      exposures: [],
    })
    assert.deepEqual(saveWorkflow(editor, registry).workflow, saved.workflow)
  }
})
