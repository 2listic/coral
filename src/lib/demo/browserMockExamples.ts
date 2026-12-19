import type { SavedWorkflow } from '../types/executionService'
import poisson from './immersxCoupledPoisson.json'

export const browserMockExamples = {
  starter: 'Starter task',
  sampling: 'Sample analysis (simulated)',
  immersx: 'ImmersX Coupled Poisson (validation only)',
}

export type BrowserMockExample = keyof typeof browserMockExamples

const samples = 'demo::Samples'
const double = 'double'
const integer = 'int'

function ports(types: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(types).map(([name, type]) => [name, { name, type }])
  )
}

function task(
  type: string,
  display_name: string,
  inputs: Record<string, string> = {},
  outputs: Record<string, string> = {}
) {
  return { type, display_name, inputs: ports(inputs), outputs: ports(outputs) }
}

const mockDefinitions = {
  'browser-demo::Task': task('browser-demo::Task', 'Simulated task'),
  'demo::Sample': task('demo::Sample', 'Generate samples', {}, { samples }),
  'demo::Filter': task(
    'demo::Filter',
    'Filter samples',
    { samples, threshold: double },
    { samples }
  ),
  'demo::Mean': task(
    'demo::Mean',
    'Sample mean',
    { samples },
    { mean: double }
  ),
  'demo::Count': task(
    'demo::Count',
    'Sample count',
    { samples },
    { count: integer }
  ),
  'demo::Report': task('demo::Report', 'Summarize samples', {
    'Raw mean': double,
    'Filtered mean': double,
    count: integer,
  }),
  double: {
    ...task(double, 'Double', {}, { self: double }),
    node_type: 'elementary_constructor',
    scalar: 'number',
    value: '0',
    inputs: {
      value: { name: 'value', type: double, configuration_path: ['value'] },
    },
  },
}

const endpoint = (node: string, port: string) => ({ node, port })
const edge = (
  source: string,
  output: string,
  target: string,
  input: string
) => ({
  source: endpoint(source, output),
  target: endpoint(target, input),
})
const node = (type: string, x: number, y: number, options = {}) => ({
  kind: 'registered',
  type,
  position: { x, y },
  ...options,
})

const sampling = {
  nodes: {
    '0': node('demo::Sample', 0, 0),
    '1': node('double', 0, 215, { name: 'Threshold', value: '0.5' }),
    '2': node('demo::Mean', 330, -155, { name: 'Raw mean' }),
    '3': {
      kind: 'group',
      name: 'Filter and summarize',
      position: { x: 330, y: 120 },
      inputs: {
        samples: endpoint('0', 'samples'),
        threshold: endpoint('0', 'threshold'),
      },
      outputs: {
        mean: endpoint('1', 'mean'),
        count: endpoint('2', 'count'),
      },
      workflow: {
        nodes: {
          '0': node('demo::Filter', 0, 60),
          '1': node('demo::Mean', 320, -45),
          '2': node('demo::Count', 320, 150),
        },
        edges: {
          '0': edge('0', 'samples', '1', 'samples'),
          '1': edge('0', 'samples', '2', 'samples'),
        },
      },
    },
    '4': node('demo::Report', 670, 0),
  },
  edges: {
    '0': edge('0', 'samples', '2', 'samples'),
    '1': edge('0', 'samples', '3', 'samples'),
    '2': edge('1', 'self', '3', 'threshold'),
    '3': edge('2', 'mean', '4', 'Raw mean'),
    '4': edge('3', 'mean', '4', 'Filtered mean'),
    '5': edge('3', 'count', '4', 'count'),
  },
}

export function browserMockFixture(example: BrowserMockExample): {
  definitions: Record<string, unknown>
  workflow: SavedWorkflow['workflow']
  backend: string
} {
  if (example === 'immersx')
    return {
      definitions: poisson.registry,
      workflow: poisson.workflow,
      backend: 'immersx-demo',
    }
  return {
    definitions: mockDefinitions,
    workflow:
      example === 'sampling'
        ? sampling
        : { nodes: { '0': node('browser-demo::Task', 0, 0) }, edges: {} },
    backend: 'browser-demo',
  }
}
