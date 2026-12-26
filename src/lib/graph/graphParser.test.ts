import { openWorkflow, saveWorkflow } from '../../../protocol/workflow.mjs'
import { createCanvasNode } from './canvasNodeUtils'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type {
  BackendIdentity,
  SubGraphNodeDefinition,
  Network,
  StandardNodeDefinition,
  RegisteredNodes,
} from '../types/nodeTypes'
import { NodeType, Type } from '../types/nodeTypes'
import validQualifiedGraph from '../../../test_files/network-mwe-simplified-qualified.json'
import validQualifiedGraphNetworkNode from '../../../test_files/network-mwe-simplified-network-node-qualified.json'
import { bundledCanvasNodes } from '../registry/bundledRegistry'
import { canvasRegistry, publicRegistry } from '../../../protocol/registry.mjs'
import validGraphMathFunctions from '../../../test_files/network-math-functions.json'
import mathFunctionsRegistry from '../data/mathFunctionsNodes.json'
import validGraphCollectionsMath from '../../../test_files/network-collections-math.json'
import collectionsMathRegistry from '../data/collectionsMathNodes.json'

const defaultRegistry = bundledCanvasNodes()

const mockStore = vi.hoisted(() => ({
  nodeDataByType: {} as Record<string, StandardNodeDefinition>,
  networkNodeDataByName: {} as Record<string, SubGraphNodeDefinition>,
  backend: undefined as BackendIdentity | undefined,
}))

vi.mock('../stores/registryStore.svelte', () => ({
  getNodeData: vi.fn((type: string): StandardNodeDefinition => {
    const node = mockStore.nodeDataByType[type]
    if (!node) {
      throw new Error(
        `Node type '${type}' was not found in the available nodes.`
      )
    }
    return structuredClone(node)
  }),
  addNetworkNode: vi.fn(async (name: string, node: SubGraphNodeDefinition) => {
    mockStore.networkNodeDataByName[name] = structuredClone(node)
  }),
  getRegistryBackend: vi.fn(() => mockStore.backend),
}))

import {
  validateGraphData,
  addQualifiedIds,
  removeQualifiedIds,
  parseGraphToProtocol,
  normalizeGroups,
  importGraphFromProtocol,
  snapshotCanvasWorkflow,
  parseGraphWithQualifiedIds,
  edgesFromProtocolToFlow,
  nodesFromProtocolToFlow,
} from './graphParser'
import { protocolErrors } from '../testing/protocolSchemas'

