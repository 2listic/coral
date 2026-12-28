import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import {
  editorDefinitions,
  saveWorkflow,
  openWorkflow,
} from '../../protocol/workflow.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const read = async (path) => JSON.parse(await readFile(path, 'utf8'))
const { values } = parseArgs({
  options: {
    mock: { type: 'boolean' },
    python: { type: 'string' },
    coral: { type: 'string' },
    plugin: { type: 'string' },
    'preview-python': { type: 'string' },
    'run-dashboard': { type: 'boolean' },
    'viewer-url': { type: 'string' },
  },
})
if (!values.mock && !(values.python && values.coral && values.plugin)) {
  throw new Error(
    'Use --mock or provide --python, --coral and --plugin as paths'
  )
}

const dashboardPython = values['preview-python']
if (values['run-dashboard'] && (!dashboardPython || values.mock))
  throw new Error('--run-dashboard requires CORAL and --preview-python')
const scene = join(root, 'backends/python/examples/mesh_scene')
const directory = await mkdtemp(join(tmpdir(), 'coral-workflow-mcp-'))
const profile = join(directory, 'backend.config.json')
const write = (path, data) =>
  writeFile(path, JSON.stringify(data, null, 2) + '\n')
const tree = (data) =>
  Object.fromEntries(
    Object.entries(data).map(([key, value]) => [
      key,
      typeof value === 'object'
        ? tree(value)
        : {
            value,
            default_value: value,
            pattern: '[Anything]',
            pattern_description: '',
            documentation: '',
          },
    ])
  )

if (!values.mock) {
  await write(profile, {
    backend: { id: 'orchestrator' },
    configuration: tree({
      General: { runs_directory: join(directory, 'records') },
      Hosts: {
        local: {
          connection: 'Local',
          root: directory,
          directories: {
            workdir: join(directory, 'work'),
            rundir: join(directory, 'runs'),
            ...(values['viewer-url'] && {
              visualizer_root: join(directory, 'runs'),
            }),
          },
          ...(values['viewer-url'] && { visualizer_url: values['viewer-url'] }),
        },
      },
      Executables: {
        Mesh: {
          target: 'local',
          kind: 'V1 compatible backend',
          transport: 'CLI',
          node_id: 'Mesh',
          binary: resolve(values.coral),
          environment: { CORAL_PLUGIN: resolve(values.plugin) },
        },
      },
    }),
  })
}

const args = [
  '--backend',
  values.mock ? process.execPath : resolve(values.python),
  '--backend-arg',
  join(
    root,
    values.mock
      ? 'backends/mock/src/backend.cjs'
      : 'backends/python/src/orchestrator'
  ),
  ...(values.mock ? [] : ['--configuration', profile]),
]
const transport = (file, extra = []) =>
  new StdioClientTransport({
    command: process.execPath,
    args: [
      join(root, 'dist-electron/tools/workflow-mcp', file),
      ...args,
      ...extra,
    ],
    env: {
      ...process.env,
      XDG_CONFIG_HOME: join(directory, 'config'),
      XDG_STATE_HOME: join(directory, 'state'),
    },
  })
const client = new Client({ name: 'coral-workflow-demo', version: '0.1.0' })
async function call(name, args, connection = client, expectedError) {
  const reply = await connection.callTool({ name, arguments: args })
  if (expectedError) {
    assert.equal(reply.isError, true)
    assert.equal(reply.structuredContent?.error?.code, expectedError)
  } else {
    assert.ok(
      !reply.isError,
      JSON.stringify(reply.structuredContent ?? reply.content)
    )
  }
  assert.ok(reply.structuredContent, name)
  return reply.structuredContent
}

