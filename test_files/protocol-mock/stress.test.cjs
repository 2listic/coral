const assert = require('node:assert/strict')
const { existsSync, readdirSync } = require('node:fs')
const { join } = require('node:path')
const test = require('node:test')
const { fixture, read, revision, validates } = require('./client.cjs')
const { validator, schemaNames } = require('../conformance/schemas.cjs')
const { leaf } = require('./definitions.cjs')

test('each schema rejects a broken instance and every shipped example is classified', () => {
  const folder = join(__dirname, '../../schemas/examples')
  const examples = {
    'dashboard-v1': 'dashboard-v1',
    'describe-reply': 'execution-service',
    'network-executables': 'network',
    'network-execution': 'network-execution',
    'portable-workflow': 'workflow-v1',
    'registry-coral-network': 'native-registry',
    'registry-executables': 'registry',
    registry: 'registry',
    'workflow-v1': 'workflow-v1',
  }
  assert.deepEqual(
    readdirSync(folder)
      .filter((n) => n.endsWith('.json'))
      .sort(),
    Object.keys(examples)
      .map((n) => n + '.json')
      .sort()
  )
  for (const [name, schema] of Object.entries(examples))
    validates(schema, read(join(folder, name + '.json')))
  const broken = {
    common: [
      { name: 'control', type: 'selection', choices: ['a', 'a'] },
      '#/$defs/publicPort',
    ],
    parameters: [{ x: { ...leaf('4'), value: 4 } }],
    registry: [
      { x: { type: 'x', inputs: {}, outputs: {}, supports_run_when: true } },
    ],
    'native-registry': [{ x: { type: 'x', inputs: {}, outputs: {} } }],
    'network-execution': [
      { workflow: { nodes: { 0: { type: 'x' } }, edges: {} } },
    ],
    network: [{ workflow: { nodes: { bad: { type: 'x' } }, edges: {} } }],
    'workflow-v1': [
      { ...read(join(folder, 'portable-workflow.json')), version: '1' },
    ],
    'backend-settings': [{ configuration: {} }],
    'dashboard-v1': [{ ...read(join(folder, 'dashboard-v1.json')), views: {} }],
    'frontend-settings': [{ Theme: leaf('auto') }],
    'execution-service': [
      {
        version: 1,
        operation: 'artifact',
        run_id: 'run-' + '0'.repeat(32),
        node_path: ['x'],
        name: 'x',
        offset: 1,
      },
    ],
  }
  assert.deepEqual(Object.keys(broken).sort(), [...schemaNames].sort())
  for (const [name, [value, fragment]] of Object.entries(broken))
    assert.equal(validator(name, fragment)(value), false, name)
})

const stage = (id, fields = {}) => ({
  kind: 'registered',
  type: 'mock::Executable',
  id,
  ...fields,
})
const file = (id, path) =>
  stage(id, { type: 'mock::LocalFile', configuration: { path } })
const edge = (node, port, to, input) => ({
  source: { node, port },
  target: { node: to, port: input },
})
const table = (items) => Object.fromEntries(items.map((entry, i) => [i, entry]))
const graph = (nodes, edges = []) => ({
  nodes: table(nodes),
  edges: table(edges),
})
const expose = (key, input, type = 'string', extra = {}) => ({
  path: [key],
  input,
  output: !input,
  type,
  ...extra,
})
const handle = (key, input = true) =>
  'parameter-' +
  (input ? 'input' : 'output') +
  '-' +
  encodeURIComponent(JSON.stringify([key]))
function saved(registry, nodes, edges) {
  const signatures = {}
  for (const { type } of nodes) {
    if (!type) continue
    const { inputs, outputs, dynamic_ports } = registry[type]
    signatures[type] = {
      inputs,
      outputs,
      ...(dynamic_ports && { dynamic_ports }),
    }
  }
  return {
    version: 1,
    registry: 'root',
    registries: { root: signatures },
    workflow: graph(nodes, edges),
  }
}

