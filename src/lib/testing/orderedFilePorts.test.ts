import { publishTemplate } from '../../../protocol/registry.mjs'
import { expect, it } from 'vitest'
import {
  editorDefinitions,
  openWorkflow,
  saveWorkflow,
} from '../../../protocol/workflow.mjs'
import type { SavedWorkflow } from '../types/executionService'
import { isSubGraphNodeDefinition } from '../types/nodeTypes'

it('round-trips numbered Python file ports through a group boundary', () => {
  const file = 'orchestrator::RemoteFile'
  const stage = 'orchestrator::Python'
  const fileType = 'orchestrator::file'
  const ports = {
    [file]: {
      inputs: {},
      outputs: { 'Read by': { name: 'Read by', type: fileType } },
    },
    [stage]: {
      inputs: {
        'Input files': {
          name: 'Input file',
          type: fileType,
          max_connections: null,
        },
      },
      outputs: {},
    },
  }
  const registry = {
    __backend: { id: 'orchestrator' },
    [file]: { type: file, ...ports[file] },
    [stage]: {
      type: stage,
      ...ports[stage],
      dynamic_ports: {
        inputs: {
          type: fileType,
          label: 'Input file',
          binding: 'path',
          replace: ['Input files'],
        },
      },
    },
  }
  const bindings = {
    first: { node: '0', port: 'input-file-1' },
    second: { node: '0', port: 'input-file-2' },
  }
  const document: SavedWorkflow = {
    version: 1,
    registry: 'orchestrator',
    registries: { orchestrator: ports },
    workflow: {
      nodes: {
        '0': { kind: 'registered', type: file },
        '1': { kind: 'registered', type: file },
        '2': {
          kind: 'group',
          inputs: bindings,
          outputs: {},
          workflow: {
            nodes: {
              '0': {
                kind: 'registered',
                type: stage,
                file_inputs: ['z.csv', 'a.csv'],
              },
            },
            edges: {},
          },
        },
      },
      edges: {
        '0': {
          source: { node: '0', port: 'Read by' },
          target: { node: '2', port: 'first' },
        },
        '1': {
          source: { node: '1', port: 'Read by' },
          target: { node: '2', port: 'second' },
        },
      },
    },
  }
  const { network } = openWorkflow(document, registry, true)
  const group = network.workflow.nodes['2']
  if (!isSubGraphNodeDefinition(group)) throw new Error('Expected a group')
  expect(Object.values(group.inputs).map((port) => port.name)).toEqual([
    'Input file 1 · z.csv',
    'Input file 2 · a.csv',
  ])
  expect(saveWorkflow(network, registry).workflow).toMatchObject(
    document.workflow
  )
})

it('round-trips the numbered mesh input of a delegated CORAL stage', () => {
  const stage = 'orchestrator::CoralImmersX'
  const childScope = JSON.stringify(['orchestrator', stage])
  const file = 'orchestrator::RemoteFile'
  const fileType = 'orchestrator::file'
  const ports = {
    [stage]: {
      inputs: {
        'Input files': {
          name: 'Input files',
          type: fileType,
          max_connections: null,
        },
      },
      outputs: {},
    },
    [file]: {
      inputs: {},
      outputs: { 'Read by': { name: 'Read by', type: fileType } },
    },
  }
  const registry = {
    __backend: { id: 'orchestrator' },
    [stage]: {
      ...ports[stage],
      type: stage,
      node_type: 'network',
      dynamic_ports: {
        inputs: {
          type: fileType,
          label: 'Input file',
          binding: 'path',
          replace: ['Input files'],
        },
      },
      value: { registry: { __backend: { id: 'coral', plugin: 'immersx' } } },
    },
    [file]: { type: file, ...ports[file] },
  }
  const document: SavedWorkflow = {
    version: 1,
    registry: 'orchestrator',
    registries: { orchestrator: ports, [childScope]: {} },
    workflow: {
      nodes: {
        '0': { kind: 'registered', type: file },
        '1': {
          kind: 'delegated',
          type: stage,
          registry: childScope,
          file_inputs: ['bulk-grid.vtk'],
          workflow: { nodes: {}, edges: {} },
        },
      },
      edges: {
        '0': {
          source: { node: '0', port: 'Read by' },
          target: { node: '1', port: 'input-file-1' },
        },
      },
    },
  }

  const { network } = openWorkflow(document, registry, true)
  const node = network.workflow.nodes['1']
  if (!isSubGraphNodeDefinition(node))
    throw new Error('Expected a delegated stage')
  expect(Object.values(node.inputs).map((port) => port.name)).toEqual([
    'Input file 1 · bulk-grid.vtk',
  ])
  expect(saveWorkflow(network, registry).workflow).toMatchObject(
    document.workflow
  )
})

