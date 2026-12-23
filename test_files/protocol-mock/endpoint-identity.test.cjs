const assert = require('node:assert/strict')
const test = require('node:test')
const { prepare } = require('./nodeWorkflow.cjs')
const {
  canvasRegistry,
  publicRegistry,
} = require('../../protocol/registry.mjs')
const {
  openWorkflow,
  saveWorkflow,
  flattenGroups,
} = require('../../protocol/workflow.mjs')

test('different declarations on the same pass-through ID survive editing', () => {
  const definition = {
    node_type: 'function',
    type: 'sample',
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
  assert.deepEqual(publicRegistry(registry).sample, definition)
  const workflow = { nodes: { 0: { type: 'sample' } }, edges: {} }
  assert.throws(
    () => prepare({ backend: { id: 'independent' }, workflow }, registry, {}),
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
    source: { type: 'source', ...sig.source },
    sink: { type: 'sink', ...sig.sink },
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
  const { validator } = require('../conformance/schemas.cjs')
  const validate = validator('execution-service', '#/$defs/response')
  for (const operation of ['describe', 'validate']) {
    const run = spawnSync(
      process.execPath,
      [
        resolve(__dirname, '../../examples/manual/discovery/backend.cjs'),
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
      assert.equal(reply.result['sample::Inspect'].type, 'sample::Inspect')
    } else {
      assert.equal(reply.error.code, 'unsupported_operation')
    }
  }
})