test('preflight and submission distinguish invalid graphs from static file feedback', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const twoWay = {
    configuration_exposures: {
      exposures: [{ ...expose('log_message', true), output: true }],
    },
  }
  const cases = [
    [
      'invalid_network',
      [
        stage('bad', {
          kind: 'delegated',
          registry: 'root',
          workflow: graph([stage('nested')]),
        }),
      ],
    ],
    ['invalid_network', [stage('bad', { type: 'mock::Child' })]],
    ['invalid_parameters', [stage('bad', { type: 'mock::Selection' })]],
    [
      'invalid_parameters',
      [
        stage('bad', {
          configuration: {},
          configuration_exposures: { exposures: [expose('missing', true)] },
        }),
      ],
    ],
    [
      'incompatible_port',
      [stage('bad', { file_outputs: [{ port_id: 'art', id: 'x' }] })],
    ],
    [
      'incompatible_port',
      [
        stage('bad', {
          file_outputs: [{ port_id: 'Completed', path: 'x.csv' }],
        }),
      ],
    ],
    [
      'invalid_parameters',
      [stage('bad'), file('a', 'x.csv'), file('b', 'x.csv')],
      [
        edge('bad', 'Artifacts', 'a', 'Produced by'),
        edge('bad', 'Artifacts', 'b', 'Produced by'),
      ],
    ],
    [
      'missing_input',
      [
        stage('bad', {
          type: 'mock::LocalFile',
          configuration: { available: false, path: 'any.dat' },
        }),
      ],
    ],
    ['invalid_parameters', [file('bad', '')]],
    [
      'invalid_parameters',
      [
        stage('bad', {
          configuration: { start: 0.1, end: 0.1 },
        }),
      ],
    ],
    [
      'incompatible_port',
      [
        stage('bad', {
          type: 'mock::Executable',
          file_inputs: ['/absolute.csv'],
        }),
      ],
    ],
    [
      'cyclic_network',
      [stage('bad', twoWay), stage('peer', twoWay)],
      [
        edge(
          'bad',
          handle('log_message', false),
          'peer',
          handle('log_message')
        ),
        edge(
          'peer',
          handle('log_message', false),
          'bad',
          handle('log_message')
        ),
      ],
    ],
    [
      'invalid_edge',
      [
        stage('bad', {
          type: 'mock::Executable',
          file_inputs: [{ port_id: 'source', path: 'in.csv' }],
        }),
      ],
    ],
    [
      'invalid_parameters',
      [
        stage('bad', {
          type: 'mock::Executable',
          run_when: { path: ['missing'], equals: 'yes' },
        }),
      ],
    ],
  ]
  for (const [code, nodes, edges] of cases) {
    const network = saved(registry, nodes, edges)
    validates('workflow-v1', network)
    for (const op of ['validate', 'submit']) {
      const error = client.rejection(
        op,
        { network, ...revision(registry) },
        code
      )
      if (code !== 'cyclic_network')
        assert.deepEqual(error.node_path, ['bad'], error.message)
    }
  }
  // A group contributes no scheduling step. Both sorts of cycle remain
  // cycles when their endpoints are resolved to the children.
  for (const [out, input] of [
    ['Completed', 'After'],
    [handle('log_message', false), handle('log_message')],
  ]) {
    const network = saved(
      registry,
      [
        stage('peer', twoWay),
        {
          kind: 'group',
          id: 'group',
          inputs: { in: { node: 'child', port: input } },
          outputs: { out: { node: 'child', port: out } },
          workflow: graph([stage('child', twoWay)]),
        },
      ],
      [edge('peer', out, 'group', 'in'), edge('group', 'out', 'peer', input)]
    )
    validates('workflow-v1', network)
    for (const op of ['validate', 'submit'])
      client.rejection(op, { network, ...revision(registry) }, 'cyclic_network')
  }
  assert.equal(existsSync(client.profile + '.runs'), false)

  // A file can tell its producer the static destination before bytes exist.
  const network = saved(
    registry,
    [
      stage('writer', {
        configuration_exposures: { exposures: [expose('log_message', true)] },
      }),
      {
        ...file('result', 'trace.csv'),
        configuration_exposures: { exposures: [expose('path', false)] },
      },
    ],
    [
      edge('writer', 'Artifacts', 'result', 'Produced by'),
      edge('result', handle('path', false), 'writer', handle('log_message')),
    ]
  )
  const args = { network, ...revision(registry) }
  assert.equal(client.result('validate', args).valid, true)
  const terminal = finish(client, client.result('submit', args))
  assert.equal(terminal.state, 'succeeded')
  const listing = client.result('logs', { run_id: terminal.run_id })
  assert.deepEqual(Object.values(listing.logs), ['trace.csv'])
})

test('delegated preflight uses child definitions and preserves exact path segments', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const id = 'A_0./左'
  const network = saved(registry, [
    stage(id, {
      kind: 'delegated',
      type: 'mock::Child',
      registry: 'child',
      workflow: graph([
        stage('scope', { type: 'std::string', value: 'child' }),
      ]),
    }),
  ])
  network.registries.child = {
    'std::string': {
      inputs: {},
      outputs: { self: { name: 'self', type: 'std::string' } },
    },
  }
  const args = { network, ...revision(registry) }
  assert.equal(client.result('validate', args).valid, true)
  const run = client.result('submit', args)
  assert.deepEqual(run.nodes['0_0'].node_path, [id, 'scope'])
  network.workflow.nodes[0].workflow.nodes[0].type = 'mock::Executable'
  for (const op of ['validate', 'submit'])
    assert.deepEqual(client.rejection(op, args, 'unknown_node').node_path, [
      id,
      'scope',
    ])
})

test('optional partial execution requires an offer and a graph-specific acknowledgement', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const partial = {
    token: 'opaque',
    unavailable: [
      ['root', 'solver'],
      ['root', 'result'],
    ],
  }
  const error = {
    code: 'partial_execution_available',
    message: 'Missing solver',
    partial,
  }
  const offer = { version: 1, operation: 'validate', error }
  validates('execution-service', offer)
  for (const invalid of [
    { ...offer, operation: 'status' },
    {
      ...offer,
      error: { ...error, partial: { ...partial, unavailable: [['a'], ['a']] } },
    },
  ])
    assert.equal(validator('execution-service')(invalid), false)
  const args = {
    ...revision(registry),
    network: saved(registry, [stage('one')]),
    accept_partial: partial.token,
  }
  client.rejection('validate', args, 'invalid_request')
  client.rejection('submit', args, 'invalid_consent')
  assert.equal(existsSync(client.profile + '.runs'), false)
})

