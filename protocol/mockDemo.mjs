// Demo registry and task implementations for both CLI and browser hosts.
import { canvasRegistry, nativeRegistry } from './registry.mjs'
import { dispatchMock, memoryRunStore } from './mockService.mjs'
import { fail, prepare } from './mockWorkflow.mjs'
import { advance, queued, terminal } from './mockRun.mjs'

const samples = 'demo::Samples'
const double = 'double'
const integer = 'int'

function ports(types) {
  return Object.fromEntries(
    Object.entries(types).map(([name, type]) => [name, { name, type }])
  )
}

function task(type, display_name, inputs = {}, outputs = {}) {
  return { type, display_name, inputs: ports(inputs), outputs: ports(outputs) }
}

function scalarLeaf(value) {
  return {
    value,
    default_value: value,
    documentation: '',
    pattern: '[Anything]',
    pattern_description: '[Anything]',
  }
}

function measurement(type, label, name, valueType) {
  return {
    ...task(type, label, { samples }),
    outputs: { [name]: { name, type: valueType, runtime_value: true } },
  }
}

function scalar(type, label, kind) {
  return {
    ...task(type, label, {}, { self: type }),
    node_type: 'elementary_constructor',
    scalar: kind,
    value: '0',
    configuration: {
      value: scalarLeaf('0'),
      output_value: scalarLeaf('{value}'),
    },
    inputs: {
      value: { name: 'value', type, configuration_path: ['value'] },
    },
  }
}

export const boardScan = 'demo::ThermalScan'

export const mockDefinitions = {
  [boardScan]: {
    ...task(boardScan, 'Board A · prepared thermal scan'),
    outputs: {
      profile: {
        name: 'Profile',
        type: 'orchestrator::file',
        file_path: 'profile.csv',
      },
      map: {
        name: 'Temperature rise',
        type: 'orchestrator::file',
        file_path: 'map.png',
      },
    },
  },
  'demo::SampleStatistics': {
    ...task('demo::SampleStatistics', 'Sample statistics'),
    outputs: {
      mean: { name: 'Sample mean', type: double, runtime_value: true },
      count: { name: 'Sample count', type: integer, runtime_value: true },
    },
  },
  'demo::Sample': task('demo::Sample', 'Generate samples', {}, { samples }),
  'demo::Filter': task(
    'demo::Filter',
    'Filter samples',
    { samples, threshold: double },
    { samples }
  ),
  'demo::Mean': measurement('demo::Mean', 'Sample mean', 'mean', double),
  'demo::Count': measurement('demo::Count', 'Sample count', 'count', integer),
  double: scalar(double, 'Double', 'number'),
  int: scalar(integer, 'Integer', 'integer'),
}

const sampleSeries = [0.125, 0.25, 0.5, 0.75, 0.875]

function sampleMean(values) {
  const total = values.reduce((sum, sample) => sum + sample, 0)
  return Number((total / values.length).toFixed(6))
}

function simulate(type, inputs, configuredValue) {
  const { samples, threshold, value } = inputs
  switch (type) {
    case 'double':
    case 'int': {
      // An empty filtered series has no mean. Only unconnected inputs use a literal.
      const scalar = Object.hasOwn(inputs, 'value')
        ? value
        : Number(configuredValue)
      return typeof scalar === 'number' && Number.isFinite(scalar)
        ? { self: scalar }
        : {}
    }
    case 'demo::SampleStatistics':
      return { mean: sampleMean(sampleSeries), count: sampleSeries.length }
    case 'demo::Sample':
      return { samples: sampleSeries }
    case 'demo::Filter':
      return Array.isArray(samples) && typeof threshold === 'number'
        ? { samples: samples.filter((sample) => sample >= threshold) }
        : {}
    case 'demo::Mean':
      return Array.isArray(samples) && samples.length > 0
        ? { mean: sampleMean(samples) }
        : {}
    case 'demo::Count':
      return Array.isArray(samples) ? { count: samples.length } : {}
    default:
      return {}
  }
}

const period = 600

