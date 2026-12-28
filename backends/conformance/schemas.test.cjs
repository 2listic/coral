// Independent wire examples. Do not derive expected values from the validators.
const assert = require('node:assert/strict')
const { readdirSync } = require('node:fs')
const { join } = require('node:path')
const { test } = require('node:test')
const { ajv, configurationDiagnostic } = require('../../schemas/validator.cjs')

const schemas = join(__dirname, '../../schemas')
const examples = join(schemas, 'examples')
const example = (name) => require(join(examples, name + '.json'))
const backend = require('../python/configuration.schema.json')
ajv.addSchema(backend)
const leaf = (value) => ({
  value,
  default_value: value,
  documentation: '',
  pattern: '[Anything]',
  pattern_description: '[Anything]',
})
const identity = { id: 'sample' }
const profile = { backend: identity, configuration: { Size: leaf('8') } }
const digest = 'sha256:' + 'a'.repeat(64)
const port = { name: 'Count', type: 'int' }
const family = { type: 'int', label: 'Count', binding: 'name' }
const ref = 'input[{id}]'
const signature = { inputs: {}, outputs: { count: port } }
const definition = { ...signature, display_name: 'Demo' }
const native = example('registry-coral-network')
const saved = example('workflow-v1')
const delegated = saved.workflow.nodes[0]
const graph = delegated.workflow
const group = {
  kind: 'group',
  inputs: {},
  outputs: {},
  link: { path: 'child.json' },
}
const materialized = example('network-execution')
const unqualified = structuredClone(materialized)
delete unqualified.workflow.nodes[0].qualified_id
const edge = { source: 0, target: 1, source_output: 0, target_input: 1 }
const describe = { version: 1, operation: 'describe' }
const reply = example('describe-reply')
const run_id = 'run-' + '0'.repeat(32)
const name = 'run.json'
const node_path = ['a/b', '1.2']
const node = {
  qualified_id: '0',
  state: 'succeeded',
  node_path,
  port_values: { value: 0 },
}
const peers = { files: [{ type: 'File', bound: true }] }
const destination = { node_path, configuration_path: ['parameter', 'value'] }
const source = { node_path, name: 'result.csv' }
const axes = { x_column: 't', y_columns: ['x', 'y'] }
const dashboard = example('dashboard-v1')
const panel = { id: 'panel', items: [{ kind: 'inputs', id: 'inputs' }] }
const widgets = {
  value: { source: { node_path, port: 'result' } },
  file_input: { source: { node_path } },
  slider: { destination, start: 0, end: 10 },
  toggle: { destination },
  inputs: { fields: [destination] },
  run_controls: {},
  run_status: {},
  stages: {},
  ai_assistant: {},
  text: { text: 'Notes' },
  media_preview: { kind: 'image', source },
  local_video: { path: 'clip.mp4' },
  open_artifact: { source },
  dashboard_link: { view_id: 'monitoring' },
  local_csv_plot: { path: 'series.csv', ...axes },
  csv_plot: { source, ...axes },
}
const frontend = {
  'Backend command': leaf('["backend"]'),
  'Backend configuration file': leaf(''),
  Theme: leaf('auto'),
  'VTK visualizer URL': leaf(''),
  'Project server URL': leaf(''),
}
const host = { connection: leaf('Local'), root: leaf('/work') }
const executable = {
  kind: leaf('General executable'),
  target: leaf('local'),
  node_id: leaf('demo::solver'),
  binary: leaf('/bin/true'),
}
const config = {
  General: { runs_directory: leaf('/runs') },
  Hosts: { local: host },
  Executables: { solver: executable },
}
const file = { type: leaf('file'), path: leaf('results/out.csv') }
const invalidLeaf = { ...leaf('2'), value: 2 }