describe('validateGraphData', () => {
  let graph: Network
  let graphNetworkNode: Network

  it('loads a workflow-owned subgroup without a reusable registry entry', () => {
    const subgroup = {
      type: 'coral::Network',
      node_type: NodeType.NETWORK as const,
      name: 'Input preparation',

      inputs: {},
      outputs: {},
      group_bindings: { inputs: {}, outputs: {} },
      value: {
        version: 1,
        author: '',
        date_time_utc: '',
        workflow: { nodes: {}, edges: {} },
      },
    }
    const [node] = nodesFromProtocolToFlow({ '85': subgroup })
    expect(node.data).toMatchObject(subgroup)
  })

  it('keeps a pass-through bound to its input across group aliases and reordered declarations', () => {
    const signature = {
      inputs: {
        mesh: { name: 'Mesh', type: 'Mesh' },
        count: { name: 'Count', type: 'int' },
      },
      outputs: {
        result: {
          name: 'Refined',
          type: 'Mesh',
          passthrough_input: 'mesh',
          max_connections: 2,
        },
      },
    }
    const registry = {
      __backend: { id: 'test' },
      refine: signature,
    }
    const document = {
      version: 1 as const,
      registry: 'test',
      registries: { test: { refine: signature } },
      workflow: {
        nodes: {
          0: {
            kind: 'group',
            inputs: {
              data: { node: '1', port: 'mesh' },
              steps: { node: '1', port: 'count' },
            },
            outputs: { updated: { node: '1', port: 'result' } },
            workflow: {
              nodes: { 1: { kind: 'registered', type: 'refine' } },
              edges: {},
            },
          },
        },
        edges: {},
      },
    }
    const { network } = openWorkflow(document, registry, true)
    const group = network.workflow.nodes['0'] as SubGraphNodeDefinition
    expect(group).not.toHaveProperty('arguments')
    expect(group.outputs.updated).toMatchObject({
      passthrough_input: 'data',
      max_connections: 2,
    })
    group.inputs = { steps: group.inputs.steps, data: group.inputs.data }
    const saved = saveWorkflow(network, registry)
    expect(saved.workflow.nodes[0]).not.toHaveProperty('type')
    expect(saved.workflow.nodes[0]).toMatchObject({
      inputs: document.workflow.nodes[0].inputs,
      outputs: document.workflow.nodes[0].outputs,
    })
  })

  describe('graph structure validation', () => {
    it('throws when no graph data is provided', () => {
      expect(() => validateGraphData(null as unknown as Network)).toThrow(
        'No graph data provided'
      )
    })
    it('throws when nodes are missing', () => {
      expect(() =>
        validateGraphData({ workflow: { edges: {} } } as unknown as Network)
      ).toThrow('No nodes found in graph')
    })
    it('throws when edges are missing', () => {
      expect(() =>
        validateGraphData({
          workflow: { nodes: { '1': { type: 'foo' } } },
        } as unknown as Network)
      ).toThrow('No edges found in graph')
    })
  })

  describe('standard graphs with no network nodes', () => {
    beforeEach(() => {
      mockStore.nodeDataByType = defaultRegistry as unknown as RegisteredNodes
      graph = structuredClone(validQualifiedGraph) as Network
      vi.spyOn(console, 'warn').mockImplementation(() => {})
    })

    it('accepts a well defined MWE graph (no network nodes)', () => {
      const [validEdges, invalidEdges] = validateGraphData(
        validQualifiedGraph as unknown as Network
      )
      expect(Object.keys(validEdges)).toHaveLength(9)
      expect(invalidEdges).toHaveLength(0)
    })

    it('uses the supplied registry for the graph being validated', () => {
      const pluginRegistry = mockStore.nodeDataByType
      mockStore.nodeDataByType = {}

      expect(() => validateGraphData(graph)).toThrow('not found')
      const [validEdges, invalidEdges] = validateGraphData(
        graph,
        (type) => pluginRegistry[type]
      )
      expect(validEdges).toEqual(graph.workflow.edges)
      expect(invalidEdges).toEqual([])
    })

    it('keeps inheritance on the declaring port when importing a native graph', async () => {
      mockStore.nodeDataByType = {
        Derived: {
          type: 'Derived',
          node_type: NodeType.CONSTRUCTOR,
          inputs: {},
          outputs: {
            self: { name: 'self', type: 'Derived' as Type, bases: ['Base'] },
            other: { name: 'other', type: 'Derived' as Type },
          },
        },
        consume: {
          type: 'consume',
          node_type: NodeType.VOID_FUNCTION,
          inputs: { value: { name: 'value', type: 'Base' as Type } },
          outputs: {},
        },
      }
      graph.workflow = {
        nodes: {
          0: { type: 'Derived' },
          1: { type: 'consume' },
          2: { type: 'consume' },
        },
        edges: {
          0: { source: 0, source_output: 0, target: 1, target_input: 0 },
          1: { source: 0, source_output: 1, target: 2, target_input: 0 },
        },
      }
      const { invalidEdges } = await importGraphFromProtocol(graph)
      expect(invalidEdges.map(({ edgeId }) => edgeId)).toEqual(['1'])
      const { workflow } = snapshotCanvasWorkflow()
      expect(Object.values(workflow.edges)).toMatchObject([
        { source_handle: 'self', target_handle: 'value' },
      ])
      expect(workflow.nodes['0']).not.toHaveProperty('bases')
      expect(validateGraphData({ workflow })[1]).toEqual([])
    })

    it('keeps ancestors in the registry and out of workflow instances', () => {
      const type = 'Derived'
      const bases = ['Base', 'Root']
      mockStore.nodeDataByType = {
        [type]: {
          type,
          node_type: NodeType.CONSTRUCTOR,

          inputs: {},
          outputs: { self: { name: 'self', type: type as Type, bases: bases } },
          bases,
        },
      }

      const [node] = nodesFromProtocolToFlow({
        '1': { type },
      })

      expect(node.data.bases).toEqual(bases)
      expect(parseGraphToProtocol([node], []).workflow.nodes['1']).toEqual({
        type,
        position: { x: 0, y: 0 },
      })
    })

    it('saves an anchored node at its displayed top-left position', () => {
      const [node] = nodesFromProtocolToFlow({ '0': { type: 'double' } })
      const network = parseGraphToProtocol(
        [
          {
            ...node,
            position: { x: 350, y: 20 },
            origin: [0.5, 0],
            measured: { width: 400, height: 180 },
          },
        ],
        []
      )
      expect(
        nodesFromProtocolToFlow(network.workflow.nodes)[0].position
      ).toEqual({
        x: 150,
        y: 20,
      })
    })

    it('throws error when node type is not found', () => {
      // Modify type of second node to trigger node not in the registry
      const invalidType = 'type_not_registered'
      graph.workflow.nodes['1'].type = invalidType

      expect(() => validateGraphData(graph as unknown as Network)).toThrow(
        `Node type '${invalidType}' was not found in the available nodes.`
      )
    })

    it('returns one invalid edge for type mismatch', () => {
      // Modify target input of first edge to trigger invalid edge
      graph.workflow.edges['0'].target_input = 1
      const [validEdges, invalidEdges] = validateGraphData(
        graph as unknown as Network
      )

      expect(Object.keys(validEdges)).toHaveLength(8)
      expect(invalidEdges).toHaveLength(1)
      expect(invalidEdges[0].edgeId).toBe('0')
      expect(invalidEdges[0].edge).toEqual({
        source: 0,
        target: 3,
        source_output: 0,
        target_input: 1,
      })
      expect(invalidEdges[0].error).toContain('std::string')
      expect(invalidEdges[0].error).toContain('dealii::Triangulation<2, 2>')
    })

    it('returns one invalid edge for type mismatch', () => {
      // Modify type of second node to trigger invalid edge
      graph.workflow.nodes['1'].type = 'dealii::Triangulation<2, 2>'
      const [validEdges, invalidEdges] = validateGraphData(
        graph as unknown as Network
      )

      expect(Object.keys(validEdges)).toHaveLength(8)
      expect(invalidEdges).toHaveLength(1)
      expect(invalidEdges[0].edgeId).toBe('1')
    })

    it('uses output port type when validating a function result output', () => {
      const sourceType =
        'Finite element space::std::function<ImmersX::FiniteElementSpaceView<2, 2> (const ImmersX::ElasticStaticProblem<2, 2> &)>'
      const targetType =
        'Scalar field::std::function<ImmersX::Field<2, 2, dealii::FEValuesExtractors::Scalar> (const ImmersX::FiniteElementSpaceView<2, 2> &, const std::string &)>'

      mockStore.nodeDataByType = {
        [sourceType]: {
          type: sourceType,
          node_type: NodeType.FUNCTION,

          inputs: {
            problem: {
              name: 'problem',
              type: 'ImmersX::ElasticStaticProblem<2, 2>',
            },
          },
          outputs: {
            self: {
              name: 'self',
              type: 'ImmersX::FiniteElementSpaceView<2,2>' as Type,
            },
          },
        },
        [targetType]: {
          type: targetType,
          node_type: NodeType.FUNCTION,

          inputs: {
            space: {
              name: 'space',
              type: 'ImmersX::FiniteElementSpaceView<2,2>',
            },
            name: { name: 'name', type: 'std::string' },
          },
          outputs: {
            self: { name: 'self', type: 'ImmersX::Field<2,2,Scalar>' as Type },
          },
        },
      } as unknown as RegisteredNodes

      const functionGraph = {
        workflow: {
          nodes: {
            '6': { type: sourceType },
            '8': { type: targetType },
          },
          edges: {
            '6': {
              source: 6,
              target: 8,
              source_output: 0,
              target_input: 0,
            },
          },
        },
      } as unknown as Network

      const [validEdges, invalidEdges] = validateGraphData(functionGraph)

      expect(Object.keys(validEdges)).toEqual(['6'])
      expect(invalidEdges).toHaveLength(0)
    })

    it('keeps the concrete type across a pass-through node with native or named endpoints', () => {
      const baseType = 'dealii::ParameterAcceptor'
      const derivedType = 'ImmersX::PoissonParameters<2,2>'
      const passThroughType = 'Initialize parameters'
      const targetType = 'ImmersX::Poisson<2,2>'

      mockStore.nodeDataByType = {
        [derivedType]: {
          type: derivedType,
          node_type: NodeType.CONSTRUCTOR,

          inputs: {},
          outputs: {
            self: {
              name: 'self',
              type: derivedType as Type,
              bases: [baseType],
            },
          },
          bases: [baseType],
        },
        [passThroughType]: {
          type: passThroughType,
          node_type: NodeType.FUNCTION,

          inputs: { configured: { name: 'parameter', type: baseType } },
          outputs: {
            configured: {
              name: 'parameter',
              type: baseType,
              passthrough_input: 'configured',
            },
          },
        },
        [targetType]: {
          type: targetType,
          node_type: NodeType.CONSTRUCTOR,

          inputs: {
            'required-parameters': { name: 'parameters', type: derivedType },
          },
          outputs: { self: { name: 'self', type: targetType as Type } },
        },
      } as unknown as RegisteredNodes

      const passThroughGraph = {
        workflow: {
          nodes: {
            '1': { type: derivedType },
            '2': { type: passThroughType },
            '3': { type: targetType },
          },
          edges: {
            '1': {
              source: 1,
              target: 2,
              source_output: 0,
              target_input: 0,
            },
            '2': {
              source: 2,
              target: 3,
              source_output: 0,
              target_input: 0,
            },
          },
        },
      } as unknown as Network

      const [validEdges, invalidEdges] = validateGraphData(passThroughGraph)

      expect(Object.keys(validEdges)).toEqual(['1', '2'])
      expect(invalidEdges).toHaveLength(0)
      passThroughGraph.workflow.edges = Object.fromEntries(
        Object.entries(passThroughGraph.workflow.edges).reverse()
      )
      expect(validateGraphData(passThroughGraph)[1]).toHaveLength(0)

      const namedEdges = {
        '1': {
          source: 1,
          target: 2,
          source_handle: 'self',
          target_handle: 'configured',
        },
        '2': {
          source: 2,
          target: 3,
          source_handle: 'configured',
          target_handle: 'required-parameters',
        },
      }
      passThroughGraph.workflow.edges = namedEdges
      expect(validateGraphData(passThroughGraph)[1]).toHaveLength(0)

      // Old ordinals must not override stable port IDs on mixed metadata.
      const mixedEdges = Object.fromEntries(
        Object.entries(namedEdges).map(([id, edge]) => [
          id,
          { ...edge, source_output: 4, target_input: 8 },
        ])
      )
      passThroughGraph.workflow.edges = mixedEdges
      expect(validateGraphData(passThroughGraph)[1]).toHaveLength(0)

      // A stale name is an error, even if a native ordinal still resolves.
      mixedEdges['1'] = {
        ...mixedEdges['1'],
        source_output: 0,
        source_handle: 'missing',
      }
      expect(() => validateGraphData(passThroughGraph)).toThrow(
        "Source node 1 has no output at port 'missing'"
      )
    })
  })

  describe('lean graph with an "any"-typed input', () => {
    beforeEach(() => {
      mockStore.nodeDataByType = canvasRegistry(
        publicRegistry({
          ...mathFunctionsRegistry,
          __backend: { id: 'math', type_matching: 'coral-python' },
        })
      ) as unknown as RegisteredNodes
      vi.spyOn(console, 'warn').mockImplementation(() => {})
    })

    it('keeps the edge into print_result (input typed "any"); all edges valid', () => {
      // Edge "4" wires multiply's output into print_result, whose input is typed "any".
      // Before the fix this was dropped as a type mismatch on load.
      const [validEdges, invalidEdges] = validateGraphData(
        validGraphMathFunctions as unknown as Network
      )
      expect(invalidEdges).toHaveLength(0)
      expect(Object.keys(validEdges)).toHaveLength(
        Object.keys(validGraphMathFunctions.workflow.edges).length
      )
    })
  })

  describe('graph with an "any"-typed output feeding a concrete input', () => {
    beforeEach(() => {
      mockStore.nodeDataByType = canvasRegistry(
        publicRegistry({
          ...collectionsMathRegistry,
          __backend: { id: 'collections', type_matching: 'coral-python' },
        })
      ) as unknown as RegisteredNodes
      vi.spyOn(console, 'warn').mockImplementation(() => {})
    })

    it('keeps edges from an "any"-typed output (list element) into a "float" input', () => {
      // Edges "8" and "9" wire a list-element lookup's output (typed "any") into an add
      // node's two "float" inputs. Before the fix these were dropped as a type mismatch on load.
      const [validEdges, invalidEdges] = validateGraphData(
        validGraphCollectionsMath as unknown as Network
      )
      expect(invalidEdges).toHaveLength(0)
      expect(Object.keys(validEdges)).toHaveLength(
        Object.keys(validGraphCollectionsMath.workflow.edges).length
      )
    })
  })

  describe('graphs with network nodes', () => {
    beforeEach(() => {
      mockStore.nodeDataByType = defaultRegistry as unknown as RegisteredNodes
      graphNetworkNode = structuredClone(
        validQualifiedGraphNetworkNode
      ) as unknown as Network
    })

    it('binds duplicate native group labels to distinct child ports before resolving outer edges', async () => {
      const result = { name: 'result', type: Type.INT }
      mockStore.nodeDataByType = {
        produce: {
          type: 'produce',
          node_type: NodeType.FUNCTION,
          inputs: {},
          outputs: { result },
        },
        consume: {
          type: 'consume',
          node_type: NodeType.VOID_FUNCTION,
          inputs: { value: { name: 'value', type: Type.INT } },
          outputs: {},
        },
      }
      const group = {
        type: 'coral::Network',
        node_type: NodeType.NETWORK,
        name: 'Pair',
        arguments: ['4', '3'].map((node) => ({
          ...result,
          port_id: JSON.stringify([node, 'result']),
          connection_type: 'output',
        })),
        inputs: [],
        outputs: [0, 1],
        value: {
          workflow: {
            nodes: { 3: { type: 'produce' }, 4: { type: 'produce' } },
            edges: {},
          },
        },
      }
      graphNetworkNode.workflow = {
        nodes: {
          0: group as unknown as SubGraphNodeDefinition,
          1: { type: 'consume' },
          2: { type: 'consume' },
        },
        edges: {
          0: { source: 0, source_output: 1, target: 1, target_input: 0 },
          1: { source: 0, source_output: 0, target: 2, target_input: 0 },
        },
      }
      const { invalidEdges } = await importGraphFromProtocol(graphNetworkNode)
      expect(invalidEdges).toEqual([])
      const { workflow } = snapshotCanvasWorkflow()
      expect(workflow.nodes['0']).toMatchObject({
        group_bindings: {
          outputs: {
            '["3","result"]': { node: '3', port: 'result' },
            '["4","result"]': { node: '4', port: 'result' },
          },
        },
      })
      expect(Object.values(workflow.edges)).toMatchObject([
        { source_handle: '["3","result"]', target: 1 },
        { source_handle: '["4","result"]', target: 2 },
      ])
      group.arguments[0].port_id = 'missing'
      expect(() =>
        normalizeGroups({ 0: group as unknown as SubGraphNodeDefinition })
      ).toThrow('Cannot resolve Pair port missing')
    })

    it('rebuilds an omitted network interface before validating its outer edges', async () => {
      const graph = structuredClone(
        validQualifiedGraphNetworkNode
      ) as unknown as Network
      const networkNode = graph.workflow.nodes['12'] as SubGraphNodeDefinition
      networkNode.inputs = {}
      networkNode.outputs = {}

      const result = await importGraphFromProtocol(graph)

      expect(result.invalidEdges).toHaveLength(0)
      expect(networkNode.inputs).toEqual({})
      expect(mockStore.networkNodeDataByName[networkNode.name]).toMatchObject({
        inputs: { '["5","n_refinements"]': { name: 'n_refinements' } },
        outputs: { '["11","output_file"]': { name: 'output_file' } },
        group_bindings: {
          inputs: {
            '["5","n_refinements"]': { node: '5', port: 'n_refinements' },
          },
          outputs: {
            '["11","output_file"]': { node: '11', port: 'output_file' },
          },
        },
      })
    })

    it('accepts a well defined MWE graph which includes a network node', () => {
      const [validEdges, invalidEdges] = validateGraphData(
        validQualifiedGraphNetworkNode as unknown as Network
      )
      expect(Object.keys(validEdges)).toHaveLength(5)
      expect(invalidEdges).toHaveLength(0)
    })

    it('accepts a well defined MWE graph which includes a network node that is not already in the store', () => {
      // Modify name of the network node
      const nameNotInStore = 'name_not_in_store'
      graphNetworkNode.workflow.nodes['12'].name = nameNotInStore

      const [validEdges, invalidEdges] = validateGraphData(
        graphNetworkNode as unknown as Network
      )
      expect(Object.keys(validEdges)).toHaveLength(5)
      expect(invalidEdges).toHaveLength(0)
    })
  })
})

