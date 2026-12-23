import {
  configurationEntryHints,
  configurationKeyChoices,
  configurationLeafDefaults,
  configurationSettingType,
  seedConfigurationSection,
} from './configurationSchema'
import { isParameterLeaf } from './parameterFileFormat'
import type {
  ConfigurationSchema,
  ParameterLeaf,
  ParameterNode,
  ParameterTree,
} from '../types/parameterTypes'

export const settingTypes = {
  bool: { label: 'Bool', kind: 'boolean', pattern: '[Bool]', value: 'false' },
  integer: {
    label: 'Integer',
    kind: 'integer',
    pattern: '[Integer]',
    value: '0',
  },
  double: {
    label: 'Double',
    kind: 'number',
    pattern: '[Double]',
    value: '0',
  },
  text: { label: 'Text', kind: 'text', pattern: '[Anything]', value: '' },
  multiline: {
    label: 'Multiline text',
    kind: 'multiline',
    pattern: '[Anything]',
    value: '',
  },
  file: {
    label: 'File name',
    kind: 'text',
    pattern: '[FileName]',
    value: '',
  },
  directory: {
    label: 'Directory name',
    kind: 'text',
    pattern: '[DirectoryName]',
    value: '',
  },
  selection: { label: 'Selection' },
} as const
export type SettingType = keyof typeof settingTypes
export type SettingChoice = {
  type: SettingType | 'section'
  label: string
  name?: string
  pattern?: string
  schema?: ConfigurationSchema
}
export function initialConfigurationSetting(
  configurationSchema: ConfigurationSchema | undefined,
  parameters: ParameterTree,
  schema: ConfigurationSchema | undefined,
  type: SettingType
) {
  const hints =
    configurationSchema !== undefined && schema !== undefined
      ? configurationEntryHints(configurationSchema, schema)
      : undefined
  const options = hints?.value.enum
  const defaultLeaf = isParameterLeaf(hints?.hint.default)
    ? hints.hint.default
    : undefined
  const keyChoices =
    configurationSchema !== undefined && schema !== undefined
      ? configurationKeyChoices(configurationSchema, schema, parameters)
      : undefined
  const choices =
    keyChoices ??
    (Array.isArray(options) &&
    options.every((option) => typeof option === 'string')
      ? options
      : (defaultLeaf?.editor?.choices ?? []))
  const defaultValue =
    hints?.value.const ?? hints?.value.default ?? defaultLeaf?.value
  const preset =
    typeof defaultValue === 'string' &&
    (keyChoices === undefined || keyChoices.includes(defaultValue))
      ? defaultValue
      : choices[0]
  const value =
    typeof preset === 'string'
      ? preset
      : type === 'selection'
        ? ''
        : settingTypes[type].value
  return { value, choices, keyChoices }
}

export function createConfigurationLeaf(
  configurationSchema: ConfigurationSchema | undefined,
  parameters: ParameterTree,
  type: SettingType,
  value: string,
  choices: string[],
  schema?: ConfigurationSchema
): ParameterLeaf {
  const dynamicChoices =
    configurationSchema !== undefined && schema !== undefined
      ? configurationKeyChoices(configurationSchema, schema, parameters)
      : undefined
  const storedType =
    type === 'selection' &&
    dynamicChoices !== undefined &&
    configurationSchema !== undefined &&
    schema !== undefined &&
    configurationEntryHints(configurationSchema, schema).kind !== 'selection'
      ? 'text'
      : type
  const setting: ParameterLeaf =
    storedType === 'selection'
      ? {
          value,
          default_value: value,
          documentation: '',
          editor: { kind: 'selection', choices: [...choices] },
          __extra: true,
        }
      : {
          value,
          default_value: value,
          documentation: '',
          editor: { kind: settingTypes[storedType].kind },
          pattern: settingTypes[storedType].pattern,
          pattern_description: settingTypes[storedType].pattern,
          __extra: true,
        }
  if (configurationSchema === undefined || schema === undefined) return setting
  return {
    ...configurationLeafDefaults(configurationSchema, schema, setting),
    value,
  }
}

export function requiredConfigurationLeaf(
  root: ConfigurationSchema,
  parameters: ParameterTree,
  schema: ConfigurationSchema
): ParameterLeaf {
  const type = configurationSettingType(root, schema) ?? 'text'
  const { value, choices } = initialConfigurationSetting(
    root,
    parameters,
    schema,
    type
  )
  const leaf =
    type === 'selection' && !choices.length
      ? createConfigurationLeaf(
          root,
          parameters,
          type,
          'option',
          ['option'],
          schema
        )
      : createConfigurationLeaf(root, parameters, type, value, choices, schema)
  delete leaf.__extra
  return leaf
}

export function draftConfigurationEntry(
  configurationSchema: ConfigurationSchema | undefined,
  parameters: ParameterTree,
  choice: SettingChoice,
  typedAdditions: boolean
): ParameterNode {
  const root = configurationSchema
  if (choice.type === 'section') {
    const section =
      root !== undefined && choice.schema !== undefined
        ? seedConfigurationSection(root, choice.schema, (schema) =>
            requiredConfigurationLeaf(root, parameters, schema)
          )
        : {}
    return typedAdditions ? { ...section, __extra: true } : section
  }
  const { type, schema } = choice
  const { value, choices } = initialConfigurationSetting(
    configurationSchema,
    parameters,
    schema,
    type
  )
  return type === 'selection' && !choices.length
    ? createConfigurationLeaf(
        configurationSchema,
        parameters,
        type,
        'option',
        ['option'],
        schema
      )
    : createConfigurationLeaf(
        configurationSchema,
        parameters,
        type,
        value,
        choices,
        schema
      )
}
