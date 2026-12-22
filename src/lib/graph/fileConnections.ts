import { connectedFiles } from './connectedFiles'
import { portId } from './networkNode'
import type { FileConnections } from '../types/executionService'
import type { NodeDefinitions } from '../types/nodeTypes'
import type { GraphContext } from '../stores/graphStack.svelte'

/** Project editor connections, including edges crossing transparent group boundaries.
 * Peer configuration is opaque to the canvas. Only the owning adapter interprets it.
 */
export function fileConnections(
  nodeId: string,
  node: NodeDefinitions,
  ports: { inputs: string[]; outputs: string[] },
  levelsUp = 0,
  contexts?: GraphContext[]
): FileConnections {
  const result: FileConnections = {
    inputs: {},
    outputs: {},
    ...('file_inputs' in node && { file_inputs: node.file_inputs }),
    ...('file_outputs' in node && { file_outputs: node.file_outputs }),
  }
  for (const side of ['inputs', 'outputs'] as const) {
    for (const port of ports[side]) {
      result[side][port] = [
        ...connectedFiles(nodeId, side === 'inputs', port, levelsUp, contexts),
      ]
        .filter((peer) => typeof peer.type === 'string')
        .map((peer) => ({
          type: peer.type as string,
          ...(peer.configuration && { configuration: peer.configuration }),
          ...('configuration_exposures' in peer &&
            peer.configuration_exposures?.exposures.some(
              (exposure) => exposure.input
            ) && { bound: true }),
        }))
    }
  }
  return JSON.parse(JSON.stringify(result))
}

export function configurationPreviewConnections(
  nodeId: string,
  node: NodeDefinitions,
  contexts?: GraphContext[]
) {
  const ports = (side: 'inputs' | 'outputs') =>
    node[side].flatMap((_, index) => {
      const id = portId(node, side, side.slice(0, -1) + '-' + index)
      return id === undefined ? [] : [id]
    })
  return fileConnections(
    nodeId,
    node,
    {
      inputs: ports('inputs'),
      outputs: ports('outputs'),
    },
    0,
    contexts
  )
}

export function portsOfType(
  node: NodeDefinitions,
  side: 'inputs' | 'outputs',
  type: string
) {
  return node[side].flatMap((arg, index) => {
    if (node.arguments[arg]?.type !== type) return []
    const id = portId(node, side, side.slice(0, -1) + '-' + index)
    return id ? [id] : []
  })
}