try {
  await client.connect(transport('server.mjs'))
  const { tools } = await client.listTools()
  assert.ok(tools.some(({ name }) => name === 'validate_workflow'))
  assert.ok(tools.some(({ name }) => name === 'add_configuration_entry'))
  const service = await call('describe_service', {})
  assert.ok(service.operations.includes('validate'))
  assert.equal(service.using_configuration_file, !values.mock)
  const portable = await read(
    join(root, 'schemas/examples/portable-workflow.json')
  )
  const validate = (document, expectedError) =>
    call('validate_workflow', { document }, client, expectedError)
  const portableResult = await validate(portable)
  assert.equal(
    portableResult.result?.valid,
    true,
    JSON.stringify(portableResult)
  )
  const submit = await call('submit_workflow', {
    document: portable,
    request_key: 'portable-demo',
  })
  assert.ok(submit.result?.run_id, JSON.stringify(submit))
  const status = await call('inspect_workflow_run', {
    run_id: submit.result.run_id,
  })
  assert.equal(status.result?.run_id, submit.result.run_id)
  const missingFeature = await validate(
    {
      ...portable,
      required_features: ['example.unavailable'],
    },
    'unsupported_feature'
  )
  assert.equal(missingFeature.error?.code, 'unsupported_feature')
  console.log(
    JSON.stringify({
      service: service.id,
      portable: portableResult,
      missing_feature: missingFeature,
    })
  )
  const literal = await call('add_workflow_node', {
    type: 'int',
    id: 'value',
    settings: { value: 7 },
  })
  const { definition: integer } = await call('describe_node', { type: 'int' })
  assert.ok(!Object.hasOwn(integer, 'type'))
  assert.equal(literal.document.workflow.nodes['0'].type, 'int')
  assert.deepEqual(literal.document.registries[literal.document.registry].int, {
    inputs: integer.inputs,
    outputs: integer.outputs,
  })
  const authoredValue = await validate(literal.document)
  assert.equal(authoredValue.result?.valid, true, JSON.stringify(authoredValue))
  if (!values.mock)
    assert.equal(authoredValue.result.nodes['0'].port_values.result, 7)

  if (values.mock) {
    for (const query of ['solver family', 'Measurement', 'Mock']) {
      const { nodes } = await call('search_nodes', { query })
      const stage = nodes.find(({ type }) => type === 'mock::Stage')
      assert.equal(stage?.overload_group, 'Solver family')
      assert.equal(stage.variant_name, 'Measurement')
      assert.equal(stage.palette_section, 'Mock')
    }
    const edited = await call('edit_workflow_graph', {
      document: literal.document,
      operations: [
        {
          action: 'update',
          node: 'value',
          settings: { name: 'Updated', value: 9 },
        },
        { action: 'duplicate', node: 'value', id: 'copy' },
      ],
    })
    assert.deepEqual(
      Object.values(edited.document.workflow.nodes).map(
        ({ id, name, value }) => ({ id, name, value })
      ),
      [
        { id: 'value', name: 'Updated', value: 9 },
        { id: 'copy', name: 'Updated', value: 9 },
      ]
    )
    // An offline signature cannot introduce an output that discovery omits.
    const stale = structuredClone(edited.document)
    stale.registries[stale.registry].int.outputs.obsolete = {
      name: 'Obsolete',
      type: 'int',
    }
    stale.workflow.edges['0'] = {
      source: { node: 'value', port: 'obsolete' },
      target: { node: 'copy', port: 'value' },
    }
    const rejected = await validate(stale, 'incompatible_port')
    assert.deepEqual(rejected.error.node_path, ['value'])

    const replaced = await call('edit_workflow_graph', {
      document: edited.document,
      preflight: true,
      operations: [
        {
          action: 'replace',
          node: 'value',
          type: 'std::string',
          settings: { value: 'ready' },
        },
      ],
    })
    assert.equal(replaced.validation.result?.valid, true)
    assert.equal(replaced.document.workflow.nodes['0'].id, 'value')
    assert.deepEqual(
      replaced.document.workflow.nodes['0'].position,
      edited.document.workflow.nodes['0'].position
    )
    assert.deepEqual(replaced.changes, [
      {
        path: [],
        nodes: [{ id: 'value', change: 'updated', fields: ['type', 'value'] }],
        edges: [],
      },
    ])
    await call(
      'connect_workflow_ports',
      {
        document: edited.document,
        source: { node: 'value', port: 'unknown' },
        target: { node: 'copy', port: 'unknown' },
      },
      client,
      'incompatible_port'
    )

    const withPorts = await read(
      join(root, 'backends/mock/examples/example-workflow.json')
    )
    const dashboard = 'dealiix.dashboard.v1'
    withPorts.extensions = {
      [dashboard]: {
        version: 1,
        default_view: 'main',
        views: {
          main: {
            name: 'Pipeline',
            panels: [
              {
                id: 'output',
                items: [
                  {
                    id: 'receipt',
                    kind: 'open_artifact',
                    source: { node_path: ['reader'], name: 'receipt.txt' },
                  },
                ],
              },
            ],
          },
        },
      },
    }
    const grouped = await call('edit_workflow_graph', {
      document: withPorts,
      preflight: true,
      operations: [
        { action: 'group', id: 'consumer', nodes: ['signal', 'reader'] },
        { action: 'group', path: ['consumer'], id: 'inner', nodes: ['reader'] },
      ],
    })
    assert.equal(
      grouped.validation.result?.valid,
      true,
      JSON.stringify(grouped.validation)
    )
    assert.equal(grouped.dashboard_changed, true)
    const panel = grouped.document.extensions[dashboard].views.main.panels[0]
    assert.deepEqual(panel.items[0].source.node_path, [
      'consumer',
      'inner',
      'reader',
    ])
    const originalFinal = structuredClone(withPorts)
    const ungrouped = await call('edit_workflow_graph', {
      document: grouped.document,
      preflight: true,
      operations: [
        { action: 'ungroup', path: ['consumer'], node: 'inner' },
        { action: 'ungroup', node: 'consumer' },
      ],
    })
    assert.equal(ungrouped.validation.result?.valid, true)
    assert.deepEqual(ungrouped.document, originalFinal)
    for (const [label, document, node_path] of [
      ['grouped', grouped.document, ['consumer', 'inner', 'reader']],
      ['ungrouped', ungrouped.document, ['reader']],
    ]) {
      const { run_id } = await completeRun(document, `grouping-demo-${label}`)
      const { result } = await call('query_execution_service', {
        operation: 'artifact',
        fields: { run_id, node_path, name: 'receipt.txt', offset: 0 },
      })
      assert.equal(Buffer.from(result.data, 'base64').toString(), 'ok\n')
    }
    await call(
      'edit_workflow_graph',
      {
        document: grouped.document,
        operations: [
          { action: 'duplicate', node: 'writer', id: 'reader' },
          { action: 'ungroup', path: ['consumer'], node: 'inner' },
          { action: 'ungroup', node: 'consumer' },
        ],
      },
      client,
      'duplicate_node'
    )

    const writer = withPorts.workflow.nodes['0']
    const signal = writer.file_outputs[0]
    const extra = { port_id: 'summary', path: 'summary.json' }
    writer.file_outputs = [signal, extra]
    const reorder = {
      action: 'update',
      node: 'writer',
      settings: { file_outputs: [extra, signal] },
    }
    const reordered = await call('edit_workflow_graph', {
      document: withPorts,
      operations: [reorder],
    })
    assert.deepEqual(
      reordered.document.workflow.edges,
      withPorts.workflow.edges
    )
    assert.deepEqual(reordered.document.workflow.nodes['0'].file_outputs, [
      extra,
      signal,
    ])
    const removeConnected = {
      ...reorder,
      settings: { file_outputs: [extra] },
    }
    await call(
      'edit_workflow_graph',
      { document: withPorts, operations: [removeConnected] },
      client,
      'incompatible_port'
    )
    const disconnected = await call('edit_workflow_graph', {
      document: withPorts,
      operations: [removeConnected, { action: 'disconnect', edge: '0' }],
    })
    assert.deepEqual(disconnected.changes[0].edges, [
      { key: '0', before: withPorts.workflow.edges['0'] },
    ])
    assert.ok(withPorts.workflow.edges['0'])
  }

  if (values.mock) {
    const fields = await read(
      join(root, 'examples/workflows/dashboard-mock.json')
    )
    const stage = fields.workflow.nodes['0']
    stage.configuration.extra = { Message: 'Second message' }
    const exposeMessage = async (document) =>
      (
        await call('expose_dashboard_input', {
          document,
          node_path: [stage.id],
          parameter_path: ['extra', 'Message'],
          type: 'string',
        })
      ).document
    const exposed = await exposeMessage(fields)
    const inputs = exposed.workflow.nodes['0'].instance_ports.inputs
    assert.deepEqual(inputs.at(-1), {
      port_id: 'message_2',
      name: 'Message',
      configuration_path: ['extra', 'Message'],
      type: 'string',
    })
    assert.deepEqual(await exposeMessage(exposed), exposed)
    assert.equal(inputs.length, stage.instance_ports.inputs.length + 1)

    const group = await call('add_workflow_group', {
      document: literal.document,
      id: 'group',
    })
    const child = await call('add_workflow_node', {
      document: group.document,
      path: ['group'],
      id: 'child',
      type: 'int',
      settings: { value: 4 },
    })
    const bound = await call('set_group_ports', {
      document: child.document,
      id: 'group',
      inputs: {},
      outputs: { value: { node: 'child', port: 'result' } },
    })
    assert.equal((await validate(bound.document)).result?.valid, true)
    const text = await call('edit_workflow_graph', {
      document: literal.document,
      operations: [
        {
          action: 'replace',
          node: 'value',
          type: 'std::string',
          settings: { value: 'ready' },
        },
      ],
    })
    const staged = await call('add_workflow_node', {
      document: text.document,
      id: 'stage',
      type: 'mock::Child',
    })
    const stagedSettings = await call('add_workflow_node', {
      document: staged.document,
      path: ['stage'],
      id: 'settings',
      type: 'std::string',
      settings: {
        value: 'demo-controls',
        parameter_resource: true,
        instance_ports: {
          inputs: [
            {
              port_id: 'greeting',
              name: 'Greeting',
              configuration_path: ['Greeting'],
              type: 'string',
            },
          ],
        },
      },
    })
    const stageEdit = await call('edit_workflow_graph', {
      document: stagedSettings.document,
      preflight: true,
      operations: [
        {
          action: 'bind_ports',
          node: 'stage',
          inputs: {
            greeting: {
              node: 'settings',
              port: 'greeting',
            },
          },
        },
        {
          action: 'connect',
          source: { node: 'value', port: 'result' },
          target: { node: 'stage', port: 'greeting' },
        },
      ],
    })
    assert.equal(
      stageEdit.validation.result?.valid,
      true,
      JSON.stringify(stageEdit.validation)
    )
    for (const [operation, code] of [
      [{ action: 'ungroup', node: 'stage' }, 'unsupported_node'],
      [
        {
          action: 'group',
          path: ['stage'],
          id: 'invalid',
          nodes: ['settings'],
        },
        'delegated_stage_input',
      ],
    ])
      await call(
        'edit_workflow_graph',
        {
          document: stageEdit.document,
          operations: [operation],
        },
        client,
        code
      )
    const catalogDocument = structuredClone(literal.document)
    catalogDocument.registries[catalogDocument.registry][
      'orchestrator::LocalFile'
    ] = {
      inputs: {},
      outputs: { 'Read by': { name: 'Read by', type: 'orchestrator::file' } },
    }
    catalogDocument.workflow.nodes['1'] = {
      kind: 'registered',
      type: 'orchestrator::LocalFile',
      id: 'input',
      configuration: {
        path: 'input.txt',
        input_file: 'true',
        optional: 'false',
      },
    }
    const dashboardCatalog = await call('inspect_workflow_dashboard', {
      document: catalogDocument,
    })
    for (const kind of ['file_input', 'value', 'video'])
      assert.ok(dashboardCatalog.widgets.includes(kind))
    assert.ok(
      dashboardCatalog.sections.some(({ inputs }) =>
        inputs.some(
          ({ kind, source, optional }) =>
            kind === 'file_input' &&
            source.node_path.join('/') === 'input' &&
            !optional
        )
      )
    )
    const override = await call('prepare_dashboard_run', {
      document: catalogDocument,
      files: [{ node_path: ['input'], path: 'replacement.txt' }],
    })
    assert.equal(
      override.document.workflow.nodes['1'].configuration.path,
      'replacement.txt'
    )
    assert.equal(
      catalogDocument.workflow.nodes['1'].configuration.path,
      'input.txt'
    )
    await call(
      'edit_workflow_dashboard',
      {
        document: catalogDocument,
        edits: [
          {
            action: 'put_panel',
            view: 'dashboard',
            panel: 'media',
            items: [
              {
                id: 'preview',
                kind: 'video',
                source: { node_path: ['missing'], name: 'movie.mp4' },
              },
            ],
          },
        ],
      },
      client,
      'invalid_dashboard_reference'
    )
    await call(
      'edit_workflow_dashboard',
      {
        document: catalogDocument,
        edits: [
          {
            action: 'put_panel',
            view: 'dashboard',
            panel: 'media',
            items: [
              {
                id: 'preview',
                kind: 'video',
                source: { node_path: ['input'], name: 'plot.csv' },
              },
            ],
          },
        ],
      },
      client,
      'invalid_dashboard_type'
    )
    const withProducer = await call('add_workflow_node', {
      document: catalogDocument,
      id: 'preview_stage',
      type: 'mock::Stage',
    })
    const pending = await call('edit_workflow_dashboard', {
      document: withProducer.document,
      edits: [
        {
          action: 'put_panel',
          view: 'dashboard',
          panel: 'media',
          items: [
            {
              id: 'preview',
              kind: 'video',
              source: { node_path: ['preview_stage'], name: 'future.mp4' },
            },
          ],
        },
      ],
    })
    const inspected = await call('inspect_workflow_dashboard', pending)
    assert.ok(
      inspected.diagnostics.some(
        (entry) =>
          entry.code === 'dashboard_output_pending' &&
          entry.item_id === 'preview' &&
          entry.severity === 'pending'
      )
    )
    const { definition } = await call('describe_node', {
      type: 'mock::Controls',
    })
    assert.equal(definition.parameter_resource?.resource_id, 'demo-controls')
    const parameters = await call('read_node_parameters', {
      type: 'mock::Controls',
    })
    assert.ok(parameters.parameters && parameters.revision)
    const parameterFields = {
      ...definition.parameter_resource,
      configuration_digest: service.configuration_digest,
    }
    const original = await call('query_execution_service', {
      operation: 'read_parameters',
      fields: parameterFields,
    })
    assert.deepEqual(original.result, parameters)
    const replacement = structuredClone(parameters.parameters)
    replacement.Greeting.value = 'hello from MCP'
    const write = {
      operation: 'write_parameters',
      fields: {
        ...parameterFields,
        parameters: replacement,
        expected_revision: parameters.revision,
      },
    }
    const savedParameters = await call('write_execution_service', write)
    assert.notEqual(savedParameters.result.revision, parameters.revision)
    await call('write_execution_service', write, client, 'parameter_conflict')
    await call(
      'query_execution_service',
      {
        operation: 'resolve_files',
        fields: { operation: 'configure' },
      },
      client,
      'invalid_request'
    )
    console.log(
      JSON.stringify({
        parameter_resource: definition.parameter_resource,
        parameters,
      })
    )
    // The mock has a different settings tree. Check that MCP round-trips an
    // opaque executable entry without assuming the orchestrator's schema.
    const catalog = tree({ command: process.execPath })
    const registered = await call('add_configuration_entry', {
      section_path: [],
      entry: 'Demo executable',
      definition: catalog,
      configuration_digest: service.configuration_digest,
    })
    assert.deepEqual(registered.result?.entry_path, ['Demo executable'])
    const settings = await call('describe_backend_configuration', {
      configuration_path: [],
    })
    assert.deepEqual(settings.configuration['Demo executable'], catalog)
  } else {
    const binary = resolve(dashboardPython ?? values.python)
    const { scope, candidates } = await call('discover_nodes', {
      configuration_digest: service.configuration_digest,
      query: 'python',
    })
    assert.ok(candidates.length)
    const proposal = await call('inspect_discovered_nodes', {
      configuration_digest: service.configuration_digest,
      scope,
      candidate_ids: [candidates[0].id],
    })
    assert.ok(proposal.configuration.Executables)
    assert.equal(
      (
        await call('check_backend_configuration', {
          configuration: proposal.configuration,
          validate_only: true,
        })
      ).valid,
      true
    )
    const section = await call('describe_backend_configuration', {
      configuration_path: ['Executables'],
    })
    assert.ok(section.configuration.Mesh)
    assert.equal(
      section.configuration_schema.title,
      'Python orchestrator configuration'
    )
    assert.equal(section.configuration.Field, undefined)
    const solution = dashboardPython ? 'solution.vtu' : 'field.vtk'
    const registration = {
      section_path: ['Executables'],
      entry: 'Field',
      configuration_digest: section.configuration_digest,
      definition: tree({
        target: 'local',
        kind: 'V1 compatible backend',
        transport: 'CLI',
        node_id: 'Field',
        binary: binary,
        display_name: 'Populate field',
        argv: {
          0: join(scene, 'populate_field.py'),
          1: '{inputs.mesh}',
          2: '{outputs.field}',
        },
        inputs: { mesh: { type: 'file' } },
        outputs: { field: { type: 'file', path: solution } },
      }),
    }
    const registered = await call('add_configuration_entry', registration)
    assert.ok(
      registered.result?.added_types.includes('orchestrator::Field'),
      JSON.stringify(registered)
    )
    const updated = await call('describe_backend_configuration', {
      configuration_path: ['Executables'],
    })
    assert.equal(
      updated.configuration_digest,
      registered.result.configuration_digest
    )
    assert.notEqual(
      updated.configuration_digest,
      registration.configuration_digest
    )
    assert.deepEqual(updated.configuration.Mesh, section.configuration.Mesh)
    assert.equal(
      (await read(profile)).configuration.Executables.Field.binary.value,
      binary
    )

    const stale = await client.callTool({
      name: 'add_configuration_entry',
      arguments: { ...registration, entry: 'AnotherField' },
    })
    assert.equal(stale.structuredContent?.error?.code, 'stale_configuration')
    const duplicate = await client.callTool({
      name: 'add_configuration_entry',
      arguments: {
        ...registration,
        configuration_digest: updated.configuration_digest,
      },
    })
    assert.equal(
      duplicate.structuredContent?.error?.code,
      'configuration_entry_exists'
    )
    console.log(
      JSON.stringify({
        registration: registered.result,
        candidates: candidates.length,
      })
    )

    if (dashboardPython) {
      let digest = updated.configuration_digest
      for (const [entry, mode, path] of [
        ['MeshPreview', 'mesh', 'mesh.png'],
        ['SolutionPreview', 'solution', 'solution.png'],
      ]) {
        const response = await call('add_configuration_entry', {
          section_path: ['Executables'],
          entry,
          configuration_digest: digest,
          definition: tree({
            target: 'local',
            binary: binary,
            kind: 'V1 compatible backend',
            transport: 'CLI',
            node_id: entry,
            display_name:
              mode === 'mesh' ? 'Render input mesh' : 'Render solution',
            argv: {
              0: join(scene, 'preview_grid.py'),
              1: mode,
              2: '{inputs.grid}',
              3: '{outputs.preview}',
            },
            environment: { MPLCONFIGDIR: join(directory, 'matplotlib') },
            inputs: { grid: { type: 'file' } },
            outputs: { preview: { type: 'file', path } },
          }),
        })
        digest = response.result.configuration_digest
      }
    }

    await call('describe_service', { refresh: true })
    const search = await call('search_nodes', { query: 'Populate field' })
    const field = search.nodes.find(
      ({ type }) => type === 'orchestrator::Field'
    )
    assert.ok(field, JSON.stringify(search))
    const describe = (type, scope = []) =>
      call('describe_node', { type, scope })
    const { definition } = await describe(field.type)
    assert.equal(definition.inputs.mesh.type, 'orchestrator::file')
    assert.equal(definition.outputs.field.type, 'orchestrator::file')
    assert.ok(definition.configuration?.run_policy)
    console.log(
      JSON.stringify({
        executable: field.type,
        inputs: definition.inputs,
        outputs: definition.outputs,
        parameters: definition.configuration,
      })
    )

    const meshType = 'orchestrator::Mesh'
    const {
      definition: mesh,
      child_scope,
      child_backend,
    } = await describe(meshType)
    assert.equal(mesh.dynamic_ports.outputs.binding, 'alias')
    const vtk = await call('search_nodes', {
      query: 'GridOut::write_vtk<2>',
      scope: child_scope,
    })
    assert.ok(vtk.nodes.some((node) => node.type === 'GridOut::write_vtk<2>'))
    const types = [
      ['triangulation', 'dealii::Triangulation<2, 2>'],
      ['shape', 'std::string', 'hyper_cube'],
      ['bounds', 'std::string', '0: 1: false'],
      ['generate', 'GridGenerator::generate_from_name_and_arguments<2>'],
      ['refine', 'Triangulation<2>::refine_global'],
      ['refinements', 'unsigned int', '2'],
      ['writer', 'dealii::GridOut'],
      ['filename', 'std::string', '{output:mesh_vtk}'],
      ['stream', 'std::ofstream'],
      ['write', 'GridOut::write_vtk<2>'],
    ]
    const descriptions = await Promise.all(
      [...new Set(types.map(([, type]) => type))].map(async (type) => [
        type,
        (await describe(type, child_scope)).definition,
      ])
    )
    const childRegistry = Object.fromEntries(descriptions)
    const registry = {
      __backend: { id: service.id },
      [meshType]: {
        ...mesh,
        value: { registry: { __backend: child_backend, ...childRegistry } },
      },
      [field.type]: definition,
      'orchestrator::LocalFile': (await describe('orchestrator::LocalFile'))
        .definition,
    }
    if (dashboardPython)
      for (const type of [
        'orchestrator::MeshPreview',
        'orchestrator::SolutionPreview',
      ])
        registry[type] = (await describe(type)).definition
    let document
    const add = async (type, id, settings, path = []) => {
      ;({ document } = await call('add_workflow_node', {
        document,
        type,
        id,
        settings,
        path,
      }))
    }
    const link = async (from, output, to, input, path = []) => {
      ;({ document } = await call('connect_workflow_ports', {
        document,
        path,
        source: { node: from, port: output },
        target: { node: to, port: input },
      }))
    }
    await add(meshType, 'mesh', {
      file_outputs: [{ id: 'mesh_vtk', port_id: 'mesh_vtk' }],
    })
    for (const [id, type, value] of types) {
      const settings =
        dashboardPython && id === 'refinements'
          ? { value, configuration: { value } }
          : value === undefined
            ? undefined
            : { value }
      await add(type, id, settings, ['mesh'])
    }
    for (const connection of [
      ['triangulation', 'result', 'generate', 'triangulation'],
      ['shape', 'result', 'generate', 'grid_generator_function_name'],
      ['bounds', 'result', 'generate', 'grid_generator_function_arguments'],
      ['generate', 'triangulation', 'refine', 'triangulation'],
      ['refinements', 'result', 'refine', 'n_refinements'],
      ['filename', 'result', 'stream', 'file_name'],
      ['writer', 'result', 'write', 'grid_out'],
      ['refine', 'triangulation', 'write', 'triangulation'],
      ['stream', 'result', 'write', 'output_file'],
    ]) {
      const [from, output, to, input] = connection
      const type = (id) => types.find(([key]) => key === id)[1]
      assert.ok(
        childRegistry[type(from)].outputs[output] &&
          childRegistry[type(to)].inputs[input]
      )
      await link(from, output, to, input, ['mesh'])
    }
    const addFile = (id, path, consumed) =>
      add('orchestrator::LocalFile', id, {
        configuration: {
          ...Object.fromEntries(
            Object.entries(
              registry['orchestrator::LocalFile'].configuration
            ).map(([key, leaf]) => [key, leaf.value])
          ),
          path,
          location: 'rundir',
          output_file: 'true',
          input_file: String(consumed),
        },
      })
    await add(field.type, 'field')
    await addFile('mesh_file', 'mesh.vtk', true)
    await addFile('field_file', solution, Boolean(dashboardPython))
    await link('mesh', 'mesh_vtk', 'mesh_file', 'Produced by')
    await link('mesh_file', 'Read by', 'field', 'mesh')
    await link('field', 'field', 'field_file', 'Produced by')

    if (dashboardPython) {
      await add('orchestrator::MeshPreview', 'mesh_preview')
      await add('orchestrator::SolutionPreview', 'solution_preview')
      await addFile('mesh_png', 'mesh.png', false)
      await addFile('solution_png', 'solution.png', false)
      await link('mesh_file', 'Read by', 'mesh_preview', 'grid')
      await link('field_file', 'Read by', 'solution_preview', 'grid')
      await link('mesh_preview', 'preview', 'mesh_png', 'Produced by')
      await link('solution_preview', 'preview', 'solution_png', 'Produced by')
      document = await authorDashboard(document)
    }

    const workflowPath = join(directory, 'workflow.json')
    await write(workflowPath, document)
    const saved = await read(workflowPath)
    assert.deepEqual(saved, document)
    const definitions = editorDefinitions(saved, registry)
    const editor = openWorkflow(saved, definitions, true)
    const reopened = saveWorkflow(editor.network, definitions)
    assert.deepEqual(JSON.parse(JSON.stringify(reopened)), saved)
    const result = await validate(saved)
    assert.equal(result.result?.valid, true, JSON.stringify(result))
    if (values['run-dashboard']) await runDashboard(saved)
    const broken = structuredClone(saved)
    broken.workflow.edges['1'].target.port = 'missing_mesh'
    const failure = await validate(broken, 'incompatible_port')
    assert.equal(
      failure.error?.code,
      'incompatible_port',
      JSON.stringify(failure)
    )
    assert.deepEqual(failure.error.node_path, ['field'])
    console.log(
      JSON.stringify({
        profile,
        document: workflowPath,
        mesh: result,
        wrong_port: failure,
      })
    )
  }
} finally {
  await client.close()
}