// Each pair is an accepted value followed by one or more rejected neighbors.
// "root" exercises the complete document. common is a definitions library.
const cases = {
  common: {
    choices: [['a', 'b'], ['a', 'a'], []],
    parameterResource: [
      { target_type: 'T', resource_id: 'r' },
      { target_type: 'T' },
    ],
    fileReferences: [
      { file_type: 'F', inputs: ref, outputs: 'out[{id}]' },
      { file_type: 'F', inputs: ref, outputs: 'out' },
    ],
    fileReferenceTemplate: [ref, '{id}', 'a{id}b{id}c'],
    dynamicPorts: [{ inputs: family }, {}],
    dynamicPortFamily: [
      family,
      { ...family, type: 'selection' },
      { ...family, binding: 'index' },
    ],
    publicPort: [
      port,
      { ...port, type: 'selection' },
      { ...port, max_connections: 0 },
    ],
    nodeType: ['constructor', 'class'],
    argument: [
      { ...port, port_id: 'p', connection_type: 'input' },
      { ...port, port_id: 'p', connection_type: 'both' },
    ],
    inputs: [
      [0, 1],
      [0, 0],
    ],
    outputs: [[0, 1], [-1]],
    typeList: [['int'], [1]],
    qualifiedId: ['node', 'a/b'],
    position: [{ x: 0, y: 1 }, { x: 0 }],
    parameterBindings: [
      { exposures: [{ path: ['a'], type: 'int', input: true, output: false }] },
      { exposures: [{ path: [] }] },
    ],
    plugin: [{ MPI: { enabled: true } }, { MPI: { enabled: 'true' } }],
    backendIdentity: [identity, { id: '' }],
    maxConnections: [null, 0, 1.5],
    featureIds: [['one'], ['one', 'one']],
    registryDigest: [digest, digest.toUpperCase()],
    configurationDigest: ['', 'any'],
    configurationSchema: [{ type: 'object' }, []],
    registryBackend: [
      identity,
      { ...identity, operations: ['submit'], configuration_digest: '' },
    ],
    networkBackend: [identity, { ...identity, registry_digest: 'old' }],
    workflowLocationId: ['shared-1', '../dir'],
    workflowLocation: [
      { id: 'home', label: 'Home', writable: false },
      { id: 'home', label: 'Home', writable: 0 },
    ],
    pathSource: [{ path: ['path'] }, { path: [] }],
  },
  parameters: {
    root: [profile.configuration, { Size: invalidLeaf }],
    tree: [
      { Section: profile.configuration },
      { Section: { Size: invalidLeaf } },
    ],
    leaf: [leaf('2'), invalidLeaf],
    extra: [true, 1],
  },
  'backend-settings': { root: [profile, { ...profile, backend: {} }] },
  'desktop/frontend-settings': {
    root: [frontend, { ...frontend, Theme: leaf('other') }],
    historyShortcut: [leaf('Mod+Shift+Z'), leaf('Z')],
    selectionModifier: [leaf('Alt'), leaf('Tab')],
    notificationDuration: [leaf('300000'), leaf('300001'), leaf('0')],
  },
  registry: {
    root: [example('registry'), { demo: { ...definition, typo: true } }],
    ports: [signature.outputs, { count: { type: 'int' } }],
    definition: [
      definition,
      { ...definition, inputs: [] },
      { ...definition, type: 'demo' },
    ],
  },
  'native-registry': {
    root: [native, { demo: definition }, { __backend_name: 'obsolete' }],
    definition: [Object.values(native)[0], definition],
  },
  network: {
    root: [example('network-executables'), {}],
    network: [materialized, { workflow: {} }],
    id: ['0', '01'],
    node: [{ type: 'int' }, {}, { type: 'int', is_valid: true }],
    edge: [edge, { ...edge, source_handle: 'parameter-output-x' }],
  },
  'network-execution': {
    root: [materialized, unqualified],
    network: [materialized, unqualified],
    node: [
      materialized.workflow.nodes[0],
      { qualified_id: '0', parameter_bindings: { exposures: [] } },
    ],
    edge: [edge, { ...edge, target_handle: 'parameter-input-x' }],
  },
  'workflow-v1': {
    root: [saved, { ...saved, version: 2 }],
    relativeFile: ['folder/path', '/file', 'C:/file'],
    namedInstancePorts: [[{ ...port, port_id: 'n' }], [port]],
    identifier: ['a/b', ''],
    key: ['0', '00'],
    graph: [graph, { ...graph, nodes: { '01': graph.nodes[0] } }],
    node: [group, { ...group, kind: 'other' }],
    registeredNode: [
      graph.nodes[0],
      { kind: 'registered' },
      { ...graph.nodes[0], bases: ['Base'] },
      { ...graph.nodes[0], file_inputs: ['file.txt'] },
      { ...graph.nodes[0], file_inputs: [{ id: 'alias' }] },
    ],
    group: [
      group,
      { ...group, workflow: graph },
      { ...group, type: 'network::coral' },
    ],
    delegatedStage: [delegated, { ...delegated, registry: '' }],
    value: [{ nested: [true, 2, 'str'] }, { nested: [null] }],
    signature: [signature, { ...signature, outputs: [] }],
    port: [port, { ...port, type: '' }],
    edge: [graph.edges[0], { source: graph.edges[0].source }],
    endpoint: [graph.edges[0].source, { node: '1', port: 0 }],
  },
  'dashboard-v1': {
    root: [dashboard, { ...dashboard, version: 0 }],
    identifier: ['panel', ''],
    relativeMediaPath: [
      'demo-media/scan 1.csv',
      '',
      '/scan.csv',
      'C:/scan.csv',
      'C:scan.csv',
      'file:scan.csv',
      'https://example.org/scan.csv',
      '\\\\host\\share\\scan.csv',
      'media\\scan.csv',
      './scan.csv',
      '../scan.csv',
      'media/./scan.csv',
      'media/../scan.csv',
      'media//scan.csv',
      'media/',
      'media/..',
      'scan.csv\n',
      'media/\0scan.csv',
    ],
    view: [{ name: 'Results', panels: [panel] }, { name: 'Results' }],
    panel: [panel, { id: 'panel' }],
    grid: [
      { x: 0, y: 0, w: 1, h: 1 },
      { x: 0, y: 0, w: 0, h: 1 },
    ],
    source: [source, { ...source, node_path: [] }],
    item: [
      { id: 'x', kind: 'inputs' },
      { id: 'x', kind: 'other' },
    ],
    input_destination: [
      destination,
      { ...destination, configuration_path: [] },
    ],
    ...Object.fromEntries(
      Object.entries(widgets).map(([kind, fields]) => [
        kind,
        [
          { id: kind, kind, ...fields },
          { id: kind, kind, ...fields, unexpected: true },
        ],
      ])
    ),
  },
  'execution-service': {
    root: [describe, { ...describe, version: 2 }],
    configurationValidation: [
      { valid: true, problems: [] },
      { valid: false, problems: [] },
    ],
    profiledRequest: [
      { request: describe, backend_profile: profile },
      { request: describe, backend_profile: profile, version: 1 },
    ],
    nodePath: [node_path, []],
    run_id: [run_id, 'run-0'],
    revision: [digest, 'abc'],
    phase: ['queued', 'waiting'],
    operation: ['describe', 'other'],
    request: [describe, { ...describe, run_id }],
    error: [{ code: 'bad', message: 'Bad input' }, { code: 'bad' }],
    node_state: [
      node,
      { ...node, outcome: 'unknown' },
      { ...node, output_value: 0 },
    ],
    status: [
      { run_id, state: 'succeeded', revision: 1, nodes: { a: node } },
      { run_id, state: 'succeeded', revision: -1, nodes: {} },
    ],
    validation: [{ valid: true }, { valid: false }],
    logs: [
      { run_id, logs: {}, next_cursor: null },
      { run_id, logs: {}, next_cursor: '' },
    ],
    outputs: [
      {
        run_id,
        outputs: {
          a: [
            {
              name: 'f',
              media_type: 'text/plain',
              viewer_url: 'https://example.org/view',
            },
          ],
        },
      },
      {
        run_id,
        outputs: {
          a: [
            {
              name: 'f',
              media_type: 'text/plain',
              viewer_url: 'file:///tmp/x',
            },
          ],
        },
      },
    ],
    response: [reply, { ...reply, result: null }],
    migrate: [
      { network: saved, changes: [] },
      { network: saved, changes: {} },
    ],
    artifact: [
      {
        name: 'x',
        media_type: 'text/plain',
        data: 'eA==',
        next_offset: null,
        artifact_revision: 'v1',
      },
      {
        name: 'x',
        media_type: 'text/plain',
        data: 'eA==',
        next_offset: 0,
        artifact_revision: 'v1',
      },
    ],
    workflowName: [name, '../run.json'],
    workflowRevision: [digest, ''],
    list_workflows: [{ entries: [] }, { entries: [{}] }],
    read_workflow: [
      { name, revision: digest, network: saved },
      { name, revision: digest, network: null },
    ],
    write_workflow: [
      { name, revision: digest },
      { name, revision: null },
    ],
    registryProgress: [
      {
        version: 1,
        backend: identity,
        completed: 1,
        total: 1,
        nodes: { demo: definition },
      },
      {
        version: 1,
        backend: identity,
        completed: 1,
        total: 1,
        nodes: { __backend: definition },
      },
    ],
    fileConnections: [
      { inputs: peers, outputs: {} },
      { inputs: peers, outputs: [] },
    ],
    filePeers: [peers, { files: [{ bound: true }] }],
    resolvedFiles: [
      { inherited_configuration: {}, configuration_schema: {} },
      { configuration_schema: {} },
    ],
    read_parameters: [
      { parameters: profile.configuration, revision: digest },
      { parameters: { Size: invalidLeaf }, revision: digest },
    ],
    write_parameters: [{ revision: digest }, { revision: null }],
  },
  '../backends/python/configuration': {
    root: [
      config,
      { ...config, Hosts: {} },
      { ...config, Hosts: { __extra: true } },
    ],
    leaf: [leaf('1'), invalidLeaf],
    tree: [profile.configuration, { Size: invalidLeaf }],
    absolutePath: [leaf('/tmp'), leaf('tmp')],
    optionalPath: [leaf(''), leaf('file')],
    jsonPointer: [leaf('/a~1b'), leaf('/a~2b')],
    positiveInteger: [leaf('1'), leaf('0')],
    boolean: [leaf('true'), leaf('1')],
    fileDefaults: [{ path: leaf('data') }, { optional: leaf('bad') }],
    literalDefaults: [{ initial_value: leaf('1') }, { other: leaf('1') }],
    runPolicy: [leaf('always'), leaf('sometimes')],
    host: [host, { ...host, rundir: leaf('relative') }],
    ssh: [{ port: leaf('22') }, { port: leaf('-1') }],
    mpi: [{ mpi_processes: leaf('2') }, { mpi_processes: leaf('0') }],
    slurm: [{ nodes: leaf('2') }, { nodes: leaf('0') }],
    workflowLocation: [
      { target: leaf('local'), directory: leaf('/data') },
      { target: leaf('local'), directory: leaf('data') },
    ],
    parameterGenerator: [{ template: leaf('/t') }, { template: leaf('t') }],
    executable: [executable, { ...executable, target: leaf('absent') }],
    ports: [{ out: file }, { out: {} }],
    port: [file, { ...file, path: leaf('../x') }],
  },
}