it('resolves named scalar slots by stable ID across relabeling, reordering and offline saving', () => {
  const receive = 'signals::sample'
  const send = 'signals::source'
  const family = { type: 'double', label: 'Measurement', binding: 'name' }
  const staticPort = { name: 'Calibration', type: 'double' }
  const signatures = {
    [send]: { inputs: {}, outputs: { reading: staticPort } },
    [receive]: {
      inputs: { calibration: staticPort },
      outputs: {},
      dynamic_ports: { inputs: family },
    },
  }
  const registry = {
    __backend: { id: 'signals' },
    [send]: { type: send, ...signatures[send] },
    [receive]: { type: receive, ...signatures[receive] },
  }
  const first = { port_id: 'p7', name: 'First reading', type: 'double' }
  const second = { port_id: 'p3', name: 'Outlet pressure', type: 'double' }
  const document = {
    version: 1 as const,
    registry: 'signals',
    registries: { signals: signatures },
    workflow: {
      nodes: {
        '0': { kind: 'registered', type: send },
        '1': {
          kind: 'registered',
          type: receive,
          instance_ports: { inputs: [first, second] },
        },
      },
      edges: {
        '0': {
          source: { node: '0', port: 'reading' },
          target: { node: '1', port: 'p3' },
        },
      },
    },
  }
  expect(
    openWorkflow(document, registry).network.workflow.edges['0'].target_input
  ).toBe(2)
  second.name = 'Downstream reading'
  document.workflow.nodes['1'].instance_ports.inputs.reverse()
  const offline = editorDefinitions(document, { __backend: { id: 'signals' } })
  const { network } = openWorkflow(document, offline, true)
  expect(network.workflow.edges['0'].target_handle).toBe('p3')
  expect(saveWorkflow(network, offline).workflow).toEqual(document.workflow)
  expect(() =>
    openWorkflow(document, {
      ...registry,
      [receive]: { ...registry[receive], dynamic_ports: { outputs: family } },
    })
  ).toThrow(/Incompatible instance inputs/)
  first.port_id = 'calibration'
  expect(() => openWorkflow(document, registry)).toThrow(
    /Duplicate instance input/
  )
})

it('carries finite output capacity through two group boundaries', async () => {
  const { default: fixture } = await import(
    '../../../test_files/group-output-capacity.json'
  )
  const document = structuredClone(fixture) as SavedWorkflow
  const registry = {
    __backend: { id: 'test' },
    Emit: {
      type: 'Emit',
      inputs: {},
      outputs: { out: { name: 'out', type: 'double', max_connections: 2 } },
    },
    Sink: {
      type: 'Sink',
      inputs: { in: { name: 'in', type: 'double' } },
      outputs: {},
    },
  }
  for (const editor of [false, true]) {
    const { network } = openWorkflow(document, registry, editor)
    const outer = network.workflow.nodes['0']
    if (!isSubGraphNodeDefinition(outer)) throw Error('Missing group')
    expect(
      Object.values(publishTemplate(outer).outputs)[0].max_connections
    ).toBe(1)
    if (editor) {
      expect(saveWorkflow(network, registry).workflow.edges).toEqual(
        document.workflow.edges
      )
      network.workflow.edges['1'] = {
        ...network.workflow.edges['0'],
        target: 2,
      }
      expect(() => saveWorkflow(network, registry)).toThrow(/connection limit/)
    }
  }
  document.workflow.edges['1'] = {
    source: { node: '0', port: 'flow' },
    target: { node: '2', port: 'in' },
  }
  expect(() => openWorkflow(document, registry, true)).toThrow(
    /connection limit/
  )
})

it.each([null, 2])(
  'round-trips an input with limit %s shared across two group boundaries',
  (limit) => {
    const input = { name: 'After', type: 'dependency', max_connections: limit }
    const output = { name: 'Done', type: 'dependency' }
    const signatures = {
      Emit: { inputs: {}, outputs: { out: output } },
      Sink: { inputs: { in: input }, outputs: {} },
    }
    const registry = {
      __backend: { id: 'test' },
      Emit: { type: 'Emit', ...signatures.Emit },
      Sink: { type: 'Sink', ...signatures.Sink },
    }
    const emit = { kind: 'registered', type: 'Emit' }
    const edge = (source: string, target: string, port: string) => ({
      source: { node: source, port: 'out' },
      target: { node: target, port },
    })
    const group = (port: string, workflow: SavedWorkflow['workflow']) => ({
      kind: 'group',
      inputs: { after: { node: '0', port } },
      outputs: {},
      workflow,
    })
    const document: SavedWorkflow = {
      version: 1,
      registry: 'test',
      registries: { test: signatures },
      workflow: {
        nodes: {
          '0': group('after', {
            nodes: {
              '0': group('in', {
                nodes: { '0': { kind: 'registered', type: 'Sink' }, '1': emit },
                edges: { '0': edge('1', '0', 'in') },
              }),
            },
            edges: {},
          }),
          '1': emit,
          '2': emit,
        },
        edges: { '0': edge('1', '0', 'after') },
      },
    }
    for (const editor of [false, true]) {
      const { network } = openWorkflow(document, registry, editor)
      const outer = network.workflow.nodes['0']
      if (!isSubGraphNodeDefinition(outer)) throw Error('Missing group')
      expect(
        Object.values(publishTemplate(outer).inputs)[0].max_connections
      ).toBe(limit === null ? null : 1)
      if (editor) {
        expect(saveWorkflow(network, registry).workflow.edges).toEqual(
          document.workflow.edges
        )
        network.workflow.edges['1'] = {
          ...network.workflow.edges['0'],
          source: 2,
        }
        if (limit === null) {
          expect(saveWorkflow(network, registry).workflow.edges['1']).toEqual(
            edge('2', '0', 'after')
          )
        } else {
          expect(() => saveWorkflow(network, registry)).toThrow(
            /connection limit/
          )
        }
      }
    }
    if (limit === 2) {
      document.workflow.edges['1'] = edge('2', '0', 'after')
      expect(() => openWorkflow(document, registry, true)).toThrow(
        /connection limit/
      )
      delete document.workflow.edges['1']
      const implicit = { ...input, max_connections: undefined }
      const defaultRegistry = {
        ...registry,
        Sink: { ...registry.Sink, inputs: { in: implicit } },
      }
      expect(() => openWorkflow(document, defaultRegistry, true)).toThrow(
        /Invalid group binding/
      )
    }
  }
)
