// Check the installed SDK through the platform's public exchange suite.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { resolve } = require('node:path')
const { registerConformance } = require('../scenarios/scenarios.cjs')
const { orchestrator } = require('../adapters/orchestrator.cjs')
const { leaf, complete } = require('../scenarios/capabilities.cjs')
const { validates } = require('../client.cjs')

function signature({ inputs, outputs, dynamic_ports }) {
  return { inputs, outputs, ...(dynamic_ports && { dynamic_ports }) }
}

const stage = 'orchestrator::Delegated'
for (const [id, file] of [
  ['dealii', process.env.CORAL_DEALII_PLUGIN],
  ['contract', process.env.CORAL_CONTRACT_PLUGIN],
]) {
  const target = {
    binary: leaf(resolve(process.env.CORAL_CPP_BINARY)),
    plugin: leaf(resolve(file)),
    plugin_id: leaf(id),
  }
  registerConformance(
    test,
    id,
    (t, profile) => orchestrator(t, profile, target),
    (scenario) => {
      scenario(
        'PORTS-01 typed edges and execution',
        ['validate', 'submit', 'status'],
        async ({ registry, args, result, reject, adapter }) => {
          const definition = registry[stage]
          assert.ok(
            definition,
            JSON.stringify(registry.__backend.unavailable_targets)
          )
          const child = definition.value.registry
          validates('registry', child)
          assert.equal(child.__backend.type_matching, 'coral-cpp')
          const types =
            id === 'contract'
              ? ['int', 'twice', 'check']
              : ['std::string', 'std::ofstream']
          const ports = id === 'contract' ? ['input', 'value'] : ['file_name']
          const nodes = {}
          const edges = {}
          const signatures = {}
          for (const [i, type] of types.entries()) {
            assert.equal(Object.hasOwn(child[type], 'type'), false)
            assert.equal(Object.hasOwn(child[type], 'arguments'), false)
            signatures[type] = signature(child[type])
            nodes[i] = { kind: 'registered', type }
            if (i)
              edges[i] = {
                source: { node: String(i - 1), port: 'result' },
                target: { node: String(i), port: ports[i - 1] },
              }
          }
          nodes[0].value = id === 'contract' ? '21' : 'sample.txt'
          if (id === 'contract') {
            const factory = signatures[types[1]]
            assert.equal(factory.outputs.result.name, 'Doubled measurement')
            assert.ok(
              factory.outputs.result.bases.includes(
                signatures[types[2]].inputs.value.type
              )
            )
            assert.equal(factory.inputs.input.min_connections, 1)
          }
          args.network = {
            version: 1,
            registry: 'root',
            registries: {
              root: { [stage]: signature(definition) },
              child: signatures,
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
          validates('workflow-v1', args.network)
          assert.equal((await result('validate', args)).valid, true)
          const run = await complete(
            await result('submit', args),
            result,
            adapter
          )
          assert.deepEqual(await result('status', { run_id: run.run_id }), run)
          for (const i of Object.keys(nodes))
            assert.ok(
              Object.values(run.nodes).some(
                (n) =>
                  n.state === 'succeeded' &&
                  n.node_path.length === 2 &&
                  n.node_path[0] === '0' &&
                  n.node_path[1] === i
              )
            )
          // A missing provider and an incompatible one are distinct failures.
          const first = edges[1]
          delete edges[1]
          for (const op of ['validate', 'submit'])
            await reject(op, args, 'invalid_edge')
          edges[1] = first
          if (id === 'contract') edges[2].source.node = '0'
          else {
            signatures.int = signature(child.int)
            nodes[0] = { kind: 'registered', type: 'int', value: '21' }
          }
          validates('workflow-v1', args.network)
          for (const op of ['validate', 'submit'])
            await reject(op, args, 'invalid_edge')
        }
      )
    }
  )
}
