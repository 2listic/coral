const assert = require('node:assert/strict')
const test = require('node:test')
const { execFileSync } = require('node:child_process')
const {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
} = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { prepare } = require('./nodeWorkflow.cjs')
const { definitions, leaf } = require('./definitions.cjs')

test('a checkout without the client can discover, validate and reject saved workflows', (t) => {
  const root = join(__dirname, '../..')
  const isolated = mkdtempSync(join(tmpdir(), 'coral-mock-'))
  t.after(() => rmSync(isolated, { recursive: true, force: true }))
  function stage(folder, filter) {
    mkdirSync(join(isolated, folder), { recursive: true })
    for (const file of readdirSync(join(root, folder)).filter(filter))
      copyFileSync(join(root, folder, file), join(isolated, folder, file))
  }
  cpSync(join(root, 'schemas'), join(isolated, 'schemas'), { recursive: true })
  stage('protocol', (file) => /^mock.*\.mjs$/.test(file))
  stage('test_files/conformance', (file) => file === 'schemas.cjs')
  stage(
    'test_files/protocol-mock',
    (file) => file.endsWith('.cjs') && !file.endsWith('.test.cjs')
  )
  function exchange(operation, fields = {}) {
    return JSON.parse(
      execFileSync(
        process.execPath,
        ['test_files/protocol-mock/backend.cjs', 'exchange'],
        {
          cwd: isolated,
          env: {
            ...process.env,
            XDG_CONFIG_HOME: isolated,
            NODE_PATH: join(root, 'node_modules'),
          },
          input: JSON.stringify({ version: 1, operation, ...fields }),
        }
      )
    )
  }
  const { configuration_digest, registry_digest } =
    exchange('describe').result.__backend
  const network = structuredClone(require('./example-workflow.json'))
  const request = { network, configuration_digest, registry_digest }
  assert.equal(exchange('validate', request).result.valid, true)
  network.registries.demo['mock::LocalFile'].inputs['Produced by'].type =
    'obsolete'
  for (const operation of ['validate', 'submit']) {
    const { error } = exchange(operation, request)
    assert.equal(error.code, 'incompatible_port')
    assert.deepEqual(error.node_path, ['signal'])
  }
})

test('native group slots resolve only declared child endpoints', () => {
  const registry = definitions({ Greeting: leaf('hello') })
  const task = { type: 'mock::Executable' }
  const group = {
    type: 'coral::Network',
    node_type: 'network',
    arguments: [
      {
        port_id: '["3","After"]',
        name: 'Before',
        type: 'mock::dependency',
        connection_type: 'input',
      },
      {
        port_id: '["3","Completed"]',
        name: 'Done',
        type: 'mock::dependency',
        connection_type: 'output',
      },
    ],
    inputs: [0],
    outputs: [1],
    value: { workflow: { nodes: { 3: task }, edges: {} } },
  }
  const workflow = {
    nodes: { 0: task, 1: group, 2: task },
    edges: {
      0: { source: 0, source_output: 0, target: 1, target_input: 0 },
      1: { source: 1, source_output: 0, target: 2, target_input: 0 },
    },
  }
  const plan = prepare({ workflow }, registry, {})
  assert.deepEqual(plan.work, ['0', '1_3', '2'])
  assert.deepEqual(plan.dependents, { 0: ['1_3'], '1_3': ['2'] })
  group.arguments[0].port_id = '["3","missing"]'
  assert.throws(() => prepare({ workflow }, registry, {}), {
    code: 'invalid_edge',
  })
})
