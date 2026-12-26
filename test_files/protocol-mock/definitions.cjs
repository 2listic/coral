const version = 1
const identity = { id: 'mock', version: '1' }
const operations = [
  'describe',
  'configure',
  'discover_nodes',
  'inspect_discovered_nodes',
  'import_workflow_source',
  'validate',
  'submit',
  'status',
  'pause',
  'resume',
  'cancel',
  'logs',
  'outputs',
  'replay',
  'migrate',
  'artifact',
  'list_workflows',
  'read_workflow',
  'write_workflow',
  'resolve_files',
  'read_parameters',
  'write_parameters',
]
const leaf = (value, pattern = '[Anything]') => ({
  value,
  default_value: value,
  documentation: '',
  pattern,
  pattern_description: pattern,
})
const argument = (name, type, connection_type) => ({
  port_id: name,
  name,
  type,
  connection_type,
})
const node = (type, fields = {}) => ({
  type,
  node_type: 'void_function',
  arguments: [],
  inputs: [],
  outputs: [],
  ...fields,
})
const literal = (type, value, fields = {}) =>
  node(type, {
    node_type: 'elementary_constructor',
    value,
    arguments: [argument('result', type, 'output')],
    outputs: [0],
    ...fields,
  })
const stringLiteral = literal('std::string', '')
const dependency = 'mock::dependency'
const artifact = 'mock::file'
const stageConfigurationSchema = {
  type: 'object',
  required: ['message', 'mode'],
  properties: {
    message: { properties: { value: { minLength: 1 } } },
    mode: { properties: { value: { enum: ['solve', 'replay'] } } },
  },
}
const file = (type) =>
  node(type, {
    display_name: type.split('::').at(-1),
    palette_section: 'Mock',
    arguments: [
      argument('Produced by', artifact, 'input'),
      argument('Read by', artifact, 'output'),
    ],
    inputs: [0],
    outputs: [1],
    configuration_exposable: true,
    configuration: {
      path: leaf('input.dat'),
      available: leaf('true', '[Bool]'),
      contents: leaf(''),
    },
    path_source: { path: ['path'] },
  })

function executable(type, greeting, measurement = false) {
  const pathFamily = (label, replace) => ({
    type: artifact,
    label,
    binding: 'path',
    min_connections: 1,
    max_connections: 1,
    replace: [replace],
  })
  return node(type, {
    display_name: measurement ? 'Measurement stage' : 'Mock executable',
    configuration_preview: true,
    configuration_exposable: true,
    supports_run_when: true,
    class_name: 'Solver',
    overload_group: 'Solver family',
    variant_name: measurement ? 'Measurement' : 'Local',
    palette_section: 'Mock',
    palette_subsection: 'Local',
    arguments: [
      { ...argument('After', dependency, 'input'), max_connections: null },
      argument('Completed', dependency, 'output'),
      { ...argument('Files', artifact, 'input'), max_connections: null },
      argument('Artifacts', artifact, 'output'),
      { ...argument('Duration', 'double', 'output'), runtime_value: true },
    ],
    inputs: [0, 2],
    outputs: [1, 3, 4],
    dynamic_ports: measurement
      ? {
          inputs: { type: 'double', label: 'Measurement', binding: 'name' },
          outputs: {
            type: artifact,
            label: 'Artifact',
            binding: 'alias',
            replace: ['Artifacts'],
          },
        }
      : {
          inputs: pathFamily('Source', 'Files'),
          outputs: pathFamily('Result', 'Artifacts'),
        },
    configuration: require('../../protocol/mockExecutable.mjs').template(
      greeting,
      // Preserve the field exposed by saved mock::Stage workflows.
      measurement ? 'message' : 'log_message'
    ),
    ...(measurement && { configuration_schema: stageConfigurationSchema }),
  })
}

function definitions(configuration) {
  const registry = {
    bool: literal('bool', 'false', { display_name: 'Option' }),
    int: literal('int', '0'),
    double: literal('double', '0'),
    'std::string': stringLiteral,
    'mock::Controls': node('mock::Controls', {
      display_name: 'Model controls',
      parameter_resource: {
        target_type: 'mock::Child',
        resource_id: 'demo-controls',
      },
    }),
    'mock::Selection': node('mock::Selection', {
      selection_source: true,
      value: 'hello',
      arguments: [
        {
          ...argument('Choice', 'selection', 'output'),
          choices: ['hello', 'goodbye'],
          configuration_path: ['choice'],
        },
      ],
      outputs: [0],
      configuration: {
        options: leaf('hello|goodbye'),
        choice: {
          ...leaf('hello', '[Selection hello|goodbye ]'),
          selection_options: 'options',
        },
      },
      configuration_exposable: true,
    }),
    'mock::LocalFile': file('mock::LocalFile'),
    'mock::RemoteFile': file('mock::RemoteFile'),
    'mock::GenericFile': {
      ...file('mock::GenericFile'),
      hidden: true,
    },
    'mock::Transfer': node('mock::Transfer', {
      arguments: [
        argument('Source', artifact, 'input'),
        { ...argument('Destination', artifact, 'output'), max_connections: 1 },
      ],
      inputs: [0],
      outputs: [1],
    }),
    'mock::Scale': node('mock::Scale', {
      configuration: {
        factor: leaf('2', '[Double]'),
        offset: leaf('0', '[Double]'),
      },
      configuration_exposable: true,
      arguments: [
        {
          ...argument('Sample', 'double', 'input'),
          runtime_input: true,
          min_connections: 1,
        },
        { ...argument('Result', 'double', 'output'), runtime_value: true },
      ],
      inputs: [0],
      outputs: [1],
    }),
    'mock::Executable': executable('mock::Executable', configuration.Greeting),
    'mock::Stage': executable('mock::Stage', configuration.Greeting, true),
    'mock::Child': node('mock::Child', {
      node_type: 'network',
      display_name: 'CORAL',
      palette_section: 'Mock',
      palette_subsection: 'Remote',
      workflow_inputs: true,
      file_references: {
        file_type: artifact,
        inputs: '@in[{id}]',
        outputs: '@out[{id}]',
      },
      dynamic_ports: {
        inputs: { type: artifact, label: 'Input file', binding: 'alias' },
        outputs: { type: artifact, label: 'Output file', binding: 'alias' },
      },
      value: {
        registry: {
          __backend: { id: 'coral', plugin: 'fixture' },
          'std::string': stringLiteral,
        },
      },
    }),
  }
  if (configuration.Functions?.Gain?.value === 'math::gain')
    registry['mock::Gain'] = { ...registry['mock::Scale'], type: 'mock::Gain' }
  return registry
}

module.exports = { definitions, identity, leaf, operations, version }
