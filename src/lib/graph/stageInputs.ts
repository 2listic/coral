import type { Edge, Node } from '@xyflow/svelte'
import type { GraphContext } from '../stores/graphStack.svelte'
import type {
  Argument,
  GroupEndpoint,
  NodeDefinitions,
  SubGraphNodeDefinition,
} from '../types/nodeTypes'
import { returnNodeName } from './canvasNodeUtils'
import {
  explicitGroupExposure,
  groupPortKey,
  groupPortUses,
  setGroupExposure,
} from './groupExposure'
import { edgeHandle } from './handleIds'
import { parameterExposureForHandle } from '../parameters/parameterPorts'
import {
  createNetworkNodeDefinition,
  internalGroupHandles,
} from './networkNode'

/** The ports a CORAL stage shows on the parent canvas. */
export type StageInterface = Pick<
  SubGraphNodeDefinition,
  'arguments' | 'inputs' | 'stage_inputs'
>

/**
 * Rebuilds a CORAL stage's inputs from the ports marked inside it.
 * @param owner - The stage's canvas node data on the parent canvas.
 * @param nodes - The stage's child nodes (snapshots).
 * @param edges - The stage's child edges (snapshots).
 * @returns The registry arguments followed by one input argument per stage input, the input indices, and the stage inputs by label.
 * @throws {UnresolvedOverloadError} If an overload family inside has more or fewer than one variant left.
 */
export function stageInterface(
  owner: SubGraphNodeDefinition,
  nodes: Node[],
  edges: Edge[]
): StageInterface {
  const previous = owner.stage_inputs ?? {}
  // Stage-input arguments follow the registry ones, so removing them keeps registry indices.
  const base = owner.arguments.filter((arg) => !isStageArgument(arg, previous))
  const baseInputs = owner.inputs.filter((index) => index < base.length)
  const marked = createNetworkNodeDefinition(
    owner.name,
    nodes,
    edges,
    explicitGroupExposure(nodes, edges)
  )
  const taken = new Set(
    base.map((arg) => arg.port_id ?? arg.name).filter(Boolean)
  )
  const labels = new Map(
    Object.entries(previous).map(([label, endpoint]) => [
      endpointKey(endpoint),
      label,
    ])
  )
  const endpoints = marked.group_bindings?.inputs ?? []
  // Labels kept from the previous interface are reserved before new ones are named.
  for (const endpoint of endpoints) {
    const label = labels.get(endpointKey(endpoint))
    if (label !== undefined) taken.add(label)
  }
  const stage_inputs: Record<string, GroupEndpoint> = {}
  const args: Argument[] = []
  endpoints.forEach((endpoint, i) => {
    let label = labels.get(endpointKey(endpoint))
    if (label === undefined) {
      const child = nodes.find(
        ({ id, data }) => (data.stable_id ?? id) === endpoint.node
      )
      // A configuration port is named after its parameter, any other port after its node.
      const parameter =
        child &&
        parameterExposureForHandle(
          child.data as NodeDefinitions,
          endpoint.port,
          'input'
        )?.path.at(-1)
      label = uniqueLabel(
        parameter ??
          (child
            ? returnNodeName(child.data as NodeDefinitions)
            : endpoint.node),
        taken
      )
    }
    stage_inputs[label] = endpoint
    args.push({
      ...marked.arguments[marked.inputs[i]],
      name: label,
      port_id: label,
      connection_type: 'input',
    } as Argument)
  })
  return {
    arguments: [...base, ...args],
    inputs: [...baseInputs, ...args.map((_, i) => base.length + i)],
    ...(args.length && { stage_inputs }),
  }
}

/** Stage labels are stable. Reject removal of a connected input. */
export function remapStageEdges(
  edges: Edge[],
  ownerId: string,
  before: SubGraphNodeDefinition,
  after: StageInterface
) {
  for (const edge of edges) {
    if (edge.target !== ownerId) continue
    const handle = edgeHandle(edge, 'target')
    if (
      Object.hasOwn(before.stage_inputs ?? {}, handle) &&
      !Object.hasOwn(after.stage_inputs ?? {}, handle)
    )
      throw new Error(
        `Restore the stage input ${handle} before leaving: it is connected on the parent canvas.`
      )
  }
  return edges
}

/**
 * Marks a stage's inputs on its child nodes and locks those connected on the parent.
 * @param nodes - The stage's child nodes.
 * @param owner - The stage's canvas node on the parent canvas.
 * @param parentEdges - Parent canvas edges.
 * @returns The child nodes with their marks, and the locks for inputs connected on the parent.
 */
export function enterStageInputs(
  nodes: Node[],
  owner: Node,
  parentEdges: Edge[]
): {
  nodes: Node[]
  locked: NonNullable<GraphContext['lockedGroupPorts']>
} {
  const data = owner.data as SubGraphNodeDefinition
  const entries = Object.entries(data.stage_inputs ?? {})
  const locked: NonNullable<GraphContext['lockedGroupPorts']> = {}
  const [handles] = internalGroupHandles(nodes, {
    ...data,
    group_ports: { inputs: entries.map(([label]) => label), outputs: [] },
    group_bindings: {
      inputs: entries.map(([, endpoint]) => endpoint),
      outputs: [],
    },
  })
  let marked = nodes
  entries.forEach(([label]) => {
    const endpoint = handles[label]
    if (!endpoint) return
    const reserved = groupPortUses(parentEdges, owner.id, label, 'inputs')
    marked = marked.map((node) => {
      if (node.id !== endpoint.nodeId) return node
      if (reserved)
        locked[groupPortKey(node, endpoint.handleId, 'inputs')] = {
          direction: 'inputs',
          port: label,
          reserved,
        }
      return setGroupExposure(node, endpoint.handleId, label, 'inputs')
    })
  })
  return { nodes: marked, locked }
}

// ── Private helpers ──

function isStageArgument(
  arg: Argument,
  previous: Record<string, GroupEndpoint>
): boolean {
  return arg.port_id !== undefined && arg.port_id in previous
}

function endpointKey({ node, port }: GroupEndpoint): string {
  return JSON.stringify([node, port])
}

function uniqueLabel(name: string, taken: Set<string | undefined>): string {
  let label = name
  for (let n = 2; taken.has(label); n++) label = `${name}_${n}`
  taken.add(label)
  return label
}
