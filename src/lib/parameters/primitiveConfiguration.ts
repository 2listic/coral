import { NodeType, Type, type ParameterPortType } from '../types/nodeTypes'
import { isParameterLeaf } from './parameterFileFormat'
import type { ParameterLeaf, ParameterTree } from '../types/parameterTypes'

/** Match function literals advertised by the active workflow backend. */
export function primitiveConfiguration(node: {
  type: string
  scalar?: string
  configuration?: ParameterTree
  parameter_bindings?: unknown
}):
  | (ParameterTree & { value: ParameterLeaf; output_value: ParameterLeaf })
  | undefined {
  if (
    node.parameter_bindings ||
    (!node.scalar &&
      ![
        Type.INT,
        Type.UNSIGNED_INT,
        Type.DOUBLE,
        Type.BOOLEAN,
        Type.STRING,
      ].includes(node.type as Type))
  )
    return
  const tree = node.configuration
  if (
    tree &&
    isParameterLeaf(tree.value) &&
    isParameterLeaf(tree.output_value)
  ) {
    return tree as ParameterTree & {
      value: ParameterLeaf
      output_value: ParameterLeaf
    }
  }
}

/** An elementary constructor stores its editable literal under the value leaf. */
export function elementaryValueConfiguration(node: {
  node_type: NodeType
  type: string
  scalar?: string
  value?: unknown
  configuration?: ParameterTree
  parameter_bindings?: unknown
}):
  | {
      type: ParameterPortType
      configuration: ParameterTree & { value: ParameterLeaf }
    }
  | undefined {
  if (
    node.parameter_bindings ||
    (!node.scalar &&
      ![NodeType.ELEMENTARY_CONSTRUCTOR, NodeType.PRIMITIVE].includes(
        node.node_type
      )) ||
    node.type === Type.SELECTION
  )
    return

  const type =
    node.type === Type.STRING || node.type === Type.STR ? 'string' : node.type
  const configuration = node.configuration
  if (configuration && isParameterLeaf(configuration.value)) {
    return {
      type,
      configuration: configuration as ParameterTree & { value: ParameterLeaf },
    }
  }

  const value =
    typeof node.value === 'string'
      ? node.value
      : node.value == null
        ? ''
        : JSON.stringify(node.value)
  const pattern = type === Type.BOOLEAN ? '[Bool]' : '[Anything]'
  return {
    type,
    configuration: {
      ...configuration,
      value: {
        value,
        default_value: value,
        pattern,
        pattern_description: pattern,
        documentation: 'Value used when the input is disconnected.',
      },
    },
  }
}
