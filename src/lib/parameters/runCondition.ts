import type { ParameterExposure, RunCondition } from '../types/nodeTypes'
import type { ParameterTree } from '../types/parameterTypes'
import {
  isBooleanParameter,
  isParameterLeaf,
  isParameterTree,
  isSelectionParameter,
  parameterSelectionOptions,
} from './parameterFileFormat'
import { findParameterExposure } from './parameterPorts'

type ConditionField = { path: string[]; value: string; choices?: string[] }

export function conditionFields(
  tree: ParameterTree,
  exposures: ParameterExposure[],
  parent: string[] = []
): ConditionField[] {
  const fields: ConditionField[] = []
  for (const [key, item] of Object.entries(tree)) {
    if (key === '__extra') continue
    const path = [...parent, key]
    if (isParameterTree(item))
      fields.push(...conditionFields(item, exposures, path))
    else if (isParameterLeaf(item)) {
      const exposure = findParameterExposure(exposures, path)
      const choices = isSelectionParameter(item)
        ? parameterSelectionOptions(tree, item)
        : isBooleanParameter(item) || exposure?.type === 'bool'
          ? ['true', 'false']
          : exposure?.choices
      fields.push({ path, value: item.value, choices })
    }
  }
  return fields
}

export function validateRunCondition(
  condition: RunCondition,
  fields: ConditionField[]
): void {
  const field = fields.find(
    (item) => JSON.stringify(item.path) === JSON.stringify(condition.path)
  )
  if (!field)
    throw new Error(
      'Choose an existing configuration parameter for Only run when.'
    )
  if (field.choices && !field.choices.includes(condition.equals))
    throw new Error('Choose an accepted value for Only run when.')
}
