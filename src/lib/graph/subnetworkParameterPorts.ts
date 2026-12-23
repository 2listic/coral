import { boundStage } from './groupPortLabels'
import { elementaryValueConfiguration } from '../parameters/primitiveConfiguration'
import { portIndex } from './handleIds'
import { parameterExposureForHandle } from '../parameters/parameterPorts'
import {
  isSubGraphNodeDefinition,
  type StandardNodeDefinition,
  type SubGraphNodeDefinition,
} from '../types/nodeTypes'

/** Check whether a subnetwork output presents an inner configuration or parameter output.
 * @param subnetwork - The subnetwork definition and its saved graph.
 * @param handle - The visible output handle.
 * @param definitionOf - Lookup for a concrete registry definition.
 * @returns Whether the graph boundary leads to an exposed parameter output.
 */
export function isSubnetworkParameterOutput(
  subnetwork: SubGraphNodeDefinition,
  handle: string,
  definitionOf: (type: string) => StandardNodeDefinition
): boolean {
  const source = boundStage(
    subnetwork,
    'outputs',
    portIndex(subnetwork, 'outputs', handle)
  )
  if (!source || isSubGraphNodeDefinition(source.node)) return false
  const inner = { ...definitionOf(source.node.type), ...source.node }
  return (
    (source.port === 'self' && Boolean(elementaryValueConfiguration(inner))) ||
    Boolean(parameterExposureForHandle(inner, source.port, 'output'))
  )
}
