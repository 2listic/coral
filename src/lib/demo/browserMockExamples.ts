import { dashboardKey } from '../dashboard/layout'
import type { DashboardDocument } from '../dashboard/model'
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

function scalar(type: string, label: string, kind: 'number' | 'integer') {
  return {
    ...task(type, label, {}, { self: type }),
    node_type: 'elementary_constructor',
    scalar: kind,
    value: '0',
    inputs: {
      value: { name: 'value', type, configuration_path: ['value'] },
    },
  }
}

export const boardScan = 'demo::ThermalScan'

const mockDefinitions = {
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
  double: scalar(double, 'Double', 'number'),
  int: scalar(integer, 'Integer', 'integer'),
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

// Saved from Layout → Horizontal on the rendered example and both groups.
const sampling = {
  nodes: {
    '0': node('demo::Sample', 54.5, 325.5),
    '1': node('double', 84.5, 45, {
      name: 'Threshold',
      configuration: { value: 0.5 },
    }),
    '2': node('demo::Mean', 557, 339, { name: 'Raw mean' }),
    '3': {
      kind: 'group',
      name: 'Filter and summarize',
      position: { x: 507, y: 0 },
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
          '0': node('demo::Filter', 0, 85.5),
          '1': node('demo::Mean', 369, 227),
          '2': node('demo::Count', 368, 0),
        },
        edges: {
          '0': edge('0', 'samples', '1', 'samples'),
          '1': edge('0', 'samples', '2', 'samples'),
        },
      },
    },
    '4': {
      kind: 'group',
      name: 'Summarize samples',
      position: { x: 957, y: 85.5 },
      inputs: {
        'Raw mean': endpoint('0', 'value'),
        'Filtered mean': endpoint('1', 'value'),
        count: endpoint('2', 'value'),
      },
      outputs: {
        'Raw mean': endpoint('0', 'self'),
        'Filtered mean': endpoint('1', 'self'),
        count: endpoint('2', 'self'),
      },
      workflow: {
        nodes: {
          '0': node(double, 0, 0, { name: 'Raw mean' }),
          '1': node(double, 0, 229, { name: 'Filtered mean' }),
          '2': node(integer, 0, 458, { name: 'Sample count' }),
        },
        edges: {},
      },
    },
    '5': node(boardScan, 0, 496.5),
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

const samplingDashboard: DashboardDocument = {
  version: 1,
  default_view: 'analysis',
  views: {
    analysis: {
      name: 'Sample analysis',
      panels: [
        {
          id: 'selection',
          label: 'Sample selection',
          grid: { x: 0, y: 0, w: 6, h: 5 },
          items: [
            {
              id: 'threshold',
              kind: 'slider',
              label: 'Threshold',
              destination: { node_path: ['1'], configuration_path: ['value'] },
              start: 0,
              end: 1,
            },
            { id: 'run', kind: 'run_controls' },
            { id: 'status', kind: 'run_status' },
          ],
        },
        {
          id: 'results',
          label: 'Analysis results',
          grid: { x: 6, y: 0, w: 6, h: 5 },
          items: ['Raw mean', 'Filtered mean', 'Sample count'].map(
            (label, index) => ({
              id: 'statistic-' + index,
              kind: 'value',
              label,
              source: { node_path: ['4', String(index)], port: 'self' },
            })
          ),
        },
        {
          id: 'profile',
          label: 'Board A · column mean and peak (K) vs x (mm)',
          grid: { x: 0, y: 5, w: 6, h: 7 },
          items: [
            {
              id: 'curve',
              kind: 'csv_plot',
              source: { node_path: ['5'], name: 'profile.csv' },
              x_column: 'x_mm',
              y_columns: ['mean_K', 'peak_K'],
            },
          ],
        },
        {
          id: 'temperature',
          label: 'Board A · temperature rise (8 K, 6 mm²)',
          grid: { x: 6, y: 5, w: 6, h: 7 },
          items: [
            {
              id: 'map',
              kind: 'image',
              source: { node_path: ['5'], name: 'map.png' },
            },
          ],
        },
      ],
    },
  },
}

export function browserMockFixture(example: BrowserMockExample): {
  definitions: Record<string, unknown>
  workflow: SavedWorkflow['workflow']
  backend: string
  extensions?: SavedWorkflow['extensions']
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
    ...(example === 'sampling' && {
      extensions: { [dashboardKey]: samplingDashboard },
    }),
  }
}
