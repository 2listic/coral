import { expect, it } from 'vitest'
import { canvasRegistry } from '../../../protocol/registry.mjs'
import {
  NodeType,
  TypeField,
  type LeanNodes,
  type NetworkEdges,
  type StandardNodeDefinition,
  type SubGraphNodeDefinition,
} from '../types/nodeTypes'
import {
  dashboardFields,
  dashboardInputSections,
  subnetworkInputFields,
} from './dashboardFields'

it('offers only exposed input leaves without an upstream producer', () => {
  const leaf = {
    value: '4',
    default_value: '2',
    documentation: '',
    pattern_description: '[Integer]',
  }
  const input = (path: string[]) => ({
    path,
    input_port_id: path.at(-1),
    type: 'int',
    input: true,
    output: false,
  })
  const configuration = {
    Solver: { steps: leaf, tolerance: leaf },
    hidden: leaf,
    result: leaf,
  }
  const groups = dashboardFields({
    workflow: {
      nodes: {
        0: { type: 'int', value: '3' },
        1: {
          type: 'solver',
          configuration,
          configuration_exposures: {
            exposures: [
              input(['Solver', 'steps']),
              input(['Solver', 'tolerance']),
              input(['removed']),
              { ...input(['result']), input: false, output: true },
            ],
          },
        },
      },
      edges: {
        0: {
          source: 0,
          target: 1,
          target_handle: 'tolerance',
        },
      },
    },
  })
  expect(
    groups.map((group) =>
      group.fields.map((field) => [field.label, field.kind])
    )
  ).toEqual([[['Solver / steps', 'integer']]])
})

const path = (name: string) => ['parameters', name]
const input = (name: string) => name

function group(
  name: string,
  nodes: LeanNodes,
  inputs: Record<string, { node: string; port: string }>,
  edges: NetworkEdges = {}
): SubGraphNodeDefinition {
  return {
    name,
    type: TypeField.CORAL_NETWORK,
    node_type: NodeType.NETWORK,

    inputs: Object.fromEntries(
      Object.keys(inputs).map((id) => [
        id,
        { name: id, type: 'double' as import('../types/nodeTypes').Type },
      ])
    ),
    outputs: {},
    group_bindings: { inputs, outputs: {} },
    value: {
      author: '',
      date_time_utc: '',
      version: 1,
      workflow: { nodes, edges },
    },
  }
}

it('lists a stage input before its exposed child and keeps their selectors distinct', () => {
  const settings = {
    configuration: {
      Steps: {
        value: '2',
        default_value: '1',
        documentation: '',
        pattern_description: '[Integer]',
      },
    },
    configuration_exposures: {
      exposures: [
        {
          path: ['Steps'],
          type: 'int' as const,
          input: true,
          output: false,
          input_port_id: 'steps',
        },
      ],
    },
  }
  const stage = {
    ...group(
      'Stage',
      { 0: { type: 'solver', stable_id: 'child', ...settings } },
      {
        forwarded: { node: 'child', port: 'steps' },
      }
    ),
    ...settings,
  }
  const network = { workflow: { nodes: { 1: stage }, edges: {} } }
  const sources = dashboardFields(network).flatMap(({ fields }) =>
    fields.map((field) => field.source)
  )
  expect(sources).toEqual([
    { node_path: ['1'], configuration_path: ['Steps'] },
    { node_path: ['1', 'child'], configuration_path: ['Steps'] },
  ])
  expect(
    dashboardFields(network, [sources[1]]).map(({ name }) => name)
  ).toEqual(['Stage / child'])
})

it('offers a disconnected parameter exposed through every enclosing group', () => {
  const parameter = {
    value: 'normal',
    default_value: 'normal',
    documentation: '',
    editor: { kind: 'selection' },
  }
  const inner = group(
    'Simulation',
    {
      0: {
        type: 'solver',
        stable_id: 'solver',
        name: 'Window',
        configuration: {
          parameters: {
            condition: parameter,
            internal: { ...parameter },
            size: { ...parameter },
            wired: { ...parameter },
          },
        },
        configuration_exposures: {
          exposures: ['condition', 'internal', 'size', 'wired'].map((name) => ({
            path: path(name),
            input_port_id: name,
            type: 'selection',
            choices: ['normal', 'severe'],
            input: true,
            output: false,
          })),
        },
      },
      1: { type: 'Selection' },
    },
    {
      condition: { node: 'solver', port: input('condition') },
      inner: { node: 'solver', port: input('internal') },
      size: { node: 'solver', port: input('size') },
      wired: { node: 'solver', port: input('wired') },
    },
    { 0: { source: 1, target: 0, target_handle: input('wired') } }
  )
  const outer = group(
    'Heart',
    { 31: { ...inner, stable_id: 'simulation' } },
    {
      pressure: { node: 'simulation', port: 'condition' },
      size: { node: 'simulation', port: 'size' },
      wired: { node: 'simulation', port: 'wired' },
    }
  )
  const network = {
    workflow: {
      nodes: { 0: { type: 'Selection' }, 1: { type: 'Selection' }, 25: outer },
      edges: {
        0: { source: 0, target: 25, target_input: 0 },
        1: { source: 1, target: 25, target_handle: 'size' },
      },
    },
  }
  expect(dashboardFields(network)).toEqual([])

  const selected = ['condition', 'internal', 'size', 'wired'].map((name) => ({
    node_path: ['25', 'simulation', 'solver'],
    configuration_path: path(name),
    input_port_id: name,
    label: name,
  }))
  expect(
    dashboardFields(network, selected).flatMap(({ fields }) =>
      fields.map(({ label }) => label)
    )
  ).toEqual(['internal'])

  expect(
    subnetworkInputFields(network).map(({ name, fields }) => ({
      name,
      paths: fields.map(({ source }) => source.configuration_path),
    }))
  ).toEqual([
    { name: 'Heart / Simulation / Window', paths: [path('internal')] },
  ])
  const disconnected = {
    workflow: {
      nodes: { 1: network.workflow.nodes[1], 25: outer },
      edges: { 1: network.workflow.edges[1] },
    },
  }
  const groups = dashboardFields(disconnected)
  expect(groups).toHaveLength(1)
  expect(groups[0].name).toBe('Heart / Simulation / Window')
  expect(groups[0].fields).toEqual([
    {
      key: input('condition'),
      source: {
        node_path: ['25', 'simulation', 'solver'],
        configuration_path: path('condition'),
      },
      label: 'parameters / condition',
      leaf: parameter,
      type: 'selection',
      kind: 'selection',
      choices: ['normal', 'severe'],
    },
  ])
  groups[0].fields[0].leaf.value = 'severe'
  expect(parameter.value).toBe('severe')
})

