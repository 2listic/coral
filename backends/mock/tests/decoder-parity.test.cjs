const assert = require('node:assert/strict')
const test = require('node:test')
const { definitions, leaf } = require('../src/definitions.cjs')
const { prepare } = require('../src/nodeWorkflow.cjs')
const { decodeMock, nativeGroups } = require('../src/mockDecode.mjs')
const { flattenGroups, openWorkflow } = require('../../../protocol/workflow.mjs')

test('a transparent group leaves unrelated named value links intact', () => {
  const registry = definitions({ Greeting: leaf('hello') })
  const workflow = {
    nodes: { 0: { type: 'int', value: '7' }, 1: { type: 'int', value: '1' } },
    edges: {
      0: { source: 0, source_output: 0, target: 1, target_handle: 'value' },
    },
  }
  assert.equal(prepare({ workflow }, registry, {}).nodes[1].input_value, 7)
  workflow.nodes[2] = {
    type: 'coral::Network',
    node_type: 'network',
    value: {
      workflow: { nodes: { 0: { type: 'int', value: '3' } }, edges: {} },
    },
  }
  const editor = flattenGroups(workflow, registry)
  assert.deepEqual(nativeGroups(workflow, registry), editor)
  assert.equal(prepare({ workflow }, registry, {}).nodes[1].input_value, 7)
  // Named literal overrides do not occupy a numbered group input.
  workflow.edges[0] = {
    source: 0,
    source_output: 0,
    target: 2,
    target_input: 0,
  }
  assert.throws(() => nativeGroups(workflow, registry), {
    code: 'invalid_edge',
  })
})

test('an open schema accepts user settings without a default in both decoders', () => {
  const registry = {
    __backend: { id: 'mock' },
    settings: {
      type: 'settings',
      node_type: 'void_function',
      inputs: [],
      outputs: [],
      arguments: [],
      configuration_schema: { type: 'object', additionalProperties: true },
      configuration: { existing: leaf('default') },
    },
  }
  const document = {
    version: 1,
    registry: 'mock',
    registries: { mock: { settings: { inputs: {}, outputs: {} } } },
    workflow: {
      nodes: {
        0: {
          kind: 'registered',
          type: 'settings',
          configuration: { existing: 'edited', user: { count: 7 } },
        },
      },
      edges: {},
    },
  }
  const editor = openWorkflow(document, registry, true).network
  const mock = decodeMock(document, registry).network
  const checked = (network) =>
    prepare(network, registry, {}, document.registries).effective[0]
  const expected = checked(editor)
  assert.equal(expected.existing.default_value, 'default')
  assert.equal(expected.user.count.value, '7')
  assert.deepEqual(checked(mock), expected)
})