describe('addQualifiedIds / removeQualifiedIds', () => {
  let qualifiedGraph: Network
  let cleanGraph: Network

  beforeEach(() => {
    qualifiedGraph = structuredClone(
      validQualifiedGraphNetworkNode
    ) as unknown as Network
    cleanGraph = removeQualifiedIds(qualifiedGraph)
  })

  it('removeQualifiedIds strips qualified_id from all top-level and nested nodes', () => {
    for (const node of Object.values(cleanGraph.workflow.nodes)) {
      expect((node as any).qualified_id).toBeUndefined()
    }

    const nestedNodes = (cleanGraph.workflow.nodes['12'] as any).value.workflow
      .nodes
    for (const node of Object.values(nestedNodes)) {
      expect((node as any).qualified_id).toBeUndefined()
    }
  })

  it('addQualifiedIds assigns node id as qualified_id for top-level nodes', () => {
    const result = addQualifiedIds(cleanGraph)

    for (const nodeId of Object.keys(result.workflow.nodes)) {
      expect(result.workflow.nodes[nodeId].qualified_id).toBe(nodeId)
    }
  })

  it('addQualifiedIds prefixes nested node ids with parent qualified_id', () => {
    const result = addQualifiedIds(cleanGraph)

    expect(result.workflow.nodes['1'].qualified_id).toBe('1')
    expect(result.workflow.nodes['12'].qualified_id).toBe('12')

    const nestedNodes = (result.workflow.nodes['12'] as any).value.workflow
      .nodes
    expect(nestedNodes['3'].qualified_id).toBe('12_3')
    expect(nestedNodes['5'].qualified_id).toBe('12_5')
    expect(nestedNodes['8'].qualified_id).toBe('12_8')
    expect(nestedNodes['10'].qualified_id).toBe('12_10')
    expect(nestedNodes['11'].qualified_id).toBe('12_11')
  })

  it('addQualifiedIds does not mutate the original network', () => {
    addQualifiedIds(cleanGraph)

    for (const node of Object.values(cleanGraph.workflow.nodes)) {
      expect((node as any).qualified_id).toBeUndefined()
    }
  })

  it('round-trip: removeQualifiedIds then addQualifiedIds restores the original', () => {
    const roundTripped = addQualifiedIds(cleanGraph)
    expect(roundTripped).toEqual(qualifiedGraph)
  })

  it('addQualifiedIds handles an empty network', () => {
    const emptyNetwork: Network = {
      author: 'test',
      date_time_utc: '',
      version: 1,
      workflow: { nodes: {}, edges: {} },
    }
    const result = addQualifiedIds(emptyNetwork)
    expect(Object.keys(result.workflow.nodes)).toHaveLength(0)
  })
})

