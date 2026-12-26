import { describe, expect, it, vi } from 'vitest'

// graphParser (imported by networkNode.ts) transitively loads registryStore and
// nodes stores, which try to initialise electron-store. Mock them to keep tests
// free of electron side-effects.
vi.mock('../stores/registryStore.svelte', () => ({
  getRegistryBackend: () => ({ id: 'coral' }),
  getNodeData: vi.fn(),
  getNetworkNodeDefinition: vi.fn(),
  addNetworkNode: vi.fn(),
}))

vi.mock('../stores/nodes.svelte', () => ({
  setNodes: vi.fn(),
  setEdges: vi.fn(),
  updateLastNodeId: vi.fn(),
}))
import type { Edge, Node } from '@xyflow/svelte'
import {
  NodeType,
  Type,
  type NodeDefinitions,
  type StandardNodeDefinition,
} from '../types/nodeTypes'
import { bundledCanvasNodes } from '../registry/bundledRegistry'
import flatGraph from '../../../test_files/network-mwe-simplified-qualified.json'
import networkNodeGraph from '../../../test_files/network-mwe-simplified-network-node-qualified.json'

import {
  createNetworkNodeDefinition,
  analyzeNetworkBoundary,
} from './networkNode'
import {
  clearConnectedExposures,
  explicitGroupExposure,
  setGroupExposure,
} from './groupExposure'
import { createOverloadNodeDefinition } from '../registry/overloadResolution'
import { groupPortLabels } from './groupPortLabels'

const makeCanvasNode = (
  id: string,
  data: NodeDefinitions,
  type = data.node_type,
  position = { x: 0, y: 0 }
): Node =>
  ({
    id,
    type,
    position,
    data,
  }) as Node

const makeEdge = (
  source: string,
  sourceHandle: string,
  target: string,
  targetHandle: string
): Edge =>
  ({
    id: `xy-edge__${source}${sourceHandle}-${target}${targetHandle}`,
    source,
    sourceHandle,
    target,
    targetHandle,
  }) as Edge

const defaultRegistry = bundledCanvasNodes()

// Build a canvas node from a lean protocol node using defaultRegistry for the full definition.
const protoNodeToCanvas = (
  id: string,
  protoNode: { type: string; position?: { x: number; y: number } }
): Node => {
  const data = defaultRegistry[protoNode.type]
  return makeCanvasNode(
    id,
    data,
    data.node_type as NodeType,
    protoNode.position ?? { x: 0, y: 0 }
  )
}

import { edgesFromProtocolToFlow } from './graphParser'

// Node IDs that are collapsed into the "Step1" network node in the network-node fixture.
// These correspond to the subset of flatGraph nodes that are not present at the top level
// of networkNodeGraph.
const STEP1_SUBGRAPH_IDS = new Set(['3', '5', '8', '10', '11'])

