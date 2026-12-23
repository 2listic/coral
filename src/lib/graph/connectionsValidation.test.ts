import { portName } from './handleIds'
import { groupPortKey } from './groupExposure'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Edge, Node } from '@xyflow/svelte'
import {
  ConnectionType,
  NodeType,
  Type,
  TypeField,
  type NodeDefinitions,
  type StandardNodeDefinition,
} from '../types/nodeTypes'
import { parameterHandle } from './handleIds'

let nodes: Node<NodeDefinitions>[] = []
let edges: Edge[] = []

// The real stores initialise electron-store.
vi.mock('../stores/nodes.svelte', () => ({
  getNodes: () => nodes,
  getNodesSnapshot: () => nodes,
  getEdgesSnapshot: () => edges,
}))
vi.mock('../stores/registryStore.svelte', () => ({
  getNodeData: vi.fn(),
  getRegistryBackend: () => undefined,
  isNodeInRegistry: () => true,
  getNetworkNodeDefinition: vi.fn(),
  isNodeInNetworkNodes: () => false,
}))

const { clearConnectionCache, isValidConnection } = await import(
  './connectionsValidation'
)
const { createOverloadNodeDefinition } = await import(
  '../registry/overloadResolution'
)

const tolerance = ['Solver', 'Tolerance']

/** A function from one input of `inputType` to a `double`. */
const doubleFunction = (
  type: string,
  inputType: string
): StandardNodeDefinition => ({
  type,
  operation: 'norm',
  display_name: 'norm',
  arguments: [
    {
      connection_type: ConnectionType.INPUT,
      name: 'field',
      type: inputType as Type,
    },
  ],
  inputs: [0],
  outputs: [-1],
  output_type: Type.DOUBLE,
  node_type: NodeType.FUNCTION,
})

const literal = (type: Type, value: string): StandardNodeDefinition => ({
  type,
  value,
  arguments: [],
  inputs: [],
  outputs: [-1],
  node_type: NodeType.ELEMENTARY_CONSTRUCTOR,
  is_valid: true,
})

const canvasNode = (
  id: string,
  data: NodeDefinitions
): Node<NodeDefinitions> => ({
  id,
  type: data.node_type,
  data,
  position: { x: 0, y: 0 },
})

const family = canvasNode('family', {
  ...createOverloadNodeDefinition([
    doubleFunction('norm<scalar>', 'ScalarField'),
    doubleFunction('norm<vector>', 'VectorField'),
  ]),
  is_valid: true,
})

const parameterFile = canvasNode('file', {
  ...literal(Type.STRING, 'solver.prm'),
  parameter_bindings: {
    exposures: [
      { path: tolerance, type: 'double', input: true, output: false },
    ],
  },
})

const consumer = canvasNode('consumer', {
  type: 'consumer',
  arguments: [
    { connection_type: ConnectionType.INPUT, name: 'value', type: Type.DOUBLE },
  ],
  inputs: [0],
  outputs: [-1],
  node_type: NodeType.FUNCTION,
  is_valid: true,
})

const connect = (source: string, target: string, targetHandle: string) =>
  isValidConnection({
    source,
    sourceHandle: portName(
      nodes.find((item) => item.id === source)!.data as NodeDefinitions,
      'outputs',
      0
    ),
    target,
    targetHandle,
  })