async function authorDashboard(document) {
  const refinement = {
    node_path: ['mesh', 'refinements'],
    configuration_path: ['value'],
    label: 'Global refinements',
  }
  ;({ document } = await call('expose_dashboard_input', {
    document,
    node_path: refinement.node_path,
    parameter_path: refinement.configuration_path,
    type: 'unsigned int',
  }))
  const initial = await call('inspect_workflow_dashboard', { document })
  assert.ok(
    initial.inputs.some(
      (input) =>
        JSON.stringify(input.node_path) ===
          JSON.stringify(refinement.node_path) && input.type === 'unsigned int'
    )
  )
  // These static filenames come from the three targets registered above.
  // Run discovery below verifies the service's reported producer paths.
  const source = (nodeId, name) => ({ node_path: [nodeId], name })
  const meshItems = [
    {
      id: 'preview',
      kind: 'image',
      label: 'Input mesh',
      source: source('mesh_preview', 'mesh.png'),
    },
  ]
  const solutionItems = [
    {
      id: 'preview',
      kind: 'image',
      label: 'Sample solution',
      source: source('solution_preview', 'solution.png'),
    },
    {
      id: 'vtu',
      kind: 'open_artifact',
      label: 'Open solution VTU',
      source: source('field', 'solution.vtu'),
    },
  ]
  ;({ document } = await call('set_workflow_dashboard', {
    document,
    dashboard: {
      version: 1,
      default_view: 'main',
      views: {
        main: {
          name: 'CORAL mesh and solution',
          panels: [
            {
              id: 'commands',
              label: 'Simulation controls',
              grid: { x: 0, y: 0, w: 6, h: 5 },
              items: [
                { id: 'settings', kind: 'inputs', fields: [refinement] },
                { id: 'run', kind: 'run_controls' },
                { id: 'status', kind: 'run_status' },
              ],
            },
            {
              id: 'pages',
              label: 'Result pages',
              grid: { x: 6, y: 0, w: 6, h: 5 },
              items: [
                {
                  id: 'mesh',
                  kind: 'dashboard_link',
                  label: 'Mesh details',
                  view_id: 'mesh',
                },
                {
                  id: 'solution',
                  kind: 'dashboard_link',
                  label: 'Solution details',
                  view_id: 'solution',
                },
              ],
            },
          ],
        },
        mesh: {
          name: 'Mesh details',
          panels: [
            {
              id: 'detail',
              grid: { x: 0, y: 0, w: 12, h: 10 },
              items: meshItems,
            },
          ],
        },
        solution: {
          name: 'Solution details',
          panels: [
            {
              id: 'detail',
              grid: { x: 0, y: 0, w: 12, h: 10 },
              items: solutionItems,
            },
          ],
        },
      },
    },
  }))
  const conflicting = await client.callTool({
    name: 'edit_workflow_dashboard',
    arguments: {
      document,
      edits: [
        {
          action: 'put_panel',
          view: 'main',
          panel: 'commands',
          grid: { x: 0, y: 0, w: 12, h: 5 },
        },
      ],
    },
  })
  assert.equal(conflicting.structuredContent?.error?.code, 'invalid_dashboard')
  const edits = [
    {
      action: 'put_panel',
      view: 'main',
      panel: 'commands',
      grid: { x: 0, y: 0, w: 12, h: 5 },
    },
    {
      action: 'put_panel',
      view: 'main',
      panel: 'mesh',
      label: 'Input mesh',
      grid: { x: 0, y: 5, w: 6, h: 8 },
      items: meshItems,
      index: 1,
    },
    {
      action: 'put_panel',
      view: 'main',
      panel: 'solution',
      label: 'Sample solution',
      grid: { x: 6, y: 5, w: 6, h: 8 },
      items: solutionItems,
      index: 2,
    },
    {
      action: 'put_panel',
      view: 'main',
      panel: 'pages',
      grid: { x: 0, y: 13, w: 12, h: 3 },
    },
  ]
  const edited = await call('edit_workflow_dashboard', { document, edits })
  const { dashboard } = await call('inspect_workflow_dashboard', edited)
  assert.deepEqual(
    dashboard.views.main.panels.map(({ id }) => id),
    ['commands', 'mesh', 'solution', 'pages']
  )
  assert.deepEqual(
    dashboard.views.main.panels[0].items,
    document.extensions['dealiix.dashboard.v1'].views.main.panels[0].items
  )
  return edited.document
}

