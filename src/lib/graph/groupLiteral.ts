import { getNodeData, isNodeInRegistry } from '../stores/registryStore.svelte'
import { isParameterLeaf } from '../parameters/parameterFileFormat'
import {
  elementaryValueConfiguration,
  primitiveConfiguration,
} from '../parameters/primitiveConfiguration'
import {
  isSubGraphNodeDefinition,
  type Network,
  type NodeDefinitions,
} from '../types/nodeTypes'
import { boundStage } from './groupPortLabels'

/** Resolve by stable binding, not the label or the position of a child in the file. */
export function groupLiteral(
  data: NodeDefinitions,
  index: number,
  definitionOf?: typeof getNodeData
) {
  if (!isSubGraphNodeDefinition(data) || !data.group_bindings) return
  const path = data.arguments[data.inputs[index]]?.configuration_path
  if (path?.length !== 1 || path[0] !== 'value') return
  const target = boundStage(data, 'inputs', index)
  if (
    !target ||
    target.port !== 'value' ||
    isSubGraphNodeDefinition(target.node)
  )
    return
  const node = target.node
  if (!definitionOf && !isNodeInRegistry(node.type)) return
  const definition = (definitionOf ?? getNodeData)(node.type)
  const elementary = elementaryValueConfiguration({ ...definition, ...node })
  if (!elementary) return
  const field = node.configuration?.value
  return {
    name: target.name,
    type: definition.scalar === 'boolean' ? 'bool' : elementary.type,
    value: isParameterLeaf(field)
      ? field.value
      : (node.value ?? elementary.configuration.value.value),
    runtime: Boolean(primitiveConfiguration({ ...definition, ...node })),
    withValue: (value: string) => replaceLiteral(data.value, target.ids, value),
  }
}

/** Copy only the edited branch. Linked groups retain their normal source and revision. */
function replaceLiteral(
  network: Network,
  [id, ...rest]: string[],
  value: string
): Network {
  const { workflow } = network
  const node = workflow.nodes[id]
  const field = node.configuration?.value
  const next = isSubGraphNodeDefinition(node)
    ? { ...node, value: replaceLiteral(node.value, rest, value) }
    : isParameterLeaf(field)
      ? {
          ...node,
          configuration: { ...node.configuration, value: { ...field, value } },
        }
      : { ...node, value }
  return {
    ...network,
    workflow: { ...workflow, nodes: { ...workflow.nodes, [id]: next } },
  }
}