describe('isValidConnection', () => {
  beforeEach(() => {
    nodes = [
      family,
      parameterFile,
      consumer,
      canvasNode('literal', literal(Type.DOUBLE, '1e-8')),
    ]
    edges = []
    clearConnectionCache()
  })

  it('counts parent consumers when making a connection inside a group', async () => {
    const { graphStackState } = await import('../stores/graphStack.svelte')
    const { groupPortKey, setGroupExposure } = await import('./groupExposure')
    const unmarked = canvasNode('producer', {
      ...doubleFunction('emit', 'double'),
      is_valid: true,
      outputs: [1],
      arguments: [
        {
          name: 'in',
          type: Type.DOUBLE,
          connection_type: ConnectionType.INPUT,
        },
        {
          name: 'out',
          type: Type.DOUBLE,
          connection_type: ConnectionType.OUTPUT,
          max_connections: 2,
        },
      ],
    })
    // Entering a group marks every locked handle with the port it exposes.
    const source = setGroupExposure(
      unmarked,
      'out',
      'flow',
      'outputs'
    ) as typeof unmarked
    nodes = [
      source,
      canvasNode('a', doubleFunction('a', 'double')),
      canvasNode('b', doubleFunction('b', 'double')),
    ]
    const context = graphStackState.getTopContext()!
    const spy = vi.spyOn(graphStackState, 'getTopContext').mockReturnValue({
      ...context,
      lockedGroupPorts: {
        [groupPortKey(source, 'out', 'outputs')]: {
          direction: 'outputs',
          port: 'flow',
          reserved: 1,
        },
      },
    })
    try {
      expect(connect('producer', 'a', 'field')).toBe(true)
      edges = [
        {
          id: 'inner',
          source: 'producer',
          sourceHandle: 'out',
          target: 'a',
          targetHandle: 'field',
        },
      ]
      expect(connect('producer', 'b', 'field')).toBe(false)
    } finally {
      spy.mockRestore()
    }
  })

  it('rejects a family output into an exposed parameter input', () => {
    expect(connect('family', 'file', parameterHandle('input', tolerance))).toBe(
      false
    )
  })

  it('accepts a literal into an exposed parameter input', () => {
    expect(
      connect('literal', 'file', parameterHandle('input', tolerance))
    ).toBe(true)
  })

  it('requires an exact type from a scalar literal to exposed configuration', () => {
    const enabled = ['Enabled']
    const iterations = ['Iterations']
    const integer = {
      path: iterations,
      type: 'int',
      input: true,
      output: false,
    } as const
    nodes.push(
      canvasNode('option', literal(Type.BOOLEAN, 'true')),
      canvasNode('configured', {
        ...consumer.data,
        node_type: NodeType.VOID_FUNCTION,
        configuration_exposures: {
          exposures: [
            { path: enabled, type: 'bool', input: true, output: false },
            integer,
          ],
        },
      }),
      canvasNode('native', {
        ...literal(Type.STRING, 'iterations.prm'),
        parameter_bindings: { exposures: [integer] },
      })
    )

    expect(
      connect('option', 'configured', parameterHandle('input', enabled))
    ).toBe(true)
    expect(
      connect('option', 'configured', parameterHandle('input', iterations))
    ).toBe(false)
    expect(
      connect('option', 'native', parameterHandle('input', iterations))
    ).toBe(true)
  })

  it('accepts a family output into an ordinary input of the same type', () => {
    expect(connect('family', 'consumer', 'value')).toBe(true)
  })

  it('accepts a literal into a primitive value port and rejects a computed output', () => {
    nodes.push(
      canvasNode('primitive', primitive({ value: leaf('2') })),
      canvasNode('norm', {
        ...doubleFunction('norm', 'double'),
        is_valid: true,
      })
    )
    expect(connect('literal', 'primitive', 'value')).toBe(true)
    expect(connect('norm', 'primitive', 'value')).toBe(false)
  })

  it('enforces value input rules through nested groups and on import', async () => {
    const { getNodeData } = await import('../stores/registryStore.svelte')
    const { createNetworkNodeDefinition } = await import('./networkNode')
    const { validateGraphData } = await import('./graphParser')
    const definition = primitive({
      value: leaf('3'),
      output_value: leaf('{value}'),
    })
    const computed = { ...doubleFunction('norm', 'double'), is_valid: true }
    const registry = (type: string) => (type === 'norm' ? computed : definition)
    vi.mocked(getNodeData).mockImplementation(registry)
    const wrap = (data: NodeDefinitions) =>
      createNetworkNodeDefinition(
        'Mesh',
        [canvasNode('0', data)],
        [],
        new Map([
          [
            groupPortKey({ id: '0' }, portName(data, 'inputs', 0), 'inputs'),
            'level',
          ],
          [
            groupPortKey({ id: '0' }, portName(data, 'outputs', 0), 'outputs'),
            'out',
          ],
        ])
      )
    const group = wrap(wrap(definition))
    const output = (arg: {
      runtime_value?: true
      configuration_path?: string[]
    }) => ({
      ...computed,
      arguments: [
        {
          name: 'Result',
          connection_type: ConnectionType.OUTPUT,
          type: Type.DOUBLE,
          ...arg,
        },
      ],
      inputs: [],
      outputs: [0],
    })
    nodes.push(
      canvasNode('group', group),
      canvasNode('wrapped', wrap(definition)),
      canvasNode('norm', computed),
      canvasNode('config', output({ configuration_path: ['tolerance'] })),
      canvasNode('runtime', output({ runtime_value: true })),
      canvasNode('plain', wrap(primitive({ value: leaf('1') })))
    )
    for (const source of ['literal', 'wrapped', 'config', 'runtime'])
      expect(connect(source, 'group', 'level')).toBe(true)
    expect(connect('norm', 'group', 'level')).toBe(false)
    expect(connect('runtime', 'plain', 'value')).toBe(false)
    const [, invalid] = validateGraphData(
      {
        ...group.value,
        workflow: {
          nodes: { '0': { type: 'norm' }, '1': group },
          edges: {
            '0': { source: 0, source_output: 0, target: 1, target_input: 0 },
          },
        },
      },
      registry
    )
    expect(invalid[0]?.error).toMatch(/incompatible source/)
  })

  it('accepts a runtime value only into a primitive value port with output_value', () => {
    nodes.push(
      canvasNode('stage', {
        type: 'stage',
        arguments: [
          {
            connection_type: ConnectionType.OUTPUT,
            name: 'result',
            type: Type.DOUBLE,
            runtime_value: true,
          },
        ],
        inputs: [],
        outputs: [0],
        node_type: NodeType.FUNCTION,
        is_valid: true,
      }),
      canvasNode(
        'evaluated',
        primitive({ value: leaf('2'), output_value: leaf('{value}') })
      ),
      canvasNode('plain', primitive({ value: leaf('2') }))
    )
    expect(connect('stage', 'evaluated', 'value')).toBe(true)
    expect(connect('stage', 'plain', 'value')).toBe(false)
    expect(connect('stage', 'consumer', 'value')).toBe(false)
  })
})