describe('parameter-node graph persistence', () => {
  beforeEach(() => {
    mockStore.nodeDataByType = {
      ...(defaultRegistry as unknown as RegisteredNodes),
      consumer: {
        type: 'consumer',
        node_type: 'void_method' as any,

        inputs: { value: { name: 'value', type: Type.DOUBLE } },
        outputs: {},
      },
    }
  })

  it.each(['configuration_exposures', 'parameter_bindings'])(
    'rejects obsolete %s inside a native subnetwork before registration',
    async (key) => {
      const node = {
        type: 'consumer',
        [key]: {
          exposures: [
            { path: ['Step'], input: true, output: false, type: 'double' },
          ],
        },
      }
      const graph: Network = {
        version: 1,
        author: 'test',
        date_time_utc: '',
        workflow: {
          nodes: {
            4: {
              type: 'coral::Network',
              node_type: NodeType.NETWORK,
              name: 'Old network',

              inputs: {},
              outputs: {},
              value: {
                version: 1,
                author: 'test',
                date_time_utc: '',
                workflow: { nodes: { 3: node }, edges: {} },
              },
            },
          },
          edges: {},
        },
      }
      await expect(importGraphFromProtocol(graph)).rejects.toThrow(
        /Node 4 \/ 3: .*instance_ports.*migrate-v1-ports/
      )
      expect(mockStore.networkNodeDataByName).not.toHaveProperty('Old network')
    }
  )

  it.each(['source', 'target'])(
    'rejects a path-based %s handle before filtering invalid edges',
    async (side) => {
      const direction = side === 'source' ? 'output' : 'input'
      const edge = {
        source: 0,
        target: 1,
        [side + '_handle']: `parameter-${direction}-%5B%22Step%22%5D`,
      }
      const graph: Network = {
        version: 1,
        author: 'test',
        date_time_utc: '',
        workflow: {
          nodes: { 0: { type: 'double' }, 1: { type: 'consumer' } },
          edges: { 7: edge },
        },
      }
      await expect(importGraphFromProtocol(graph)).rejects.toThrow(
        /Edge 7: .*port_id.*migrate-v1-ports/
      )
      expect(graph.workflow.edges[7]).toEqual(edge)
    }
  )

  it('keeps literal bindings only when the exposed configuration type matches', () => {
    const enabled = ['Enabled']
    const iterations = ['Iterations']
    const graph: Network = {
      version: 1,
      author: 'test',
      date_time_utc: '',
      workflow: {
        nodes: {
          0: { type: Type.BOOLEAN, value: 'true' },
          1: {
            type: 'consumer',
            configuration_exposures: {
              exposures: [
                {
                  path: enabled,
                  input_port_id: 'enabled',
                  type: 'bool',
                  input: true,
                  output: false,
                },
                {
                  path: iterations,
                  input_port_id: 'iterations',
                  type: 'int',
                  input: true,
                  output: false,
                },
              ],
            },
          },
        },
        edges: {
          0: {
            source: 0,
            source_output: 0,
            target: 1,
            target_handle: 'enabled',
          },
          1: {
            source: 0,
            source_output: 0,
            target: 1,
            target_handle: 'iterations',
          },
        },
      },
    }

    const [valid, invalid] = validateGraphData(graph)
    expect(Object.keys(valid)).toEqual(['0'])
    expect(invalid.map(({ edgeId }) => edgeId)).toEqual(['1'])
  })

  it('round-trips exposure metadata and stable virtual handles', () => {
    const inputHandle = 'tolerance'
    const outputHandle = 'tolerance_readback'
    const nodes = [
      {
        id: '1',
        position: { x: 0, y: 0 },
        data: {
          type: 'std::string',
          node_type: 'elementary_constructor',

          inputs: {},
          outputs: { result: { name: 'result', type: 'std::string' as Type } },
          value: 'poisson_2d.prm',
          parameter_bindings: {
            exposures: [
              {
                path: ['Solver', 'Tolerance'],
                input_port_id: 'tolerance',
                output_port_id: 'tolerance_readback',
                type: 'double',
                input: true,
                output: true,
              },
            ],
          },
        },
      },
      {
        id: '2',
        position: { x: 100, y: 0 },
        data: {
          type: 'double',
          node_type: 'elementary_constructor',

          inputs: {},
          outputs: { result: { name: 'result', type: 'double' as Type } },
          value: '0.01',
        },
      },
      {
        id: '3',
        position: { x: 200, y: 0 },
        data: {
          type: 'consumer',
          node_type: 'void_method',

          inputs: { value: { name: 'value', type: 'double' } },
          outputs: {},
        },
      },
    ] as any
    const edges = [
      {
        id: 'input',
        source: '2',
        sourceHandle: 'result',
        target: '1',
        targetHandle: inputHandle,
      },
      {
        id: 'output',
        source: '1',
        sourceHandle: outputHandle,
        target: '3',
        targetHandle: 'value',
      },
    ] as any

    const graph = parseGraphToProtocol(nodes, edges)
    const savedNode = graph.workflow.nodes['1'] as any
    expect(savedNode.parameter_bindings.exposures[0]).toEqual({
      path: ['Solver', 'Tolerance'],
      input_port_id: 'tolerance',
      output_port_id: 'tolerance_readback',
      type: 'double',
      input: true,
      output: true,
    })
    expect(graph.workflow.edges['0'].target_handle).toBe(inputHandle)
    expect(graph.workflow.edges['1'].source_handle).toBe(outputHandle)

    const restoredEdges = edgesFromProtocolToFlow(graph.workflow.edges, nodes)
    expect(restoredEdges[0].targetHandle).toBe(inputHandle)
    expect(restoredEdges[1].sourceHandle).toBe(outputHandle)

    const [validEdges, invalidEdges] = validateGraphData(graph)
    expect(Object.keys(validEdges)).toHaveLength(2)
    expect(invalidEdges).toHaveLength(0)
  })

  it('keeps the parameter-file marker of a node with no exposures', () => {
    const nodes = [
      {
        id: '1',
        position: { x: 0, y: 0 },
        data: {
          type: 'std::string',
          node_type: 'elementary_constructor',

          inputs: {},
          outputs: { self: { name: 'self', type: 'std::string' as Type } },
          value: 'poisson_2d.prm',
          parameter_bindings: { exposures: [] },
        },
      },
    ] as any

    const graph = parseGraphToProtocol(nodes, [])
    expect(graph.workflow.nodes['1']).toEqual({
      type: 'std::string',
      position: { x: 0, y: 0 },
      value: 'poisson_2d.prm',
      parameter_bindings: { exposures: [] },
    })
  })

  it('serializes only the concrete type, not palette metadata', () => {
    const nodes = [
      {
        id: '1',
        position: { x: 0, y: 0 },
        data: {
          type: 'GridGenerator::generate<2,2>',
          operation: 'GridGenerator::generate',
          display_name: 'Generate grid',
          node_type: 'void_function',

          inputs: {},
          outputs: {},
        },
      },
    ] as any

    const graph = parseGraphToProtocol(nodes, [])
    expect(graph.workflow.nodes['1']).toEqual({
      type: 'GridGenerator::generate<2,2>',
      position: { x: 0, y: 0 },
    })
  })
})