// Reduced from dealii-X/dealii-X#53. No dataset, external worker or solver.
function human(registry, mode = 'solve', outcome = 'success') {
  const choices = ['solve', 'replay']
  const solver = (id, config = {}) =>
    stage(id, {
      configuration: {
        log_message: id + ' {start}–{end}',
        expected_inputs: {},
        output_ports: {},
        ...config,
      },
      file_inputs: [],
      file_outputs: [],
    })
  const systemic = solver('systemic', { outcome })
  const brain = solver('brain', { mode: 'replay' })
  brain.configuration_exposures = {
    exposures: [expose('mode', true, 'selection', { choices })],
  }
  brain.run_when = { path: ['mode'], equals: 'solve' }
  const liver = solver('liver')
  const lung = solver('lung')
  const alveoli = solver('alveoli')
  const nodes = [
    stage('switch', { type: 'mock::Selection', value: mode, choices }),
    systemic,
    brain,
    liver,
    lung,
    alveoli,
  ]
  const edges = [edge('switch', 'Choice', 'brain', handle('mode'))]
  for (const id of ['start', 'end']) {
    const value = id === 'start' ? 0.101 : 0.104
    nodes.push(stage(id, { type: 'double', value }))
    for (const node of [systemic, lung]) {
      node.configuration_exposures ??= { exposures: [] }
      node.configuration_exposures.exposures.push(expose(id, true, 'double'))
      edges.push(edge(id, 'self', node.id, handle(id)))
    }
  }
  function connect(writer, path, readers = []) {
    const id = writer.id + '/' + path
    const data = path === 'result.pvd' ? writer.id + '\n' : id + ' sample'
    writer.configuration.output_ports[id] = data
    nodes.push(file(id, path))
    writer.file_outputs.push({ port_id: id, path })
    edges.push(edge(writer.id, id, id, 'Produced by'))
    for (const reader of readers) {
      reader.configuration.expected_inputs[id] = data
      reader.file_inputs.push({ port_id: id, path })
      edges.push(edge(id, 'Read by', reader.id, id))
    }
  }
  connect(systemic, 'traces.csv', [brain, liver])
  connect(systemic, 'receipt.json')
  connect(lung, 'deformation.csv', [alveoli])
  for (const organ of [brain, liver, alveoli]) connect(organ, 'result.pvd')
  return saved(registry, nodes, edges)
}
const byPath = (snapshot, id) =>
  Object.values(snapshot.nodes).find(
    (n) => n.node_path.length === 1 && n.node_path[0] === id
  )
function finish(client, status) {
  const { run_id } = status
  for (let poll = 0; poll < 20; poll++) {
    const next = client.result('status', { run_id })
    assert.equal(next.run_id, run_id)
    assert.ok(next.revision > status.revision)
    if (['succeeded', 'failed'].includes(next.state)) {
      for (const op of ['status', 'cancel', 'resume', 'pause'])
        assert.deepEqual(client.result(op, { run_id }), next)
      return next
    }
    status = next
  }
  assert.fail('No terminal snapshot after 20 polls')
}

for (const variant of ['solve', 'replay', 'missing_output']) {
  test('Virtual Human | ' + variant, (t) => {
    const client = fixture(t)
    const registry = client.result('describe')
    const network = human(
      registry,
      variant === 'replay' ? 'replay' : 'solve',
      variant === 'missing_output' ? variant : 'success'
    )
    const args = { network, ...revision(registry) }
    const preflight = client.result('validate', args)
    const submitted = client.result('submit', args)
    const { run_id } = submitted
    const status = finish(client, submitted)
    const failed = variant === 'missing_output'
    assert.equal(status.state, failed ? 'failed' : 'succeeded')
    assert.equal(byPath(status, 'alveoli').state, 'succeeded')
    const outputs = client.result('outputs', { run_id })
    const names = Object.fromEntries(
      Object.entries(outputs.outputs).map(([key, list]) => [
        outputs.node_paths[key][0],
        list.map((f) => f.name).sort(),
      ])
    )
    assert.deepEqual(names, {
      lung: ['deformation.csv'],
      alveoli: ['result.pvd'],
      ...(!failed && {
        systemic: ['receipt.json', 'traces.csv'],
        liver: ['result.pvd'],
      }),
      ...(variant === 'solve' && { brain: ['result.pvd'] }),
    })
    if (failed) {
      assert.deepEqual(status.error.node_path, ['systemic/traces.csv'])
      assert.equal(
        byPath(status, 'systemic/receipt.json').outcome,
        'not_produced'
      )
      for (const id of ['brain', 'liver'])
        assert.equal(byPath(status, id).outcome, 'blocked')
      client.rejection(
        'artifact',
        { run_id, node_path: ['brain'], name: 'result.pvd', offset: 0 },
        'unknown_output'
      )
    } else if (variant === 'replay') {
      for (const snapshot of [preflight, submitted, status]) {
        assert.equal(byPath(snapshot, 'brain').outcome, 'condition_false')
        assert.equal(
          byPath(snapshot, 'brain/result.pvd').outcome,
          'dependency_skipped'
        )
      }
    } else {
      const { logs, node_paths } = client.result('logs', { run_id })
      for (const id of ['systemic', 'lung']) {
        const key = Object.keys(logs).find((k) => node_paths[k][0] === id)
        assert.equal(logs[key], id + ' 0.101–0.104')
      }
      for (const id of ['brain', 'liver']) {
        const key = Object.keys(outputs.outputs).find(
          (k) => outputs.node_paths[k][0] === id
        )
        const [{ name, media_type, artifact_revision }] = outputs.outputs[key]
        assert.equal(media_type, 'application/vnd.vtk')
        const read = { run_id, node_path: [id], name, artifact_revision }
        const chunks = []
        let offset = 0
        while (offset !== null) {
          const chunk = client.result('artifact', { ...read, offset })
          const bytes = Buffer.from(chunk.data, 'base64')
          assert.equal(chunk.artifact_revision, artifact_revision)
          if (chunk.next_offset !== null) {
            assert.ok(bytes.length > 0)
            assert.equal(chunk.next_offset, offset + bytes.length)
          }
          chunks.push(bytes)
          offset = chunk.next_offset
        }
        assert.equal(Buffer.concat(chunks).toString(), id + '\n')
      }
      const changed = structuredClone(network)
      changed.workflow.nodes[6].value = 0.102
      client.rejection(
        'status',
        { run_id, network: changed },
        'run_workflow_mismatch'
      )
      assert.deepEqual(client.result('status', { run_id, network }), status)
    }
  })
}