/** A configuration leaf holding `value`. */
function leaf(value: string) {
  return {
    value,
    default_value: value,
    pattern: '[Anything]',
    pattern_description: '[Anything]',
    documentation: '',
  }
}

/** A `double` primitive as a service publishes it: a `value` input bound to its configuration. */
function primitive(
  configuration: StandardNodeDefinition['configuration']
): StandardNodeDefinition {
  return {
    type: Type.DOUBLE,
    arguments: [
      {
        connection_type: ConnectionType.INPUT,
        name: 'value',
        type: Type.DOUBLE,
        configuration_path: ['value'],
      },
      {
        connection_type: ConnectionType.OUTPUT,
        name: 'self',
        type: Type.DOUBLE,
      },
    ],
    inputs: [0],
    outputs: [1],
    configuration,
    node_type: NodeType.PRIMITIVE,
    is_valid: true,
  }
}

describe('declared port limits', () => {
  it('accepts multiple declarations on a stage input and a single producer on a file', () => {
    const filePort = {
      type: Type.ORCHESTRATOR_FILE,
      name: 'File',
      connection_type: ConnectionType.INPUT,
    }
    const definition: StandardNodeDefinition = {
      type: TypeField.ORCHESTRATOR_LOCAL_FILE,
      node_type: NodeType.VOID_FUNCTION,
      arguments: [
        filePort,
        { ...filePort, connection_type: ConnectionType.OUTPUT },
      ],
      inputs: [0],
      outputs: [1],
      is_valid: true,
    }
    nodes = [
      canvasNode('first', definition),
      canvasNode('second', {
        ...definition,
        type: TypeField.ORCHESTRATOR_REMOTE_FILE,
      }),
      canvasNode('output', definition),
      canvasNode('transfer', {
        ...definition,
        type: TypeField.ORCHESTRATOR_TRANSFER,
      }),
      canvasNode('stage', {
        ...definition,
        type: 'example::UnfamiliarStage',
        arguments: [
          { ...filePort, max_connections: null },
          {
            ...filePort,
            connection_type: ConnectionType.OUTPUT,
            max_connections: 1,
          },
        ],
      }),
      canvasNode('another', { ...definition, type: 'orchestrator::Consume' }),
    ]
    edges = [
      {
        id: 'in',
        source: 'first',
        sourceHandle: 'File',
        target: 'stage',
        targetHandle: 'File',
      },
      {
        id: 'transfer-in',
        source: 'first',
        sourceHandle: 'File',
        target: 'transfer',
        targetHandle: 'File',
      },
      {
        id: 'out',
        source: 'stage',
        sourceHandle: 'File',
        target: 'output',
        targetHandle: 'File',
      },
    ]
    clearConnectionCache()
    expect(connect('second', 'stage', 'File')).toBe(true)
    expect(connect('first', 'stage', 'File')).toBe(false)
    expect(connect('another', 'output', 'File')).toBe(false)
    expect(connect('second', 'transfer', 'File')).toBe(false)
    expect(connect('stage', 'another', 'File')).toBe(false)
  })
})

describe('isValidConnection with a function output_type and bases', () => {
  /** A function whose SELF output is `Derived`, registered with base `Base`. */
  const derivedFunction = (type: string): StandardNodeDefinition => ({
    ...doubleFunction(type, Type.STRING),
    output_type: 'Derived' as Type,
    bases: ['Base'],
  })

  /** A function taking one input of `inputType`. */
  const takes = (id: string, inputType: string) =>
    canvasNode(id, {
      type: `takes<${inputType}>`,
      arguments: [
        {
          connection_type: ConnectionType.INPUT,
          name: 'value',
          type: inputType as Type,
        },
      ],
      inputs: [0],
      outputs: [],
      node_type: NodeType.VOID_FUNCTION,
      is_valid: true,
    })

  beforeEach(() => {
    nodes = [
      canvasNode('function', { ...derivedFunction('make'), is_valid: true }),
      canvasNode('functionFamily', {
        ...createOverloadNodeDefinition([
          derivedFunction('make<a>'),
          derivedFunction('make<b>'),
        ]),
        is_valid: true,
      }),
      takes('derived', 'Derived'),
      takes('base', 'Base'),
    ]
    edges = []
    clearConnectionCache()
  })

  it('accepts the output_type and refuses its base', () => {
    expect(connect('function', 'derived', 'value')).toBe(true)
    expect(connect('function', 'base', 'value')).toBe(false)
  })

  it('accepts the output_type and refuses its base from a family', () => {
    expect(connect('functionFamily', 'derived', 'value')).toBe(true)
    expect(connect('functionFamily', 'base', 'value')).toBe(false)
  })
})
