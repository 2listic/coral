import { parameterExposureForHandle } from '../parameters/parameterPorts'
import {
  isSubGraphNodeDefinition,
  type GroupPortDirection,
  type LeanNodes,
  type NodeDefinitions,
  type SubGraphNodeDefinition,
} from '../types/nodeTypes'

export function boundStage(
  group: SubGraphNodeDefinition,
  direction: GroupPortDirection,
  index: string
):
  | {
      name: string
      path: string
      ids: string[]
      node: LeanNodes[string]
      port: string
    }
  | undefined {
  const endpoint = group.group_bindings?.[direction][index]
  if (!endpoint) return

  const match = Object.entries(group.value.workflow.nodes).find(
    ([id, node]) => (node.stable_id ?? id) === endpoint.node
  )
  if (!match) return

  const [id, node] = match
  const name = node.name || node.type
  if (isSubGraphNodeDefinition(node)) {
    if (node.group_bindings) {
      const child = boundStage(node, direction, endpoint.port)
      if (child)
        return {
          ...child,
          path: `${name} / ${child.path}`,
          ids: [id, ...child.ids],
        }
    }
  }
  return { name, path: name, ids: [id], node, port: endpoint.port }
}

export function groupPortLabels(
  data: NodeDefinitions,
  direction: GroupPortDirection
) {
  if (!isSubGraphNodeDefinition(data) || !data.group_bindings) return []

  const ids = Object.keys(data[direction])
  const parameterLabels = ids.map((port) => {
    const endpoint = data.group_bindings?.[direction][port]
    if (
      !endpoint ||
      (port !== endpoint.port && port !== `${endpoint.node}:${endpoint.port}`)
    )
      return undefined

    const source = boundStage(data, direction, port)
    if (!source) return
    const exposed = parameterExposureForHandle(
      source.node,
      source.port,
      direction === 'inputs' ? 'input' : 'output'
    )
    return exposed?.path.join(' / ')
  })
  const ports = ids.map(
    (argument, index) =>
      parameterLabels[index] ?? data[direction][argument]?.name
  )
  const owners = ports.map((port, index) =>
    port && ports.indexOf(port) !== ports.lastIndexOf(port)
      ? boundStage(data, direction, ids[index])
      : undefined
  )
  return owners.map((owner, index) => {
    const portId = ids[index]
    const endpoint = data.group_bindings?.[direction][portId]
    if (
      !parameterLabels[index] &&
      endpoint &&
      portId &&
      portId !== JSON.stringify([endpoint.node, endpoint.port])
    ) {
      const stage = owner ?? boundStage(data, direction, ids[index])
      return {
        label: portId,
        title: stage ? `${stage.path} · ${ports[index]}` : portId,
      }
    }
    if (!owner) {
      const label = parameterLabels[index]
      if (!label) return
      const stage = boundStage(data, direction, ids[index])
      return { label, title: stage ? `${stage.path} · ${label}` : label }
    }
    const peers = owners.filter(
      (other, peer) => peer !== index && ports[peer] === ports[index]
    )
    let label = owner.name
    if (peers.some((other) => other?.name === owner.name)) label = owner.path
    if (peers.some((other) => other?.path === owner.path))
      label += ` · ${owner.ids.join('/')}`
    if (parameterLabels[index]) label = `${label} · ${parameterLabels[index]}`
    return { label, title: `${owner.path} · ${ports[index]}` }
  })
}