test('discovery validates repeated configuration schema IDs independently', () => {
  const entry = {
    configuration: profile.configuration,
    configuration_schema: {
      $id: 'https://example.org/settings.schema.json',
      type: 'object',
      required: ['Size'],
    },
  }
  assert.equal(configurationDiagnostic(entry), undefined)
  assert.equal(configurationDiagnostic(structuredClone(entry)), undefined)
  const updated = structuredClone(entry)
  updated.configuration_schema.required = ['Width']
  assert.match(configurationDiagnostic(updated), /Width/)
})

test('local dashboard media require the right file type inside the workflow directory', () => {
  const schema = require('../../schemas/dashboard-v1.schema.json')
  const check = ajv.getSchema(schema.$id)
  for (const [kind, suffix, wrong] of [
    ['local_video', 'Mp4', 'csv'],
    ['local_csv_plot', 'CsV', 'mp4'],
  ]) {
    const item = { id: 'media', kind, ...widgets[kind] }
    const document = {
      version: 1,
      default_view: 'main',
      views: { main: { name: 'Main', panels: [{ ...panel, items: [item] }] } },
    }
    item.path = 'demo-media/run 1/α.2.' + suffix
    assert.ok(check(document), ajv.errorsText(check.errors))
    for (const path of [
      '../scan.' + suffix,
      '/scan.' + suffix,
      'dir/.' + suffix,
      'scan.' + wrong,
      'scan',
    ]) {
      item.path = path
      assert.equal(check(document), false, path)
    }
  }
})