test('connected selection checks the entire domain, even with a valid current value', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const network = human(registry)
  network.workflow.nodes[0].choices.push('other')
  for (const op of ['validate', 'submit'])
    assert.deepEqual(
      client.rejection(op, { network, ...revision(registry) }, 'invalid_edge')
        .node_path,
      ['brain']
    )
})

test('log pages preserve Unicode, byte limits and path identity', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const message = 'Ò🫁βé'
  const network = saved(registry, [
    stage('A_./🫁', { configuration: { log_message: message } }),
  ])
  const { run_id } = finish(
    client,
    client.result('submit', { network, ...revision(registry) })
  )
  let cursor,
    text = ''
  const seen = new Set()
  do {
    const page = client.result('logs', { run_id, cursor, limit: 4 })
    const [key] = Object.keys(page.logs)
    assert.deepEqual(page.node_paths[key], ['A_./🫁'])
    assert.ok(Buffer.byteLength(page.logs[key]) <= 4)
    text += page.logs[key]
    cursor = page.next_cursor
    assert.ok(!seen.has(cursor) && seen.size < 10)
    seen.add(cursor)
  } while (cursor !== null)
  assert.equal(text, message)
  for (const bad of ['0.1', '0.999', 'bogus'])
    client.rejection('logs', { run_id, cursor: bad }, 'invalid_cursor')
  client.rejection(
    'list_workflows',
    {
      location_id: 'shared',
      configuration_digest: registry.__backend.configuration_digest,
    },
    'unsupported_operation'
  )
})

test('simultaneous clients converge on one run, one save and cancellation', async (t) => {
  const { execFile } = require('node:child_process')
  const client = fixture(t)
  const initial = client.result('describe')
  const registry = client.result('configure', {
    configuration_digest: initial.__backend.configuration_digest,
    configuration: {
      ...initial.__backend.configuration,
      Archive: leaf('true'),
    },
  })
  const exchange = (operation, fields) =>
    new Promise((resolve, reject) => {
      const request = { version: 1, operation, ...fields }
      validates('execution-service', request, '#/$defs/request')
      const child = execFile(
        process.execPath,
        [
          join(__dirname, 'backend.cjs'),
          '--configuration',
          client.profile,
          'exchange',
        ],
        { timeout: 15000 },
        (error, stdout) => {
          if (error) reject(error)
          else resolve(stdout)
        }
      )
      child.stdin.end(JSON.stringify(request))
    }).then((stdout) => {
      const response = JSON.parse(stdout)
      validates('execution-service', response, '#/$defs/response')
      assert.equal(response.operation, operation)
      return response
    })
  const network = saved(registry, [stage('one')])
  const args = { network, ...revision(registry), request_key: 'parallel' }
  const replies = await Promise.all([
    exchange('submit', args),
    exchange('submit', args),
  ])
  const { run_id } = replies[0].result
  assert.equal(replies[1].result.run_id, run_id)
  assert.deepEqual(readdirSync(client.profile + '.runs'), [run_id + '.json'])
  const controls = await Promise.all(
    ['pause', 'cancel', 'resume'].map((op) => exchange(op, { run_id }))
  )
  for (const reply of controls) assert.equal(reply.result.run_id, run_id)
  const final = client.result('status', { run_id })
  assert.equal(final.state, 'cancelled')
  assert.deepEqual(client.result('submit', args), final)
  const archive = {
    configuration_digest: args.configuration_digest,
    location_id: 'shared',
    workflow_name: 'human.json',
  }
  const { revision: expected_revision } = client.result('write_workflow', {
    ...archive,
    network,
    expected_revision: null,
  })
  const writes = await Promise.all(
    ['liver', 'lung'].map((organ) =>
      exchange('write_workflow', {
        ...archive,
        expected_revision,
        network: { ...network, extensions: { 'demo.organ': organ } },
      })
    )
  )
  assert.deepEqual(
    writes.flatMap((r) => (r.error ? [r.error.code] : [])),
    ['workflow_conflict']
  )
  const current = client.result('read_workflow', archive)
  const winner = writes.findIndex((r) => r.result)
  assert.equal(current.revision, writes[winner].result.revision)
  assert.equal(
    current.network.extensions['demo.organ'],
    ['liver', 'lung'][winner]
  )
})

