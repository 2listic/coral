import {
  isSubGraphNodeDefinition,
  type GroupPortDirection,
  type NodeDefinitions,
  type SubGraphNodeDefinition,
} from '../types/nodeTypes'

function boundStage(
  group: SubGraphNodeDefinition,
  direction: GroupPortDirection,
  index: number
): { name: string; path: string; id: string } | undefined {
  const endpoint = group.group_bindings?.[direction][index]
  if (!endpoint) return

  const match = Object.entries(group.value.workflow.nodes).find(
    ([id, node]) => (node.stable_id ?? id) === endpoint.node
  )
  if (!match) return

  const [id, node] = match
  const name = node.name || node.type
  if (isSubGraphNodeDefinition(node)) {
    const portIndex = node.group_ports?.[direction].indexOf(endpoint.port)
    if (portIndex !== undefined && portIndex >= 0) {
      const child = boundStage(node, direction, portIndex)
      if (child)
        return {
          ...child,
          path: `${name} / ${child.path}`,
          id: `${id}/${child.id}`,
        }
    }
  }
  return { name, path: name, id }
}

export function groupPortLabels(
  data: NodeDefinitions,
  direction: GroupPortDirection
) {
  const ports = data[direction].map(
    (argument) => data.arguments[argument]?.name
  )
  if (!isSubGraphNodeDefinition(data) || !data.group_bindings) return []

  const owners = ports.map((port, index) =>
    port && ports.indexOf(port) !== ports.lastIndexOf(port)
      ? boundStage(data, direction, index)
      : undefined
  )
  return owners.map((owner, index) => {
    const portId = data.group_ports?.[direction][index]
    const endpoint = data.group_bindings?.[direction][index]
    if (
      endpoint &&
      portId &&
      portId !== JSON.stringify([endpoint.node, endpoint.port])
    ) {
      const stage = owner ?? boundStage(data, direction, index)
      return {
        label: portId,
        title: stage ? `${stage.path} · ${ports[index]}` : portId,
      }
    }
    if (!owner) return
    const peers = owners.filter(
      (other, peer) => peer !== index && ports[peer] === ports[index]
    )
    let label = owner.name
    if (peers.some((other) => other?.name === owner.name)) label = owner.path
    if (peers.some((other) => other?.path === owner.path))
      label += ` · ${owner.id}`
    return { label, title: `${owner.path} · ${ports[index]}` }
  })
}