test('dashboard accepts named video previews and rejects unknown media kinds', () => {
  const schema = require('../../schemas/dashboard-v1.schema.json')
  const check = ajv.getSchema(schema.$id + '#/$defs/media_preview')
  const video = {
    id: 'preview',
    kind: 'video',
    source: { node_path, name: 'clip.mp4' },
  }
  assert.ok(check(video), ajv.errorsText(check.errors))
  assert.equal(check({ ...video, kind: 'audio' }), false)
})

const shipped = require('./fixtures/example-schemas.cjs')

test('every shipped example has an assigned schema', () => {
  assert.deepEqual(
    readdirSync(examples, { recursive: true })
      .filter((f) => f.endsWith('.json'))
      .sort(),
    Object.keys(shipped)
      .map((k) => k + '.json')
      .sort()
  )
  for (const [fixture, schema] of Object.entries(shipped)) {
    const validate = ajv.getSchema(
      require(join(schemas, schema + '.schema.json')).$id
    )
    assert.ok(
      validate(example(fixture)),
      fixture + ' ' + ajv.errorsText(validate.errors)
    )
  }
})

test('all contract and backend schemas have cases', () => {
  const files = ['.', '../backends/python'].flatMap((dir) =>
    readdirSync(join(schemas, dir), { recursive: true })
      .filter((f) => f.endsWith('.schema.json'))
      .map((f) => join(dir, f))
  )
  assert.deepEqual(
    files.sort(),
    Object.keys(cases)
      .map((n) => n + '.schema.json')
      .sort()
  )
})
for (const [schema, pairs] of Object.entries(cases)) {
  const document = require(join(schemas, schema + '.schema.json'))
  test(schema + ' covers all definitions', () => {
    const expected = Object.keys(document.$defs ?? {})
    if (schema !== 'common') expected.push('root')
    assert.deepEqual(Object.keys(pairs).sort(), expected.sort())
  })
  for (const [key, [valid, ...invalid]] of Object.entries(pairs)) {
    test(schema + ' / ' + key, () => {
      const fragment = key === 'root' ? '' : '#/$defs/' + key
      const check = ajv.getSchema(document.$id + fragment)
      // x-coral-keys-of resolves references against the full profile.
      const validate = (value) =>
        check(
          value,
          document === backend && key !== 'root'
            ? { rootData: config }
            : undefined
        )
      assert.ok(validate(valid), ajv.errorsText(check.errors))
      assert.ok(invalid.length)
      for (const value of invalid)
        assert.equal(
          validate(value),
          false,
          JSON.stringify(value).slice(0, 200)
        )
      const spec = key === 'root' ? document : document.$defs[key]
      for (const field of spec.required ?? []) {
        const mutation = { ...valid }
        delete mutation[field]
        assert.equal(validate(mutation), false, 'missing ' + field)
      }
    })
  }
}