test('compatible registry refresh, changed port and feature negotiation', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const network = saved(
    registry,
    [stage('a'), stage('b')],
    [edge('a', 'Completed', 'b', 'After')]
  )
  const args = {
    network,
    ...revision(registry),
    registry_digest: 'sha256:' + '1'.repeat(64),
  }
  network.extensions = { 'demo.view': { colour: 'blue' } }
  const signature = network.registries.root['mock::Executable']
  delete signature.inputs.Files
  signature.inputs.After.name = 'renamed'
  assert.equal(client.result('validate', args).valid, true)
  const { run_id } = client.result('submit', args)
  assert.deepEqual(
    client.result('status', { run_id, network }).nodes[0].node_path,
    ['a']
  )
  signature.inputs.After.type = 'not-a-dependency'
  for (const op of ['validate', 'submit'])
    assert.deepEqual(
      client.rejection(op, args, 'incompatible_port').node_path,
      ['b']
    )
  network.required_features = ['demo.unknown']
  for (const op of ['validate', 'submit'])
    client.rejection(op, args, 'unsupported_feature')
})

test('discovery is isolated, transport replies are structured and versioned', (t) => {
  const { spawnSync } = require('node:child_process')
  const { dirname } = require('node:path')
  const client = fixture(t)
  function send(input) {
    const child = spawnSync(
      process.execPath,
      [join(__dirname, 'backend.cjs'), 'exchange'],
      {
        input,
        encoding: 'utf8',
        timeout: 10000,
        env: { ...process.env, XDG_CONFIG_HOME: dirname(client.profile) },
      }
    )
    assert.equal(child.status, 0, child.stderr)
    const response = JSON.parse(child.stdout)
    validates('execution-service', response, '#/$defs/response')
    return response
  }
  const first = send(JSON.stringify({ version: 1, operation: 'describe' }))
    .result.__backend
  const second = client.result('describe').__backend
  assert.equal(first.configuration_file, true)
  assert.equal(second.configuration_file, true)
  assert.equal(first.id, second.id)
  for (const input of ['', '{', 'null', '{}{}'])
    assert.equal(send(input).error.code, 'invalid_request')
})

test('Virtual Human | refusing and renewing partial consent cannot start stale work', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const network = human(registry, 'solve', 'unavailable')
  const args = { network, ...revision(registry) }
  const offer = client.rejection(
    'validate',
    args,
    'partial_execution_available'
  ).partial
  assert.deepEqual(
    offer.unavailable.map((path) => path[0]).sort(),
    [
      'systemic',
      'systemic/traces.csv',
      'systemic/receipt.json',
      'brain',
      'liver',
      'brain/result.pvd',
      'liver/result.pvd',
    ].sort()
  )
  assert.deepEqual(
    client.rejection('submit', args, 'partial_execution_available').partial,
    offer
  )
  network.workflow.nodes[6].value = 0.102
  const afterEdit = client.rejection(
    'submit',
    { ...args, accept_partial: offer.token },
    'partial_execution_available'
  ).partial
  assert.notEqual(afterEdit.token, offer.token)
  const updated = client.result('configure', {
    configuration_digest: args.configuration_digest,
    configuration: { Greeting: leaf('new profile') },
  })
  client.rejection(
    'submit',
    { ...args, accept_partial: afterEdit.token },
    'stale_configuration'
  )
  const current = { network, ...revision(updated) }
  const fresh = client.rejection(
    'submit',
    { ...current, accept_partial: afterEdit.token },
    'partial_execution_available'
  ).partial
  assert.notEqual(fresh.token, afterEdit.token)
  assert.equal(existsSync(client.profile + '.runs'), false)
  const terminal = finish(
    client,
    client.result('submit', { ...current, accept_partial: fresh.token })
  )
  assert.equal(terminal.state, 'failed')
  for (const [id] of fresh.unavailable) {
    const node = byPath(terminal, id)
    assert.equal(node.outcome, 'excluded')
    assert.deepEqual(node.error.node_path, [id])
  }
  assert.equal(byPath(terminal, 'alveoli').state, 'succeeded')
  const outputs = client.result('outputs', { run_id: terminal.run_id })
  assert.deepEqual(Object.values(outputs.node_paths).flat().sort(), [
    'alveoli',
    'lung',
  ])
})

test('runtime measurements arrive only after the producer and are recomputed on replay', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const network = saved(
    registry,
    [
      stage('a', {
        configuration: { start: 0.25, end: 0.75 },
      }),
      stage('b', {
        type: 'mock::Scale',
        configuration: { factor: 4, offset: 1 },
      }),
    ],
    [edge('a', 'Duration', 'b', 'Sample')]
  )
  const args = { network, ...revision(registry) }
  assert.deepEqual(client.result('validate', args).nodes, {})
  const submitted = client.result('submit', args)
  const replayOf = finish(client, submitted)
  const replay = client.result('replay', { run_id: submitted.run_id })
  assert.equal(replay.source_run_id, submitted.run_id)
  for (const state of [submitted, replay]) {
    assert.equal(byPath(state, 'a').output_value, undefined)
    assert.equal(byPath(state, 'b').input_value, undefined)
  }
  for (const state of [replayOf, finish(client, replay)]) {
    assert.deepEqual(byPath(state, 'a').port_values, { Duration: 0.5 })
    assert.equal(byPath(state, 'b').input_value, 0.5)
    assert.equal(byPath(state, 'b').output_value, 3)
  }
})

