// Exercise a newly built SDK plugin through the same stdio tools as an agent.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')
const root = resolve(__dirname, '../../..')
const { Client } = require('@modelcontextprotocol/client')
const { StdioClientTransport } = require('@modelcontextprotocol/client/stdio')
const [command, script] = require('../orchestrator-command.cjs')
const { leaf } = require('../scenarios/capabilities.cjs')

test(
  'Discover, compose and run an external C++ plugin through MCP',
  { timeout: 120000 },
  async (t) => {
    const home = mkdtempSync(join(tmpdir(), 'coral-plugin-'))
    const profile = join(home, 'profile.json')
    const client = new Client({ name: 'coral-plugin-test', version: '1' })
    t.after(async () => {
      await client.close()
      rmSync(home, { recursive: true, force: true })
    })
    writeFileSync(
      profile,
      JSON.stringify({
        backend: { id: 'orchestrator' },
        configuration: {
          General: { runs_directory: leaf(join(home, 'records')) },
          Hosts: {
            local: { connection: leaf('Local'), root: leaf(home) },
          },
          Executables: {
            Sample: {
              kind: leaf('V1 compatible backend'),
              transport: leaf('CLI'),
              node_id: leaf('Sample'),
              target: leaf('local'),
              binary: leaf(resolve(process.env.CORAL_CPP_BINARY)),
              environment: {
                CORAL_PLUGIN: leaf(resolve(process.env.CORAL_CONTRACT_PLUGIN)),
              },
            },
          },
        },
      })
    )
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          join(root, 'dist-electron/tools/workflow-mcp/server.mjs'),
          '--backend',
          resolve(command),
          '--backend-arg',
          script,
          '--configuration',
          profile,
        ],
        env: {
          ...process.env,
          HOME: home,
          XDG_CONFIG_HOME: home,
          XDG_STATE_HOME: home,
        },
      })
    )
    async function call(name, args) {
      const reply = await client.callTool({ name, arguments: args })
      assert.ok(!reply.isError, JSON.stringify(reply.content))
      return reply.structuredContent
    }

    const stage = 'orchestrator::Sample'
    const { child_scope: scope } = await call('describe_node', { type: stage })
    const { nodes } = await call('search_nodes', { scope })
    assert.ok(
      !nodes.some((n) => ['abstract', 'output_only'].includes(n.node_type))
    )
    const scale = 'math.scale'
    const constructor = 'math.Multiplier'
    const apply = 'math.apply'
    const twice = 'twice'
    const check = 'check'
    for (const id of [scale, constructor, apply, twice, check])
      assert.ok(nodes.some((n) => n.type === id))
    const describe = async (type) =>
      (await call('describe_node', { scope, type })).definition
    const matches = await call('search_nodes', {
      scope,
      query: 'multiply a scalar',
    })
    assert.deepEqual(
      matches.nodes.map((node) => node.type),
      [scale]
    )
    const category = await call('search_nodes', { scope, query: 'mathematics' })
    assert.deepEqual(
      category.nodes.map((node) => node.type).sort(),
      [apply, constructor, scale, twice].sort()
    )
    const variant = await call('search_nodes', {
      scope,
      query: 'configured factor',
    })
    assert.deepEqual(
      variant.nodes.map((node) => node.type),
      [apply]
    )
    assert.equal(variant.nodes[0].overload_group, 'Measure')
    assert.equal(variant.nodes[0].variant_name, 'Configured factor')
    const operation = await describe(scale)
    assert.equal(operation.display_name, 'Scale a value')
    assert.equal(
      operation.description,
      'Multiply a scalar by a constant factor'
    )
    assert.equal(operation.palette_section, 'Mathematics')
    assert.equal(operation.inputs.value.name, 'Value to scale')
    assert.equal(operation.inputs.factor.name, 'Multiplication factor')
    assert.equal(operation.outputs.result.name, 'Scaled value')
    const factory = await describe(constructor)
    assert.equal(factory.outputs.multiplier.type, constructor)
    assert.equal(factory.inputs.factor.type, 'int')
    const method = await describe(apply)
    assert.equal(method.node_type, 'const_method')
    assert.equal(method.inputs.multiplier.type, constructor)
    assert.deepEqual(Object.keys(method.outputs), ['measurement'])
    const double = await describe(twice)
    assert.equal(method.overload_group, 'Measure')
    assert.equal(double.overload_group, method.overload_group)
    assert.equal(method.variant_name, 'Configured factor')
    assert.equal(double.variant_name, 'Double')
    const output = double.outputs.result
    assert.equal(method.outputs.measurement.type, output.type)
    assert.equal(output.name, 'Doubled measurement')
    assert.ok(output.bases.includes((await describe(check)).inputs.value.type))

    // The backend selects types by registry scope. Editing selects instances by path.
    const path = ['stage']
    let { document } = await call('add_workflow_node', {
      type: stage,
      id: 'stage',
    })
    for (const [type, id, value] of [
      ['int', 'input', '7'],
      ['int', 'fallback', '11'],
      ['int', 'factor', '3'],
      [scale, 'scale'],
      [twice, 'twice'],
      [check, 'check'],
      ['int', 'two', '2'],
      [constructor, 'factory'],
      [apply, 'apply'],
      [check, 'check_method'],
    ]) {
      const settings = value === undefined ? undefined : { value }
      document = (
        await call('add_workflow_node', { document, path, type, id, settings })
      ).document
    }
    for (const [from, to, port, sourcePort = 'result'] of [
      ['input', 'fallback', 'value'],
      ['fallback', 'scale', 'value'],
      ['factor', 'scale', 'factor'],
      ['scale', 'twice', 'input'],
      ['twice', 'check', 'value'],
      ['two', 'factory', 'factor'],
      ['factory', 'apply', 'multiplier', 'multiplier'],
      ['scale', 'apply', 'input'],
      ['apply', 'check_method', 'value', 'measurement'],
    ]) {
      document = (
        await call('connect_workflow_ports', {
          document,
          path,
          source: { node: from, port: sourcePort },
          target: { node: to, port },
        })
      ).document
    }
    // The client supplied only node and port IDs. The server recorded
    // the complete offline signature in the scope of the placed stage.
    const stageNode = Object.values(document.workflow.nodes).find(
      (node) => node.type === stage
    )
    const registry = document.registries[stageNode.registry]
    assert.deepEqual(registry[scale].inputs, operation.inputs)
    assert.deepEqual(registry[scale].outputs, operation.outputs)
    assert.deepEqual(registry[constructor].outputs, factory.outputs)
    assert.deepEqual(registry[apply].inputs, method.inputs)
    assert.deepEqual(registry[apply].outputs, method.outputs)
    const saved = registry[twice]
    assert.equal(saved.outputs.result.type, output.type)
    assert.equal(saved.inputs.input.type, 'int')
    assert.ok(!Object.hasOwn(saved, 'type'))
    assert.equal(
      (await call('validate_workflow', { document })).result.valid,
      true
    )
    let { result } = await call('submit_workflow', {
      document,
      request_key: 'answer',
    })
    while (
      !['succeeded', 'failed', 'cancelled'].includes(result.state) &&
      !t.signal.aborted
    ) {
      await delay(250)
      result = (await call('inspect_workflow_run', { run_id: result.run_id }))
        .result
    }
    assert.equal(result.state, 'succeeded', JSON.stringify(result))
    for (const id of ['check', 'check_method']) {
      assert.ok(
        Object.values(result.nodes).some(
          (n) => n.node_path?.[1] === id && n.state === 'succeeded'
        )
      )
    }
  }
)