describe('saved network contract', () => {
  const greeting = {
    Greeting: {
      value: 'Ciao',
      default_value: '',
      documentation: 'Message printed by this node.',
      pattern: '[Anything]',
      pattern_description: '[Anything]',
    },
  }

  beforeEach(() => {
    mockStore.nodeDataByType = {
      ...(defaultRegistry as unknown as RegisteredNodes),
      'mock::hello': {
        type: 'mock::hello',
        node_type: NodeType.VOID_FUNCTION,

        inputs: {},
        outputs: {},
        configuration: { Greeting: { ...greeting.Greeting, value: '' } },
      },
    }
    mockStore.backend = undefined
  })

  it('places a backend workflow with its plugin and round-trips the stage settings', () => {
    const target = 'orchestrator::LocalDealii'
    const definition: StandardNodeDefinition = {
      type: target,
      node_type: NodeType.NETWORK,

      inputs: {},
      outputs: {},
      configuration: greeting,
      workflow_inputs: true,
      value: { registry: { __backend: { id: 'coral', plugin: 'dealii' } } },
    }
    mockStore.nodeDataByType[target] = definition

    const placed = createCanvasNode(definition, { x: 0, y: 0 }).data
    expect(placed).toMatchObject({
      value: {
        backend: { id: 'coral', plugin: 'dealii' },
        workflow: { nodes: {}, edges: {} },
      },
    })
    const saved = parseGraphWithQualifiedIds(
      [{ id: '0', data: placed, position: { x: 0, y: 0 } }],
      [],
      { id: 'orchestrator' }
    )
    expect(saved.backend).toEqual({ id: 'orchestrator' })
    expect(saved.workflow.nodes['0']).toMatchObject({
      type: target,
      configuration: greeting,
      qualified_id: '0',
    })
    const registry = { __backend: { id: 'orchestrator' }, [target]: definition }
    const published = saveWorkflow({ ...saved, version: 1 }, registry)
    expect(protocolErrors('workflow-v1', published)).toEqual([])
    const native = openWorkflow(published, registry).network
    expect(
      protocolErrors('network', { ...saved, workflow: native.workflow })
    ).toEqual([])
    expect(nodesFromProtocolToFlow(saved.workflow.nodes)[0].data).toMatchObject(
      {
        workflow_inputs: definition.workflow_inputs,
        configuration: greeting,
      }
    )
  })

  it('writes the active registry header without its operations', () => {
    mockStore.backend = {
      id: 'dealiix.mock',
      version: '1',
      registry_digest: `sha256:${'a'.repeat(64)}`,
      operations: ['describe', 'validate'],
    }
    const nodes = nodesFromProtocolToFlow({
      '0': { type: 'std::string', value: 'mesh.msh' },
    })

    const graph = parseGraphWithQualifiedIds(nodes, [])

    expect(graph.backend).toEqual({
      id: 'dealiix.mock',
      version: '1',
      registry_digest: `sha256:${'a'.repeat(64)}`,
    })
    expect(protocolErrors('network', graph)).toEqual([])
  })

  it('writes no header when the registry has none', () => {
    const nodes = nodesFromProtocolToFlow({
      '0': { type: 'std::string', value: 'mesh.msh' },
    })

    expect(parseGraphWithQualifiedIds(nodes, [])).not.toHaveProperty('backend')
  })

  it("round-trips a node's configuration", () => {
    const nodes = nodesFromProtocolToFlow({
      '0': { type: 'mock::hello', configuration: greeting },
    })

    const graph = parseGraphWithQualifiedIds(nodes, [])

    expect(graph.workflow.nodes['0']).toMatchObject({ configuration: greeting })
    expect(protocolErrors('network', graph)).toEqual([])
  })
})