test('executable template drives editor round trips and independent instances', async (t) => {
  const { openWorkflow, saveWorkflow } = await import(
    '../../protocol/workflow.mjs'
  )
  const client = fixture(t)
  const registry = client.result('describe')
  const template = registry['mock::Executable'].configuration
  const { message, ...stageTemplate } = registry['mock::Stage'].configuration
  assert.deepEqual({ ...stageTemplate, log_message: message }, template)
  assert.equal(template.wait_ms.editor.kind, 'integer')
  assert.equal(template.exit_status.editor.maximum, 255)
  assert.equal(template.log_message.editor.kind, 'text')
  assert.equal(template.run_policy.editor.kind, 'selection')
  const network = read(join(__dirname, 'example-workflow.json'))
  validates('workflow-v1', network)
  const { network: editor } = openWorkflow(network, registry, true)
  const writer = editor.workflow.nodes[0].configuration
  const reader = editor.workflow.nodes[2].configuration
  writer.log_message.value = 'producer edited é🐟'
  reader.expected_inputs.value = '{"source":"42\\n"}'
  reader.output_ports.value = '{"receipt":"réçu\\n"}'
  assert.equal(
    writer.log_message.default_value,
    template.log_message.default_value
  )
  assert.equal(reader.log_message.value, 'consumer')
  const savedDoc = saveWorkflow(editor, registry)
  const { network: reopened } = openWorkflow(
    JSON.parse(JSON.stringify(savedDoc)),
    registry,
    true
  )
  assert.equal(
    reopened.workflow.nodes[0].configuration.log_message.value,
    'producer edited é🐟'
  )
  assert.equal(
    reopened.workflow.nodes[0].configuration.log_message.default_value,
    template.log_message.default_value
  )
  assert.equal(
    reopened.workflow.nodes[2].configuration.log_message.value,
    'consumer'
  )
  const persisted = saveWorkflow(reopened, registry)
  assert.deepEqual(persisted, savedDoc)
  const args = { network: persisted, ...revision(registry) }
  assert.equal(client.result('validate', args).valid, true)
  const final = finish(client, client.result('submit', args))
  assert.equal(final.state, 'succeeded')
  assert.deepEqual(
    client.result('status', { run_id: final.run_id, network: persisted }),
    final
  )
  const logs = client.result('logs', { run_id: final.run_id })
  assert.deepEqual(Object.values(logs.logs).sort(), [
    'consumer',
    'producer edited é🐟',
  ])
  const listing = client.result('outputs', { run_id: final.run_id })
  assert.equal(Object.keys(listing.outputs).length, 2)
  const bytes = client.result('artifact', {
    run_id: final.run_id,
    node_path: ['writer'],
    name: 'signal.csv',
    offset: 0,
  })
  assert.equal(Buffer.from(bytes.data, 'base64').toString(), '42\n')
})

test('each named input checks its own expectation when two ports read one file', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const network = read(join(__dirname, 'example-workflow.json'))
  const reader = network.workflow.nodes[2]
  reader.file_inputs.push({ port_id: 'mirror', path: 'mirror.csv' })
  network.workflow.edges[4] = edge('signal', 'Read by', 'reader', 'mirror')
  reader.configuration.expected_inputs = {
    source: 'other bytes',
    mirror: '42\n',
  }
  const args = { network, ...revision(registry) }
  assert.equal(client.result('validate', args).valid, true)
  const failed = finish(client, client.result('submit', args))
  assert.equal(failed.error.code, 'input_mismatch')
  assert.deepEqual(failed.error.node_path, ['reader'])
  assert.match(failed.error.message, /source: signal[.]csv/)

  reader.configuration.expected_inputs = { source: '42\n', mirror: null }
  const final = finish(client, client.result('submit', args))
  assert.equal(final.state, 'succeeded')
})