async function completeRun(document, request_key) {
  const { result: started } = await call('submit_workflow', {
    document,
    request_key,
  })
  assert.ok(started?.run_id, JSON.stringify(started))
  const run_id = started.run_id
  const deadline = Date.now() + 120_000
  let result
  do {
    ;({ result } = await call('inspect_workflow_run', { run_id }))
    if (['succeeded', 'failed', 'cancelled'].includes(result?.state)) break
    await delay(500)
  } while (Date.now() < deadline)
  assert.equal(result?.state, 'succeeded', JSON.stringify(result))
  return result
}

async function runDashboard(document) {
  const { run_id, state } = await completeRun(document, 'coral-dashboard-demo')
  const { artifacts } = await call('inspect_workflow_dashboard', {
    document,
    run_id,
  })
  const results = [
    ['mesh_preview', 'mesh.png', 'image/png'],
    ['solution_preview', 'solution.png', 'image/png'],
    ['field', 'solution.vtu', 'application/vnd.vtk'],
  ].map(([node, name, mime]) => {
    const artifact = artifacts.find(
      ({ source }) =>
        source.node_path.length === 1 &&
        source.node_path[0] === node &&
        source.name === name
    )
    assert.equal(artifact?.media_type, mime, JSON.stringify(artifacts))
    return artifact
  })
  console.log(JSON.stringify({ run_id, state, artifacts: results }))
}
