import {
  configurationEntryHints,
  configurationEntryRules,
  configurationKeyRules,
  configurationKeyChoices,
  configurationLeafDefaults,
  configurationSettingType,
  seedConfigurationSection,
} from './configurationSchema'
import {
  isParameterLeaf,
  isParameterTree,
  isBooleanParameter,
  isSelectionParameter,
  parameterTreeAtPath,
} from './parameterFileFormat'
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
type ConfigurationEditor = {
  path: string[]
  type: SettingType
  schema: ConfigurationSchema
  choices?: string[]
  conflict?: SettingType
}

/** Resolve existing entries with the same schema rules as the add menu. */
export function configurationEditors(
  root: ConfigurationSchema | undefined,
  parameters: ParameterTree
) {
  const editors = new Map<string, ConfigurationEditor>()
  if (root === undefined) return editors

  function visit(
    tree: ParameterTree,
    path: string[],
    schema: ConfigurationSchema
  ) {
    const rules = configurationEntryRules(schema, path)
    for (const [key, leaf] of Object.entries(tree)) {
      const field = [...path, key]
      if (isParameterTree(leaf)) {
        visit(leaf, field, schema)
        continue
      }
      if (!isParameterLeaf(leaf)) continue
      const matches = configurationKeyRules(rules, key).flatMap((rule) => {
        const type = configurationSettingType(schema, rule.schema)
        return type ? [{ type, schema: rule.schema } as const] : []
      })
      const first = matches[0]
      // Alternative branches can offer incompatible controls for the same key.
      if (!first || matches.some(({ type }) => type !== first.type)) continue
      const editor: ConfigurationEditor = { ...first, path: field }
      if (first.type === 'selection') {
        for (const rule of matches) {
          const { choices, keyChoices } = initialConfigurationSetting(
            schema,
            parameters,
            rule.schema,
            'selection'
          )
          if (keyChoices !== undefined || choices.length)
            editor.choices = [
              ...new Set([...(editor.choices ?? []), ...choices]),
            ]
        }
      }
      const stored = storedSettingType(leaf)
      if (stored && stored !== first.type) editor.conflict = stored
      else if (
        leaf.editor?.kind === 'text' &&
        ['bool', 'integer', 'double'].includes(first.type)
      )
        editor.conflict = 'text'
      editors.set(JSON.stringify(field), editor)
    }
  }
  visit(parameters, [], root)
  return editors
}

/** Generic strings also back schema selections, file names and paths. */
export function storedSettingType(
  leaf: ParameterLeaf
): SettingType | undefined {
  if (isBooleanParameter(leaf)) return 'bool'
  if (isSelectionParameter(leaf)) return 'selection'
  if (leaf.editor) {
    if (leaf.editor.kind === 'integer') return 'integer'
    if (leaf.editor.kind === 'number') return 'double'
    if (leaf.editor.kind === 'multiline') return 'multiline'
    return
  }
  const pattern = (leaf.pattern_description ?? leaf.pattern)?.trim()
  if (pattern?.startsWith('[Integer')) return 'integer'
  if (pattern?.startsWith('[Double')) return 'double'
  if (pattern === '[FileName]') return 'file'
  if (pattern === '[DirectoryName]') return 'directory'
}

/** Only an explicit user action can replace the editor metadata in the draft. */
export function alignConfigurationEditor(
  root: ConfigurationSchema,
  parameters: ParameterTree,
  editor: ConfigurationEditor
) {
  const parent = parameterTreeAtPath(parameters, editor.path.slice(0, -1))
  const key = editor.path.at(-1)!
  const leaf = parent?.[key]
  if (!parent || !isParameterLeaf(leaf)) return
  const replacement = createConfigurationLeaf(
    root,
    parameters,
    editor.type,
    leaf.value,
    editor.choices ?? [],
    editor.schema
  )
  const updated = { ...leaf }
  delete updated.editor
  delete updated.pattern
  delete updated.pattern_description
  delete updated.selection_options
  if (replacement.editor) updated.editor = { ...replacement.editor }
  if (replacement.pattern !== undefined) updated.pattern = replacement.pattern
  if (replacement.pattern_description !== undefined)
    updated.pattern_description = replacement.pattern_description
  if (leaf.editor?.port_type && updated.editor)
    updated.editor.port_type = leaf.editor.port_type
  parent[key] = updated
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