test('port identity survives renaming and reordering with empty and Unicode bytes', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const network = read(join(__dirname, 'example-workflow.json'))
  const { nodes, edges } = network.workflow
  const writer = nodes[0]
  writer.id = 'writer.左/0'
  writer.name = 'Edited producer'
  writer.file_outputs = [
    { port_id: 'unicode', path: 'unicode.csv' },
    { port_id: 'signal', path: 'signal.csv' },
  ]
  writer.configuration.output_ports = { signal: '', unicode: '漢字🐟\n' }
  edges[0].source.node = writer.id
  nodes[0] = file('unicode data', 'unicode.csv')
  nodes[4] = writer
  edges[3] = edge(writer.id, 'unicode', 'unicode data', 'Produced by')
  nodes[2].file_inputs = [
    { port_id: 'second', path: 'unicode.csv' },
    { port_id: 'source', path: 'signal.csv' },
  ]
  nodes[2].configuration.expected_inputs = {
    source: '',
    second: '漢字🐟\n',
  }
  edges[4] = edge('unicode data', 'Read by', 'reader', 'second')
  const args = { network, ...revision(registry) }
  assert.equal(client.result('validate', args).valid, true)
  const status = finish(client, client.result('submit', args))
  assert.equal(status.state, 'succeeded')
  const { run_id } = status
  const listing = client.result('outputs', { run_id })
  const producer = Object.keys(listing.outputs).find(
    (key) => listing.node_paths[key][0] === writer.id
  )
  assert.deepEqual(listing.outputs[producer].map(({ name }) => name).sort(), [
    'signal.csv',
    'unicode.csv',
  ])
  for (const [name, expected] of [
    ['signal.csv', ''],
    ['unicode.csv', '漢字🐟\n'],
  ]) {
    const chunks = []
    let offset = 0
    let artifact_revision
    do {
      const chunk = client.result('artifact', {
        run_id,
        node_path: [writer.id],
        name,
        offset,
        artifact_revision,
      })
      chunks.push(Buffer.from(chunk.data, 'base64'))
      offset = chunk.next_offset
      artifact_revision = chunk.artifact_revision
    } while (offset !== null)
    assert.deepEqual(Buffer.concat(chunks), Buffer.from(expected))
  }
})

test('expected bytes, omitted outputs and exit status fail at the right node', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  for (const [fields, id, code] of [
    [{ exit_status: 17 }, 'writer', 'nonzero_exit'],
    [{ exit_status: 255 }, 'writer', 'nonzero_exit'],
    [{ output_ports: { signal: 'wrong bytes' } }, 'reader', 'input_mismatch'],
    [{ output_ports: '{"signal":null}' }, 'signal', 'missing_output'],
  ]) {
    const network = read(join(__dirname, 'example-workflow.json'))
    Object.assign(network.workflow.nodes[0].configuration, fields)
    const args = { network, ...revision(registry) }
    assert.ok(client.result('validate', args).valid)
    const final = finish(client, client.result('submit', args))
    assert.equal(final.state, 'failed')
    assert.equal(final.error.code, code)
    assert.deepEqual(final.error.node_path, [id])
    if (fields.exit_status)
      assert.equal(
        final.error.message,
        'Executable exited with status ' + fields.exit_status
      )
    const { logs, node_paths } = client.result('logs', { run_id: final.run_id })
    const ids = Object.keys(logs).map((key) => node_paths[key][0])
    assert.deepEqual(ids, id === 'reader' ? ['writer', 'reader'] : ['writer'])
    if (id !== 'reader')
      assert.equal(byPath(final, 'reader').outcome, 'blocked')
    assert.equal(byPath(final, 'result').outcome, 'not_produced')
    assert.equal(
      Object.values(
        client.result('outputs', { run_id: final.run_id }).node_paths
      )
        .flat()
        .includes('reader'),
      false
    )
  }
})

test('configured wait completes at its deadline or is cancelled before output', (t) => {
  let now = 100
  const client = fixture(t, { now: () => now })
  const registry = client.result('describe')
  const network = saved(
    registry,
    [
      stage('wait', {
        configuration: { wait_ms: 20, log_message: '待機 🐟' },
      }),
      file('done', 'done.txt'),
    ],
    [edge('wait', 'Artifacts', 'done', 'Produced by')]
  )
  const args = { network, ...revision(registry) }
  const { run_id } = client.result('submit', args)
  const first = client.result('status', { run_id })
  assert.equal(byPath(first, 'wait').state, 'running')
  now = 119
  assert.deepEqual(client.result('status', { run_id, network }), first)
  assert.deepEqual(client.result('outputs', { run_id }).outputs, {})
  now = 120
  const final = client.result('status', { run_id })
  assert.equal(final.state, 'succeeded')
  assert.equal(final.revision, first.revision + 1)
  assert.deepEqual(client.result('status', { run_id }), final)

  const active = { run_id: client.result('submit', args).run_id }
  assert.equal(byPath(client.result('status', active), 'wait').state, 'running')
  assert.equal(client.result('pause', active).scheduling.state, 'draining')
  client.result('cancel', active)
  now = 140
  const cancelled = client.result('status', active)
  assert.equal(cancelled.state, 'cancelled')
  assert.deepEqual(client.result('resume', active), cancelled)
  assert.deepEqual(client.result('status', active), cancelled)
  assert.deepEqual(client.result('outputs', active).outputs, {})
})

test('executable rejects invalid controls and missing port declarations before launch', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  for (const configuration of [
    { wait_ms: -1 },
    { wait_ms: 600001 },
    { exit_status: 256 },
    { exit_status: 1.5 },
    { mode: 'other' },
    { enabled: 'maybe' },
    { unexpected_field: 'typo' },
    { expected_inputs: '{' },
    { output_ports: [] },
    { output_ports: { unknown: 'data' } },
    { expected_inputs: { missing: 'data' } },
  ]) {
    for (const run_when of [undefined, { path: ['mode'], equals: 'solve' }]) {
      const network = saved(registry, [
        stage('bad', {
          configuration,
          ...(run_when && { run_when }),
        }),
      ])
      for (const op of ['validate', 'submit'])
        assert.deepEqual(
          client.rejection(
            op,
            { network, ...revision(registry) },
            'invalid_parameters'
          ).node_path,
          ['bad'],
          JSON.stringify({ configuration, run_when })
        )
    }
  }
  assert.equal(existsSync(client.profile + '.runs'), false)
})

