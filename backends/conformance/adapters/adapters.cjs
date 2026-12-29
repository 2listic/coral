// Explicit opt-in. A missing executable or unavailable plugin must fail the run.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { isDeepStrictEqual } = require('node:util')
const { resolve } = require('node:path')
const { leaf, complete } = require('../scenarios/capabilities.cjs')
const { validates } = require('../client.cjs')
const { orchestrator } = require('./orchestrator.cjs')
const { registerConformance } = require('../scenarios/scenarios.cjs')

const stage = 'orchestrator::Delegated'
function pathSetting(name) {
  assert.ok(process.env[name], 'Set ' + name + ' to run the adapter suite')
  return leaf(resolve(process.env[name]))
}

function signature({ inputs, outputs, dynamic_ports }) {
  return { inputs, outputs, ...(dynamic_ports && { dynamic_ports }) }
}

// Each case contains the source type, destination type and destination port.
const connections = {
  'coral-cpp': {
    compatible: ['std::string', 'std::ofstream', 'file_name'],
    incompatible: ['int', 'double', 'value'],
  },
  'coral-python': {
    compatible: ['int', 'print_number', 'value'],
    incompatible: ['str', 'print_number', 'value'],
  },
}

function graph(registry, runtime, connection) {
  const definition = registry[stage]
  assert.ok(definition, JSON.stringify(registry.__backend.unavailable_targets))
  const child = definition.value.registry
  validates('registry', child)
  assert.equal(child.__backend.type_matching, runtime)
  const [type, destination, port] = connections[runtime][connection]
  const nodes = {
    0: {
      kind: 'registered',
      type,
      value: type === 'int' ? '42' : 'sample.txt',
    },
    1: {
      kind: 'registered',
      type: destination,
      ...(destination === 'double' && { value: '1.0' }),
    },
  }
  const edges = {
    0: { source: { node: '0', port: 'result' }, target: { node: '1', port } },
  }
  const document = {
    version: 1,
    registry: 'root',
    registries: {
      root: { [stage]: signature(definition) },
      child: {
        [type]: signature(child[type]),
        [destination]: signature(child[destination]),
      },
    },
    workflow: {
      nodes: {
        0: {
          kind: 'delegated',
          type: stage,
          registry: 'child',
          workflow: { nodes, edges },
        },
      },
      edges: {},
    },
  }
  validates('workflow-v1', document)
  return document
}

const adapters = ['coral-cpp', 'coral-python']
const selected = process.env.CORAL_ADAPTER
if (selected !== undefined)
  assert.ok(adapters.includes(selected), 'Unknown CORAL_ADAPTER: ' + selected)

for (const runtime of selected ? [selected] : adapters) {
  const target =
    runtime === 'coral-cpp'
      ? {
          binary: pathSetting('CORAL_CPP_BINARY'),
          environment: { CORAL_PLUGIN: pathSetting('CORAL_DEALII_PLUGIN') },
        }
      : {
          binary: pathSetting('CORAL_PYTHON_BINARY'),
          environment: { CORAL_PLUGINS: leaf('math') },
        }
  registerConformance(
    test,
    runtime,
    (t, profile) => orchestrator(t, profile, target),
    (scenario) => {
      scenario(
        'SCOPE-01 delegated execution and reconnect',
        ['validate', 'submit', 'status'],
        async ({ registry, args, result, adapter }) => {
          args.network = graph(registry, runtime, 'compatible')
          assert.equal((await result('validate', args)).valid, true)
          const run = await complete(
            await result('submit', args),
            result,
            adapter
          )
          assert.deepEqual(await result('status', { run_id: run.run_id }), run)
          for (const path of [['0'], ['0', '0'], ['0', '1']]) {
            const records = Object.values(run.nodes).filter((node) =>
              isDeepStrictEqual(node.node_path, path)
            )
            assert.equal(records.length, 1, JSON.stringify(run.nodes))
            assert.equal(records[0].state, 'succeeded')
          }
        }
      )
      scenario(
        'SCOPE-03 delegated primitive value ports',
        [],
        ({ registry }) => {
          const child = registry[stage]?.value?.registry
          assert.ok(
            child,
            JSON.stringify(registry.__backend.unavailable_targets)
          )
          validates('registry', child)
          const type = runtime === 'coral-cpp' ? 'unsigned int' : 'int'
          const literal = child[type]
          assert.ok(literal, stage + ' did not publish ' + type)
          assert.equal(literal.outputs.result?.type, type)
          assert.equal(literal.inputs.value?.type, type)
          assert.deepEqual(literal.inputs.value.configuration_path, ['value'])
        }
      )
      for (const op of ['validate', 'submit']) {
        scenario(
          'SCOPE-02 ' + op + ' rejects incompatible child types',
          [op],
          async ({ registry, args, reject }) => {
            args.network = graph(registry, runtime, 'incompatible')
            await reject(op, args, 'invalid_edge')
          }
        )
      }
    }
  )
}