it("offers an unconnected primitive's value port, without an exposure", () => {
  const leaf = (value: string) => ({
    value,
    default_value: value,
    documentation: '',
    pattern_description: '[Integer]',
  })
  const registry = canvasRegistry({
    __backend: { id: 'orchestrator' },
    int: {
      type: 'int',
      node_type: NodeType.ELEMENTARY_CONSTRUCTOR,
      inputs: {
        value: { name: 'value', type: 'int', configuration_path: ['value'] },
      },
      outputs: { self: { name: 'self', type: 'int' } },
      value: '0',
      configuration: { value: leaf('0'), output_value: leaf('{value}') },
      configuration_exposable: true,
    },
  }) as Record<string, StandardNodeDefinition>
  const first = leaf('5')
  const network = {
    workflow: {
      nodes: {
        0: {
          type: 'int',
          name: 'First int',
          configuration: { value: first, output_value: leaf('{value}') },
        },
        1: {
          type: 'int',
          name: 'Second int',
          configuration: { value: leaf('0'), output_value: leaf('{value}') },
        },
      },
      edges: { 0: { source: 0, source_output: 0, target: 1, target_input: 0 } },
    },
  }
  const findDefinition = (type: string) => registry[type]

  expect(dashboardFields(network)).toEqual([])
  const groups = dashboardFields(network, undefined, findDefinition)
  expect(groups.map((group) => group.name)).toEqual(['First int'])
  expect(groups[0].fields).toMatchObject([
    {
      key: 'value',
      source: { node_path: ['0'], configuration_path: ['value'] },
      label: 'value',
      kind: 'integer',
    },
  ])
  groups[0].fields[0].leaf.value = '7'
  expect(first.value).toBe('7')

  const placed = [{ node_path: ['0'], configuration_path: ['value'] }]
  expect(
    dashboardFields(network, placed, findDefinition)[0].fields
  ).toHaveLength(1)

  const grouped = {
    workflow: {
      nodes: {
        0: network.workflow.nodes[0],
        3: group(
          'Gruppo',
          {
            1: network.workflow.nodes[1],
            2: { ...network.workflow.nodes[1], name: 'Group-only int' },
          },
          {
            value: { node: '1', port: 'value' },
          }
        ),
      },
      edges: {},
    },
  }
  const fields = (workflow: Parameters<typeof dashboardFields>[0]) =>
    dashboardFields(workflow, undefined, findDefinition).flatMap(({ fields }) =>
      fields.map(({ source }) => source.node_path)
    )
  expect(fields(grouped)).toEqual([['0'], ['3', '1']])
  const sections = dashboardInputSections(grouped, findDefinition)
  expect(
    sections.map(({ path, groups }) => [
      path.map(({ name }) => name),
      groups.flatMap(({ fields }) =>
        fields.map(({ source }) => source.node_path)
      ),
    ])
  ).toEqual([
    [[], [['0'], ['3', '1']]],
    [['Gruppo'], [['3', '2']]],
  ])
  expect(
    fields({
      workflow: {
        ...grouped.workflow,
        edges: {
          0: { source: 0, target: 3, target_input: 0 },
        },
      },
    })
  ).toEqual([['0']])
})

it('uses the child registry for scalar-only literals and skips wired values', () => {
  const type = 'unsigned int'
  const ports = { inputs: {}, outputs: { self: { name: 'self', type } } }
  const registry = canvasRegistry({
    __backend: { id: 'test' },
    [type]: { type, node_type: NodeType.FUNCTION, ...ports },
    Stage: {
      type: 'Stage',
      inputs: {},
      outputs: {},
      value: {
        registry: {
          [type]: {
            type,
            node_type: NodeType.ELEMENTARY_CONSTRUCTOR,
            ...ports,
          },
        },
      },
    },
  }) as Record<string, StandardNodeDefinition>
  const first = { type, value: '2' }
  const child = group(
    'Disk',
    { 7: first, 8: { type, value: '4' } },
    {},
    { 0: { source: 7, target: 8, target_handle: 'value' } }
  )
  child.type = 'Stage'
  const network = {
    workflow: { nodes: { 0: { type, value: '1' }, 1: child }, edges: {} },
  }
  const lookup = (t: string) => registry[t]
  const sections = dashboardInputSections(network, lookup)
  expect(sections).toHaveLength(1)
  expect(sections[0].groups).toHaveLength(1)
  const field = sections[0].groups[0].fields[0]
  expect(field.source).toEqual({
    node_path: ['1', '7'],
    configuration_path: ['value'],
  })
  expect(first).toEqual({ type, value: '2' })
  const selected = dashboardFields(network, [field.source], lookup)
  selected[0].fields[0].leaf.value = '3'
  expect(first.value).toBe('3')
  expect(field.leaf.value).toBe('3')
})