test('candidate requests and drafts are separate from discovery and writes', () => {
  const valid = ajv.getSchema(
    require('../../schemas/execution-service.schema.json').$id
  )
  const search = {
    version: 1,
    operation: 'discover_nodes',
    configuration_digest: digest,
  }
  const inspect = {
    ...search,
    operation: 'inspect_discovered_nodes',
    scope: 'math',
    candidate_ids: ['f17'],
  }
  const result = {
    instructions: 'Enable the function',
    configuration: { Area: leaf('geometry::area') },
  }
  const inspected = { version: 1, operation: inspect.operation, result }
  const candidate = { id: 'f17', label: 'Area' }
  const found = {
    version: 1,
    operation: search.operation,
    result: { scope: 'math', scopes: ['math'], candidates: [candidate] },
  }
  for (const message of [search, inspect, found, inspected])
    assert.ok(valid(message), ajv.errorsText(valid.errors))
  for (const message of [
    { ...search, configuration_digest: '' },
    { ...search, candidate_ids: ['f17'] },
    { ...inspect, scope: '' },
    { ...inspect, query: 'area' },
    { ...inspect, candidate_ids: [] },
    { ...inspect, candidate_ids: ['f17', 'f17'] },
    { ...inspect, configuration: {} },
    {
      ...inspected,
      result: { ...result, configuration: { Area: 'geometry::area' } },
    },
    { ...found, result: { ...found.result, candidates: [{ label: 'Area' }] } },
  ])
    assert.equal(valid(message), false, JSON.stringify(message))
  const partial = structuredClone(reply)
  partial.result.__backend.operations.push('discover_nodes')
  assert.equal(valid(partial), false)
  partial.result.__backend.operations.push('inspect_discovered_nodes')
  assert.ok(valid(partial), ajv.errorsText(valid.errors))
})

test('source import accepts opaque languages and only returns saved workflow drafts', () => {
  const valid = ajv.getSchema(
    require('../../schemas/execution-service.schema.json').$id
  )
  const request = {
    version: 1,
    operation: 'import_workflow_source',
    configuration_digest: digest,
    language: 'cpp',
    source: 'int f(int x) { return x + 1; }',
  }
  const reply = {
    version: 1,
    operation: request.operation,
    result: {
      configuration_digest: digest,
      document: example('portable-workflow'),
    },
  }
  for (const message of [request, reply])
    assert.ok(valid(message), ajv.errorsText(valid.errors))
  for (const message of [
    { ...request, source: '' },
    { ...request, language: '' },
    { ...request, options: { target: 3 } },
    { ...request, arguments: [false] },
    { ...request, validate_only: true },
    { ...request, operation: 'describe' },
    { ...reply, result: { ...reply.result, document: {} } },
    {
      ...reply,
      result: { ...reply.result, edits: [{ action: 'remove', path: ['X'] }] },
    },
  ])
    assert.equal(valid(message), false, JSON.stringify(message))
})