describe('networkNode utilities', () => {
  it('keeps an explicitly exposed shareable output when a CORAL group is wired internally', () => {
    const data = defaultRegistry['Triangulation<2>::refine_global']
    const source = setGroupExposure(
      setGroupExposure(
        makeCanvasNode('5', data),
        'triangulation',
        'in',
        'inputs'
      ),
      'triangulation',
      'out',
      'outputs'
    )
    const target = setGroupExposure(
      makeCanvasNode('6', data),
      'triangulation',
      'next',
      'inputs'
    )
    const edge = makeEdge('5', 'triangulation', '6', 'triangulation')
    const nodes = clearConnectedExposures([source, target], edge)
    const exposed = explicitGroupExposure(nodes, [])

    // Disconnecting later does not resurrect the previous exposure.
    expect([...exposed]).toEqual([
      ['5::["inputs","triangulation"]', 'in'],
      ['5::["outputs","triangulation"]', 'out'],
    ])
    const group = createNetworkNodeDefinition('Mesh', nodes, [], exposed)
    expect(group.outputs.out.passthrough_input).toBe('in')
    expect(group.group_bindings).toEqual({
      inputs: { in: { node: '5', port: 'triangulation' } },
      outputs: { out: { node: '5', port: 'triangulation' } },
    })
  })

  it('shows parameter group handles as field paths while retaining their IDs', () => {
    const input = 'end_s'
    const output = 'pressure_readback'
    const group = createNetworkNodeDefinition('Simulation Parameters', [], [])
    group.value.workflow.nodes['3'] = {
      type: 'settings',
      configuration_exposures: {
        exposures: [
          {
            path: ['parameters', 'end_s'],
            input: true,
            output: false,
            type: 'double',
            input_port_id: input,
          },
          {
            path: ['results', 'pressure'],
            output: true,
            input: false,
            type: 'double',
            output_port_id: output,
          },
        ],
      },
    }
    const from = '3:' + input
    const to = '3:' + output
    group.group_bindings = {
      inputs: { [from]: { node: '3', port: input } },
      outputs: { [to]: { node: '3', port: output } },
    }
    group.inputs = { [from]: { name: from, type: Type.DOUBLE } }
    group.outputs = { [to]: { name: to, type: Type.DOUBLE } }

    expect(groupPortLabels(group, 'inputs')[0]?.label).toBe(
      'parameters / end_s'
    )
    expect(groupPortLabels(group, 'outputs')[0]?.label).toBe(
      'results / pressure'
    )
    expect(Object.keys(group.inputs)).toEqual([from])
    expect(Object.keys(group.outputs)).toEqual([to])
    group.group_bindings.outputs = {
      'Outlet pressure': group.group_bindings.outputs[to],
    }
    group.outputs = { 'Outlet pressure': group.outputs[to] }
    expect(groupPortLabels(group, 'outputs')[0]?.label).toBe('Outlet pressure')
  })

  it('finds no boundary ports in an empty graph', () => {
    expect(analyzeNetworkBoundary([], [])).toMatchObject({
      inputs: {},
      outputs: {},
      group_bindings: { inputs: {}, outputs: {} },
      networkInputToInternalHandle: {},
      networkOutputToInternalHandle: {},
    })
  })

  it('preserves the input metadata on an exposed network input', () => {
    const definition: StandardNodeDefinition = {
      type: 'ParameterAcceptor::initialize',

      inputs: { parameters: { name: 'parameters', type: Type.STRING } },
      outputs: {},
      node_type: NodeType.VOID_FUNCTION,
    }

    const networkNode = createNetworkNodeDefinition(
      'ParameterLoader',
      [makeCanvasNode('1', definition)],
      []
    )

    expect(networkNode.value.backend).toEqual({ id: 'coral' })
    expect(networkNode.inputs['["1","parameters"]']).toMatchObject({
      name: 'parameters',
      type: Type.STRING,
    })
  })

  it('preserves a File path on an exposed group port', () => {
    const definition: StandardNodeDefinition = {
      type: 'demo::Writer',
      node_type: NodeType.VOID_FUNCTION,

      inputs: {},
      outputs: {
        Result: {
          name: 'Result',
          type: 'orchestrator::file' as Type,
          file_path: 'output.txt',
        },
      },
    }
    const writer = setGroupExposure(
      makeCanvasNode('1', definition),
      'Result',
      'result',
      'outputs'
    )
    const group = createNetworkNodeDefinition(
      'Writer group',
      [writer],
      [],
      explicitGroupExposure([writer], [])
    )
    expect(group.outputs.result.file_path).toBe('output.txt')
  })

  it('builds pass-through and input interfaces with handle bindings deterministically', () => {
    // Triangulation<2>::refine_global is the same node used as node '5' in the Step1
    // fixture. Wrapping it alone (no edges) leaves both its pass_through handles free,
    // so the triangulation argument becomes PASSTHROUGH at the network boundary, while
    // n_refinements (input-only) becomes INPUT.
    const refineData = defaultRegistry['Triangulation<2>::refine_global']
    const refineNode = makeCanvasNode('5', refineData, NodeType.VOID_METHOD)

    const networkNode = createNetworkNodeDefinition(
      'RefineOnly',
      [refineNode],
      []
    )
    const { internalHandleToNetworkInput, internalHandleToNetworkOutput } =
      analyzeNetworkBoundary([refineNode], [])

    const mesh = '["5","triangulation"]'
    expect(networkNode.inputs).toEqual({
      [mesh]: {
        name: 'triangulation',
        type: 'dealii::Triangulation<2, 2>',
        min_connections: 1,
      },
      '["5","n_refinements"]': { name: 'n_refinements', type: 'unsigned int' },
    })
    expect(networkNode.outputs).toEqual({
      [mesh]: {
        name: 'triangulation',
        type: 'dealii::Triangulation<2, 2>',
        passthrough_input: mesh,
      },
    })
    expect(internalHandleToNetworkInput).toEqual({
      '5::["inputs","triangulation"]': '["5","triangulation"]',
      '5::["inputs","n_refinements"]': '["5","n_refinements"]',
    })
    expect(internalHandleToNetworkOutput).toEqual({
      '5::["outputs","triangulation"]': '["5","triangulation"]',
    })
  })

  it('exposes dangling result ports as network outputs', () => {
    const triData = defaultRegistry['dealii::Triangulation<2, 2>']
    const triNode = makeCanvasNode('4', triData, NodeType.EMPTY_CONSTRUCTOR, {
      x: 20,
      y: 40,
    })

    const networkNode = createNetworkNodeDefinition('TriOnly', [triNode], [])

    expect(networkNode.inputs).toEqual({})
    expect(networkNode.outputs).toEqual({
      '["4","result"]': { name: 'result', type: 'dealii::Triangulation<2, 2>' },
    })
  })

  it('copies every base type to a subnetwork self-output port', () => {
    const derivedNode: StandardNodeDefinition = {
      type: 'Derived',

      inputs: {},
      outputs: {
        self: {
          name: 'self',
          type: 'Derived' as Type,
          bases: ['Base', 'Root'],
        },
      },
      node_type: NodeType.CONSTRUCTOR,
      bases: ['Base', 'Root'],
    }

    const networkNode = createNetworkNodeDefinition(
      'DerivedNetwork',
      [makeCanvasNode('1', derivedNode)],
      []
    )

    expect(networkNode.outputs).toEqual({
      '["1","self"]': {
        name: 'self',
        type: 'Derived',
        bases: ['Base', 'Root'],
      },
    })
  })

  it('does not expose alternate overload handles after finalization', () => {
    const scalarCandidate: StandardNodeDefinition = {
      type: 'scalar-operation',

      inputs: { field: { name: 'field', type: 'ScalarField' as Type } },
      outputs: {},
      node_type: NodeType.FUNCTION,
      operation: 'operation',
    }
    const twoArgumentCandidate: StandardNodeDefinition = {
      ...scalarCandidate,
      type: 'scalar-operation-with-label',
      inputs: {
        ...scalarCandidate.inputs,
        label: { name: 'label', type: Type.STRING },
      },
    }
    const family = createOverloadNodeDefinition([
      scalarCandidate,
      twoArgumentCandidate,
    ])
    const finalizedFamily = {
      ...family,
      finalized: true,
      finalized_candidate_type: scalarCandidate.type,
    }

    const networkNode = createNetworkNodeDefinition(
      'FinalizedOperation',
      [makeCanvasNode('1', finalizedFamily)],
      []
    )

    expect(networkNode.inputs).toEqual({
      '["1","field"]': { name: 'field', type: 'ScalarField' },
    })
    expect(networkNode.outputs).toEqual({})
  })

  describe('a family inside a subnetwork', () => {
    const viewCandidate = (dim: number): StandardNodeDefinition => ({
      type: `view<${dim}>`,

      inputs: {
        [`space${dim}`]: { name: `space${dim}`, type: `Space<${dim}>` as Type },
      },
      outputs: { self: { name: 'self', type: `SpaceView<${dim}>` as Type } },
      node_type: NodeType.FUNCTION,
      operation: 'view',
    })
    const space2: StandardNodeDefinition = {
      type: 'Space<2>',

      inputs: {},
      outputs: { self: { name: 'self', type: 'Space<2>' as Type } },
      node_type: NodeType.EMPTY_CONSTRUCTOR,
    }
    const family = createOverloadNodeDefinition([
      viewCandidate(2),
      viewCandidate(3),
    ])

    it('takes the ports and result port type of the variant an edge resolves', () => {
      const networkNode = createNetworkNodeDefinition(
        'View2',
        [makeCanvasNode('1', space2), makeCanvasNode('2', family)],
        [makeEdge('1', 'self', '2', 'space2')]
      )

      expect(networkNode.outputs).toEqual({
        '["2","self"]': { name: 'self', type: 'SpaceView<2>' },
      })
      expect(networkNode.value.workflow.nodes['2'].type).toBe('view<2>')
    })

    it('takes the result port type of the finalized variant', () => {
      const networkNode = createNetworkNodeDefinition(
        'View3',
        [
          makeCanvasNode('1', {
            ...family,
            finalized: true,
            finalized_candidate_type: 'view<3>',
          }),
        ],
        []
      )

      expect(networkNode.inputs).toEqual({
        '["1","space3"]': { name: 'space3', type: 'Space<3>' },
      })
      expect(networkNode.outputs).toEqual({
        '["1","self"]': { name: 'self', type: 'SpaceView<3>' },
      })
    })

    it('refuses a family with several variants left, naming them', () => {
      expect(() =>
        createNetworkNodeDefinition('View', [makeCanvasNode('1', family)], [])
      ).toThrow(
        `"${family.display_name}" has 2 variants left. Connect it until one variant is left.`
      )
    })

    it('lists the variants by name when every variant has one', () => {
      const named = createOverloadNodeDefinition([
        { ...viewCandidate(2), variant_name: 'View. 2D' },
        { ...viewCandidate(3), variant_name: 'View. 3D' },
      ])
      expect(() =>
        createNetworkNodeDefinition('View', [makeCanvasNode('1', named)], [])
      ).toThrow(
        `"${named.display_name}" has 2 variants left (View. 2D, View. 3D). Connect it until one variant is left.`
      )
    })
  })

  it('createNetworkNodeDefinition and analyzeNetworkBoundary produce the Step1 definition from its constituent nodes', () => {
    // The Step1 subgraph is nodes {3,5,8,10,11} from the flat graph fixture:
    //   3 (GridGenerator::generate_from_name_and_arguments<2>)
    //   5 (Triangulation<2>::refine_global)
    //   8 (dealii::GridOut)
    //  10 (std::ofstream)
    //  11 (GridOut::write_vtk<2>)
    //
    // Internal edges (both endpoints in the subgraph):
    //   3→5  source_output=0 target_input=0  (triangulation pass-through)
    //   8→11 source_output=0 target_input=0  (grid_out)
    //   5→11 source_output=0 target_input=1  (triangulation)
    //  10→11 source_output=0 target_input=2  (output_file pass-through input)
    //
    // This leaves 5 free inputs and 1 free output — matching the Step1 arguments
    // in the network-node fixture exactly.
    const subgraphNodes = Object.entries(flatGraph.workflow.nodes)
      .filter(([id]) => STEP1_SUBGRAPH_IDS.has(id))
      .map(([id, node]) => protoNodeToCanvas(id, node))

    const subgraphEdges = edgesFromProtocolToFlow(
      Object.fromEntries(
        Object.entries(flatGraph.workflow.edges).filter(
          ([, e]) =>
            STEP1_SUBGRAPH_IDS.has(String(e.source)) &&
            STEP1_SUBGRAPH_IDS.has(String(e.target))
        )
      ),
      subgraphNodes
    )

    const networkNode = createNetworkNodeDefinition(
      'Step1',
      subgraphNodes,
      subgraphEdges
    )
    const { internalHandleToNetworkInput, internalHandleToNetworkOutput } =
      analyzeNetworkBoundary(subgraphNodes, subgraphEdges)

    // Ground truth: the Step1 node definition from the network-node fixture
    const expected = networkNodeGraph.workflow.nodes['12']

    for (const side of ['inputs', 'outputs'] as const) {
      expect(Object.values(networkNode[side])).toEqual(
        expected[side].map((i) => {
          const { name, type } = expected.arguments[i]
          return {
            name,
            type,
            ...(name === 'triangulation' && { min_connections: 1 }),
          }
        })
      )
    }

    // Handle maps: each internal node handle mapped to its network-level port ID
    expect(internalHandleToNetworkInput).toEqual({
      '3::["inputs","triangulation"]': '["3","triangulation"]',
      '3::["inputs","grid_generator_function_name"]':
        '["3","grid_generator_function_name"]',
      '3::["inputs","grid_generator_function_arguments"]':
        '["3","grid_generator_function_arguments"]',
      '5::["inputs","n_refinements"]': '["5","n_refinements"]',
      '10::["inputs","file_name"]': '["10","file_name"]',
    })
    expect(internalHandleToNetworkOutput).toEqual({
      '11::["outputs","output_file"]': '["11","output_file"]',
    })
  })
})

it('keeps only the remaining output capacity on a collapsed pass-through', () => {
  const data = structuredClone(
    defaultRegistry['Triangulation<2>::refine_global']
  )
  data.outputs.triangulation.max_connections = 2
  const source = setGroupExposure(
    makeCanvasNode('5', data),
    'triangulation',
    'mesh',
    'outputs'
  )
  const inside = makeEdge('5', 'triangulation', '6', 'triangulation')
  const targets = ['6', '7'].map((id) => makeCanvasNode(id, data))
  const nodes = [source, ...targets]
  const exposure = explicitGroupExposure(nodes, [inside])
  const group = createNetworkNodeDefinition('Mesh', nodes, [inside], exposure)
  expect(group.outputs.mesh.max_connections).toBe(1)
  const third = makeEdge('5', 'triangulation', '7', 'triangulation')
  expect(
    explicitGroupExposure(
      clearConnectedExposures(nodes, third, [inside, third]),
      [inside, third]
    ).size
  ).toBe(0)
})
