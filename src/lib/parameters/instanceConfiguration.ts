import {
  InstanceConfigurationError,
  patchInstanceConfiguration,
  type InstanceConfigurationEdit,
} from '../../../protocol/instanceConfiguration'
import type { ParameterExposureEdit } from '../../../protocol/instanceConfigurationSchema'
import type { ParameterExposure } from '../types/nodeTypes'
import type {
  ConfigurationSchema,
  ParameterLeaf,
  ParameterTree,
} from '../types/parameterTypes'
import { assertConfiguration } from './configurationSchema'
import {
  isBooleanParameter,
  isParameterTree,
  isSelectionParameter,
  parameterSelectionOptions,
  parameterTreeAtPath,
} from './parameterFileFormat'
import {
  findParameterExposure,
  parameterAtPath,
  parameterExposureForField,
  parameterPortType,
} from './parameterPorts'
import { validateSelection } from './selectionValue'

export function prepareParameterExposure(
  parameters: ParameterTree,
  exposures: ParameterExposure[],
  { configuration_path: path, input, output, choices }: ParameterExposureEdit
) {
  const previous = findParameterExposure(exposures, path)
  const remaining = exposures.filter((entry) => entry !== previous)
  if (!input && !output) return remaining
  const leaf = parameterAtPath(parameters, path)
  if (!leaf)
    throw new InstanceConfigurationError(
      'invalid_configuration_path',
      'This field is not defined by the instance or its resolved template',
      path
    )
  const next = parameterExposureForField(
    parameters,
    path,
    leaf,
    choices === undefined ? previous : undefined
  )
  if (choices) {
    if (next.type !== 'string' || leaf.editor?.port_type)
      throw new InstanceConfigurationError(
        'invalid_parameter_exposure',
        'Custom choices require a text field without a declared port type',
        path
      )
    try {
      validateSelection({ choices, value: leaf.value })
    } catch (error) {
      throw new InstanceConfigurationError(
        'invalid_parameter_exposure',
        error instanceof Error ? error.message : String(error),
        path
      )
    }
    next.type = 'selection'
    next.choices = [...choices]
  }
  const updated = { ...previous, ...next, input, output }
  if (!next.choices) delete updated.choices
  return previous
    ? exposures.map((entry) => (entry === previous ? updated : entry))
    : [...exposures, updated]
}

function replaceLeaf(
  tree: ParameterTree,
  [key, ...rest]: string[],
  field: ParameterLeaf | null
): ParameterTree {
  if (rest.length) {
    const current = tree[key]
    if (!isParameterTree(current)) return tree
    const next = replaceLeaf(current, rest, field)
    if (Object.keys(next).length) return { ...tree, [key]: next }
  } else if (field) {
    return { ...tree, [key]: field }
  }
  const next = { ...tree }
  delete next[key]
  return next
}

function checkField(tree: ParameterTree, path: string[]) {
  const leaf = parameterAtPath(tree, path)
  if (!leaf) return
  const fail = (message: string): never => {
    throw new InstanceConfigurationError('invalid_parameters', message, path)
  }
  if (isSelectionParameter(leaf)) {
    const parent = parameterTreeAtPath(tree, path.slice(0, -1))!
    const choices = parameterSelectionOptions(parent, leaf)
    if (!choices.includes(leaf.value))
      fail(
        `Choose one of ${choices.map((choice) => JSON.stringify(choice)).join(', ')}`
      )
    return
  }
  if (isBooleanParameter(leaf)) {
    if (leaf.value !== 'true' && leaf.value !== 'false')
      fail('Enter true or false')
    return
  }
  const type = parameterPortType(leaf.pattern_description ?? leaf.pattern ?? '')
  const editor = leaf.editor?.kind
  const integer = editor === 'integer' || type === 'int'
  if (integer || editor === 'number' || type === 'double') {
    const text = leaf.value.trim()
    const value = Number(text)
    if (
      !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u.test(text) ||
      !Number.isFinite(value) ||
      (integer && !/^[+-]?\d+$/u.test(text))
    )
      fail(integer ? 'Enter a finite integer' : 'Enter a finite number')
    if (leaf.editor?.minimum !== undefined && value < leaf.editor.minimum)
      fail(`Enter a value at least ${leaf.editor.minimum}`)
    if (leaf.editor?.maximum !== undefined && value > leaf.editor.maximum)
      fail(`Enter a value at most ${leaf.editor.maximum}`)
  }
}

export function prepareInstanceConfiguration(
  overrides: Record<string, unknown> | undefined,
  inherited: ParameterTree,
  effective: ParameterTree,
  occupied: string[][],
  edits: InstanceConfigurationEdit[],
  schemas: ConfigurationSchema[]
) {
  let draft = effective
  const busy = new Set(occupied.map((path) => JSON.stringify(path)))
  for (const edit of edits) {
    const path = edit.configuration_path
    if (busy.has(JSON.stringify(path)))
      throw new InstanceConfigurationError(
        'configuration_field_bound',
        'This field receives its value through a graph input',
        path
      )
    const field = parameterAtPath(effective, path)
    if (!field)
      throw new InstanceConfigurationError(
        'invalid_configuration_path',
        'This field is not defined by the instance or its resolved template',
        path
      )
    draft = replaceLeaf(
      draft,
      path,
      edit.action === 'reset'
        ? parameterAtPath(inherited, path)
        : { ...field, value: edit.value }
    )
  }
  for (const schema of schemas) assertConfiguration(draft, schema)
  if (!schemas.length) assertConfiguration(draft)
  for (const edit of edits) {
    if (edit.action === 'set') checkField(draft, edit.configuration_path)
  }
  return {
    effective: draft,
    overrides: patchInstanceConfiguration(
      overrides,
      edits,
      (path) => parameterAtPath(effective, path) !== null
    ),
  }
}