test('nested group bindings retain the used port signature and omit inherited values on save', async (t) => {
  const { editorDefinitions, openWorkflow, saveWorkflow } = await import(
    '../../protocol/workflow.mjs'
  )
  const client = fixture(t)
  const registry = client.result('describe')
  const group = (id, child) => ({
    kind: 'group',
    id,
    workflow: graph([child]),
    inputs: {},
    outputs: {
      done: {
        node: child.id,
        port: child.kind === 'group' ? 'done' : 'Completed',
      },
    },
  })
  const ids = ['outer.左', 'inner/0', 'producer_🧪']
  const producer = stage(ids[2], {
    configuration: { log_message: 'edited' },
    configuration_exposures: { exposures: [expose('start', true, 'double')] },
  })
  const network = saved(
    registry,
    [
      group(ids[0], group(ids[1], producer)),
      stage('consumer', {
        configuration_exposures: {
          exposures: [expose('start', true, 'double')],
        },
      }),
      stage('untouched'),
    ],
    [edge(ids[0], 'done', 'consumer', 'After')]
  )
  const updated = structuredClone(registry)
  updated['mock::Executable'].configuration.log_message.value = 'new default'
  updated['mock::Executable'].inputs.Files.name = 'Compatible change'
  for (const definitions of [
    updated,
    editorDefinitions(network, { __backend: registry.__backend }),
  ]) {
    const { network: editor } = openWorkflow(network, definitions, true)
    const roundTrip = saveWorkflow(editor, definitions)
    assert.deepEqual(roundTrip.workflow.edges, network.workflow.edges)
    const [outer] = Object.values(roundTrip.workflow.nodes)
    const [inner] = Object.values(outer.workflow.nodes)
    const [leafNode] = Object.values(inner.workflow.nodes)
    assert.equal(leafNode.id, ids[2])
    assert.deepEqual(leafNode.configuration, { log_message: 'edited' })
    assert.deepEqual(
      leafNode.configuration_exposures,
      producer.configuration_exposures
    )
    assert.deepEqual(roundTrip.workflow.nodes[1].configuration, {})
    assert.equal(
      Object.hasOwn(roundTrip.workflow.nodes[2], 'configuration'),
      false
    )
  }

  const args = { network, ...revision(registry) }
  assert.equal(client.result('validate', args).valid, true)
  network.registries.root['mock::Executable'].outputs.Completed.type =
    'old-type'
  for (const op of ['validate', 'submit'])
    assert.deepEqual(
      client.rejection(op, args, 'incompatible_port').node_path,
      ids
    )
  assert.equal(existsSync(client.profile + '.runs'), false)
})

test('legacy file signatures without a recorded family still require valid live endpoints', (t) => {
  const client = fixture(t)
  const registry = client.result('describe')
  const network = read(join(__dirname, 'example-workflow.json'))
  const signature = network.registries.demo['mock::Executable']
  const family = signature.dynamic_ports
  delete signature.dynamic_ports
  const args = { network, ...revision(registry) }
  assert.equal(client.result('validate', args).valid, true)

  const writer = network.workflow.nodes[0]
  for (const entries of [
    [{ port_id: 'signal', id: 'alias' }],
    [
      { port_id: 'signal', path: 'signal.csv' },
      { port_id: 'signal', path: 'other.csv' },
    ],
  ]) {
    writer.file_outputs = entries
    for (const op of ['validate', 'submit'])
      assert.deepEqual(
        client.rejection(op, args, 'incompatible_port').node_path,
        ['writer']
      )
  }
  writer.file_outputs = [{ port_id: 'signal', path: 'signal.csv' }]
  signature.dynamic_ports = family
  signature.dynamic_ports.outputs.binding = 'alias'
  for (const op of ['validate', 'submit'])
    assert.deepEqual(
      client.rejection(op, args, 'incompatible_port').node_path,
      ['writer']
    )
  assert.equal(existsSync(client.profile + '.runs'), false)
})

test('saved Stage message exposures still run with edited values', async (t) => {
  const { openWorkflow, saveWorkflow } = await import(
    '../../protocol/workflow.mjs'
  )
  const client = fixture(t)
  const registry = client.result('describe')
  const network = saved(registry, [
    stage('prepared_stage', {
      type: 'mock::Stage',
      configuration: { message: 'Baseline', iterations: '2' },
      configuration_exposures: {
        exposures: [expose('message', true), expose('iterations', true, 'int')],
      },
    }),
  ])
  const { network: editor } = openWorkflow(network, registry, true)
  editor.workflow.nodes[0].configuration.message.value = 'Changed {iterations}'
  editor.workflow.nodes[0].configuration.iterations.value = '5'
  const edited = saveWorkflow(editor, registry)
  const args = { network: edited, ...revision(registry) }
  assert.equal(client.result('validate', args).valid, true)
  const final = finish(client, client.result('submit', args))
  assert.equal(final.state, 'succeeded')
  const { logs } = client.result('logs', { run_id: final.run_id })
  assert.deepEqual(Object.values(logs), ['Changed 5'])
  assert.equal(network.workflow.nodes[0].configuration.message, 'Baseline')
})
