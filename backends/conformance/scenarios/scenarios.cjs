// Register the same black-box checks with node:test or Vitest. No backend imports.
const assert = require('node:assert/strict')
const { isDeepStrictEqual } = require('node:util')
const { exerciseCapabilities, complete } = require('./capabilities.cjs')
const { checkExchange, revision, validates } = require('../client.cjs')
const { pauseAndResume, cancelActive } = require('./controls.cjs')
const { configurationDiagnostic } = require('../../../schemas/validator.cjs')

function elementaryGraph(registry) {
  const { id } = registry.__backend
  const { inputs, outputs } = registry.int
  return {
    version: 1,
    registry: id,
    registries: { [id]: { int: { inputs, outputs } } },
    workflow: {
      nodes: {
        0: { kind: 'registered', type: 'int', id: 'a/b', value: '4' },
        1: { kind: 'registered', type: 'int', id: 'b.1', value: '2' },
      },
      edges: {
        0: {
          source: { node: 'a/b', port: 'result' },
          target: { node: 'b.1', port: 'value' },
        },
      },
    },
  }
}

function registerConformance(test, name, connect, extraScenarios) {
  function scenario(id, operations, run, profile = 'minimal') {
    test(name + ' / ' + id, async (t) => {
      const adapter = await connect(t, profile)
      const completed = new Set()
      const send = async (operation, args) => {
        const request = { version: 1, operation, ...args }
        validates('execution-service', request, '#/$defs/request')
        const response = await adapter.exchange(structuredClone(request))
        return checkExchange(request, response)
      }
      const result = async (operation, args) => {
        const reply = await send(operation, args)
        assert.ok('result' in reply, JSON.stringify(reply.error))
        completed.add(operation)
        return reply.result
      }
      const reject = async (op, args, expected) => {
        const reply = await send(op, args)
        assert.ok(reply.error?.message, op + ' should have failed')
        if (expected) assert.equal(reply.error.code, expected)
        assert.notEqual(reply.error.code, 'internal_error')
        assert.notEqual(reply.error.code, 'unsupported_operation')
      }
      const registry = await result('describe')
      const header = registry.__backend
      const available = header.operations ?? ['describe']
      for (const op of adapter.required)
        assert.ok(available.includes(op), 'Missing mandatory operation ' + op)
      for (const feature of adapter.requiredFeatures ?? [])
        assert.ok(
          header.features?.includes(feature),
          'Missing mandatory feature ' + feature
        )
      for (const op of operations)
        if (!available.includes(op))
          return t.skip('Optional operation absent: ' + op)
      const args = { ...revision(registry) }
      if (operations.includes('validate') || operations.includes('submit')) {
        args.network = (adapter.graph ?? elementaryGraph)(registry)
        validates('workflow-v1', args.network)
      }
      await run({
        args,
        result,
        reject,
        header,
        registry,
        adapter,
        t,
        completed,
      })
    })
  }
  extraScenarios?.(scenario)
  scenario(
    'OPS-01 advertised operations',
    ['validate', 'submit', 'status'],
    exerciseCapabilities,
    'full'
  )
  scenario('DISC-01 published configurations', [], ({ registry, header }) => {
    assert.equal(configurationDiagnostic(header), undefined)
    for (const [type, definition] of Object.entries(registry))
      if (!type.startsWith('__'))
        assert.equal(configurationDiagnostic(definition), undefined, type)
  })
  scenario(
    'CONF-01 stale settings',
    ['configure'],
    async ({ header, reject }) => {
      await reject(
        'configure',
        {
          configuration: header.configuration,
          configuration_digest: stale(header.configuration_digest),
        },
        'stale_configuration'
      )
    }
  )
  scenario(
    'CONF-02 check without saving',
    ['configure'],
    async ({ header, result, adapter, t }) => {
      if (!header.features?.includes('configure_validation'))
        return t.skip('Optional configure_validation absent')
      const configuration = structuredClone(header.configuration)
      adapter.editDraft?.(configuration)
      const draft = {
        configuration,
        configuration_digest: header.configuration_digest,
        validate_only: true,
      }
      assert.deepEqual(await result('configure', draft), {
        valid: true,
        problems: [],
      })
      if (adapter.invalidDraft) {
        const path = adapter.invalidDraft(configuration)
        const invalid = await result('configure', draft)
        assert.equal(invalid.valid, false)
        assert.ok(
          invalid.problems.some(
            (problem) =>
              problem.message.trim() && isDeepStrictEqual(problem.path, path)
          ),
          JSON.stringify(invalid)
        )
      }
      const after = (await result('describe')).__backend
      assert.deepEqual(after.configuration, header.configuration)
      assert.equal(after.configuration_digest, header.configuration_digest)
      assert.equal(after.registry_digest, header.registry_digest)
    }
  )
  scenario(
    'GRAPH-01 connected integers',
    ['validate'],
    async ({ args, result }) => {
      assert.equal((await result('validate', args)).valid, true)
    }
  )
  scenario(
    'GRAPH-04 nested groups preserve path segments and connected values',
    ['validate', 'submit', 'status'],
    async ({ args, result, adapter }) => {
      const leaf = args.network.workflow
      const group = (id, workflow) => ({
        kind: 'group',
        id,
        inputs: {},
        outputs: {},
        workflow,
      })
      args.network.workflow = {
        nodes: {
          0: group('outer.dot', {
            nodes: { 0: group('inner/path', leaf) },
            edges: {},
          }),
        },
        edges: {},
      }
      args.network.extensions = { 'example.annotation': { text: 'ignored' } }
      assert.ok((await result('validate', args)).valid)
      const run = await complete(await result('submit', args), result, adapter)
      const hits = Object.values(run.nodes).filter(
        (node) => node.node_path?.at(-1) === 'b.1'
      )
      assert.equal(hits.length, 1)
      assert.deepEqual(hits[0].node_path, ['outer.dot', 'inner/path', 'b.1'])
      assert.equal(hits[0].input_value, 4)
      assert.equal(hits[0].port_values.result, 4)
    }
  )
  const invalid = {
    'missing nested port': ({ nodes, edges }) => {
      const child = nodes[1]
      nodes[1] = {
        kind: 'group',
        id: 'group',
        inputs: { value: { node: child.id, port: 'missing' } },
        outputs: {},
        workflow: { nodes: { 0: child }, edges: {} },
      }
      edges[0].target.node = 'group'
    },
    'undeclared condition': ({ nodes }) => {
      nodes[1].run_when = { path: ['value'], equals: '2' }
    },

    'missing endpoint': ({ edges }) => {
      edges[0].target.node = 'absent'
    },
    'unknown port': ({ edges }) => {
      edges[0].source.port = 'absent'
    },
    'wrong direction': ({ edges }) => {
      edges[0].target.port = 'result'
    },
    'input capacity': ({ edges }) => {
      edges[1] = structuredClone(edges[0])
    },
    cycle: ({ edges }) => {
      edges[1] = {
        source: { node: 'b.1', port: 'result' },
        target: { node: 'a/b', port: 'value' },
      }
    },
    'duplicate logical ID': ({ nodes }) => {
      nodes[1].id = nodes[0].id
    },
  }
  for (const operation of ['validate', 'submit']) {
    for (const [label, edit] of Object.entries(invalid))
      scenario(
        'GRAPH-02 ' + operation + ' rejects ' + label,
        [operation],
        async ({ args, reject }) => {
          edit(args.network.workflow)
          await reject(operation, args)
        }
      )
    scenario(
      'GRAPH-03 ' + operation + ' rejects unsupported requirement',
      [operation],
      async ({ args, reject }) => {
        args.network.required_features = ['unavailable-test-feature']
        await reject(operation, args, 'unsupported_feature')
      }
    )
    scenario(
      'REV-01 ' + operation + ' rejects stale configuration',
      [operation],
      async ({ args, reject }) => {
        args.configuration_digest = stale(args.configuration_digest)
        await reject(operation, args, 'stale_configuration')
      }
    )
  }
  scenario(
    'RUN-01 identical retry and conflicting reuse',
    ['submit'],
    async ({ args, result, reject }) => {
      args.request_key = 'retry-1'
      const first = await result('submit', args)
      assert.equal((await result('submit', args)).run_id, first.run_id)
      args.network.workflow.nodes[0].value = '5'
      await reject('submit', args, 'request_conflict')
    }
  )
  scenario('RUN-02 fresh submissions', ['submit'], async ({ args, result }) => {
    const first = await result('submit', args)
    assert.notEqual((await result('submit', args)).run_id, first.run_id)
  })
  scenario('RUN-03 unknown consent', ['submit'], async ({ args, reject }) => {
    await reject(
      'submit',
      { ...args, accept_partial: 'no-offer' },
      'invalid_consent'
    )
  })
  scenario(
    'RUN-04 revisions, logical paths, effective values and terminal stability',
    ['submit', 'status'],
    async ({ args, result, adapter }) => {
      const current = await complete(
        await result('submit', args),
        result,
        adapter
      )
      const query = { run_id: current.run_id }
      const sink = Object.values(current.nodes).find(
        (node) => node.node_path?.length === 1 && node.node_path[0] === 'b.1'
      )
      assert.equal(sink?.input_value, 4)
      assert.equal(sink?.port_values.result, 4)
      assert.deepEqual(await result('status', query), current)
    }
  )
  scenario(
    'CTRL-01 pause an active run and resume the waiting stage',
    ['submit', 'status', 'pause', 'resume'],
    pauseAndResume,
    'controls'
  )
  scenario(
    'CTRL-02 cancel an active run and observe the terminal outcome',
    ['submit', 'status', 'cancel'],
    cancelActive,
    'controls'
  )
  scenario('RUN-05 unknown run', ['status'], async ({ reject }) => {
    await reject('status', { run_id: 'run-' + '0'.repeat(32) }, 'unknown_run')
  })
}
function stale(digest) {
  return 'sha256:' + (digest.endsWith('0') ? '1' : '0').repeat(64)
}
module.exports = { registerConformance }