function groupMembers(plan, paths) {
  return Object.fromEntries(
    Object.entries(paths).flatMap(([id, path]) => {
      const members = plan.work.filter(
        (key) =>
          paths[key].length > path.length &&
          path.every((part, i) => paths[key][i] === part)
      )
      return members.length ? [[id, members]] : []
    })
  )
}

function refresh(run, now) {
  const { status, plan } = run
  while (!terminal.has(status.state) && run.nextTick <= now) {
    advance(run, run.nextTick, simulate)
    run.nextTick += period
    status.revision++
    for (const [id, members] of Object.entries(plan.groups)) {
      const states = members.map((key) => status.nodes[key].state)
      status.nodes[id].state = states.every((state) => state === 'succeeded')
        ? 'succeeded'
        : states.some((state) => state !== 'queued')
          ? 'running'
          : 'queued'
    }
  }
}

// Hosts provide bytes for the two prepared files. No user-supplied path is read.
export function demoService(options) {
  const {
    backend = 'browser-demo',
    definitions = mockDefinitions,
    store = memoryRunStore(),
    now = () => performance.now(),
    profile,
    map,
    validateTypes,
    configurationDiagnostic,
  } = options
  const immersx = backend === 'immersx-demo'
  const registry = {
    ...definitions,
    __backend: {
      id: backend,
      ...(immersx && { type_matching: 'coral-cpp' }),
      operations: immersx
        ? ['describe', 'validate']
        : ['describe', 'validate', 'submit', 'status', 'outputs', 'artifact'],
      configuration_digest: '',
      registry_digest: 'sha256:' + (immersx ? '2' : '1').repeat(64),
    },
  }
  const canvas = nativeRegistry(registry)
  const published = canvasRegistry(registry)
  const files = [
    {
      name: 'profile.csv',
      media_type: 'text/csv',
      artifact_revision: 'board-a-profile-v1',
    },
    {
      name: 'map.png',
      media_type: 'image/png',
      artifact_revision: 'board-a-map-v1',
    },
  ]
  const host = {
    registry: canvas,
    store,
    describe: () => registry,
    prepare(network, paths) {
      const plan = prepare(network, canvas, undefined, {
        configurationDiagnostic,
        validateTypes:
          validateTypes && ((workflow) => validateTypes(workflow, published)),
        tasks: true,
      })
      plan.groups = groupMembers(plan, paths)
      for (const id of Object.keys(plan.groups))
        plan.nodes[id] = { qualified_id: id, state: 'queued' }
      return plan
    },
    validation: () => ({ valid: true }),
    start(network, plan) {
      return {
        ...queued(network, canvas, undefined, plan),
        nextTick: now() + period,
      }
    },
    observe(run, request) {
      const {
        run_id,
        operation,
        node_path,
        qualified_id,
        name,
        offset,
        artifact_revision,
      } = request
      const previous = run.status.revision
      refresh(run, now())
      if (previous !== run.status.revision) store.save?.(run)
      if (operation === 'status') return run.status
      const ready = run.plan.work.filter(
        (id) =>
          run.plan.steps[id].type === boardScan &&
          run.status.nodes[id].state === 'succeeded'
      )
      if (operation === 'outputs')
        return {
          run_id,
          outputs: Object.fromEntries(ready.map((id) => [id, files])),
          node_paths: Object.fromEntries(
            ready.map((id) => [id, run.paths[id]])
          ),
        }
      const found = ready.some((id) =>
        node_path
          ? JSON.stringify(run.paths[id]) === JSON.stringify(node_path)
          : qualified_id === id
      )
      const file = files.find((entry) => entry.name === name)
      if (!found || !file)
        fail('artifact_not_found', 'No such simulated output.')
      if (
        artifact_revision !== undefined &&
        artifact_revision !== file.artifact_revision
      )
        fail('artifact_changed', 'The prepared file has changed.')
      const bytes = name === 'profile.csv' ? profile() : map()
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > bytes.length)
        fail('invalid_offset', 'Invalid file offset.')
      return { ...file, data: btoa(bytes.slice(offset)), next_offset: null }
    },
  }
  return (request) => dispatchMock(request, host)
}
