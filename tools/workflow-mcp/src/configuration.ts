import {
  assertConfiguration,
  ConfigurationValidationError,
  configurationEntryRules,
  joinConfigurationEntryRules,
  configurationEntryAlternatives,
  configurationEntryHints,
  configurationKeyChoices,
  configurationSchemaHelp,
  configurationSettingType,
} from '../../../src/lib/parameters/configurationSchema.ts'
import {
  draftConfigurationEntry,
  settingTypes,
} from '../../../src/lib/parameters/configurationEntryDraft.ts'
import type { SettingType } from '../../../src/lib/parameters/configurationEntryDraft.ts'
import {
  isParameterLeaf,
  isParameterTree,
} from '../../../src/lib/parameters/parameterFileFormat.ts'
import {
  renameParameterSection,
  sectionRenameRuleAt,
} from '../../../src/lib/parameters/parameterSectionRename.ts'
import type { ConfigurationSectionRename } from '../../../src/lib/parameters/parameterSectionRename.ts'
import type {
  ConfigurationSchema,
  ParameterTree,
} from '../../../src/lib/types/parameterTypes.js'
import { DiagnosticError, fail } from './backend.ts'
import type { Discovery, JsonObject } from './backend.ts'

function section(root: JsonObject, path: string[]): JsonObject {
  let current = root
  for (const key of path) {
    const child = Object.hasOwn(current, key) && current[key]
    if (
      key === '__extra' ||
      !child ||
      typeof child !== 'object' ||
      typeof (child as JsonObject).value === 'string'
    ) {
      fail(
        'unknown_configuration_section',
        `No configuration section at ${JSON.stringify(path)}`
      )
    }
    current = child as JsonObject
  }
  return current
}

function configuration(discovery: Discovery): JsonObject {
  if (
    !discovery.header.operations?.includes('configure') ||
    !discovery.header.configuration
  )
    fail(
      'unsupported_operation',
      'The selected service does not advertise an editable configuration'
    )
  return discovery.header.configuration
}

export function readConfiguration(
  discovery: Discovery,
  path: string[],
  draft?: JsonObject
) {
  return section(draft ?? configuration(discovery), path)
}

export function writeConfigurationEntry(
  discovery: Discovery,
  path: string[],
  entry: string,
  definition: JsonObject,
  replace: boolean
) {
  const original = configuration(discovery)
  let tree = structuredClone(original)
  const parent = section(tree, path)
  if (entry === '__extra')
    fail(
      'invalid_configuration_entry',
      '__extra is reserved for parameter metadata'
    )
  const exists = Object.hasOwn(parent, entry)
  if (!replace && exists)
    fail(
      'configuration_entry_exists',
      `The configuration already has an entry at ${JSON.stringify([...path, entry])}`
    )
  if (replace) {
    if (!exists)
      fail(
        'configuration_entry_not_found',
        `No configuration entry at ${JSON.stringify([...path, entry])}`
      )
  }
  setEntry(parent, entry, definition)
  return tree
}

function setEntry(parent: JsonObject, key: string, value: unknown) {
  Object.defineProperty(parent, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  })
}

function parameterValue(definition: JsonObject, key: string) {
  const item = definition[key]
  return item && typeof item === 'object' && 'value' in item
    ? item.value
    : undefined
}

export function validateConfiguration(
  discovery: Discovery,
  candidate: JsonObject
) {
  try {
    assertConfiguration(
      candidate as ParameterTree,
      discovery.header.configuration_schema as ConfigurationSchema | undefined
    )
  } catch (error) {
    if (error instanceof ConfigurationValidationError)
      throw new DiagnosticError({
        code: 'invalid_configuration',
        message: error.message,
        documentation_url: error.documentationUrl,
      })
    throw error
  }
  if (discovery.header.id !== 'orchestrator') return
  const before = configuration(discovery).Executables as JsonObject | undefined
  const after = candidate.Executables as JsonObject | undefined
  if (!before || !after) return
  for (const [key, current] of Object.entries(before)) {
    if (key !== '__extra' && Object.hasOwn(after, key))
      assertSameExecutable(key, current as JsonObject, after[key] as JsonObject)
  }
}

function assertSameExecutable(
  key: string,
  previous: JsonObject,
  next: JsonObject
) {
  const oldId = parameterValue(previous, 'node_id')
  const newId = parameterValue(next, 'node_id')
  const oldFileId = parameterValue(previous, 'file_target_id') ?? oldId
  const newFileId = parameterValue(next, 'file_target_id') ?? newId
  if (oldId !== newId || oldFileId !== newFileId)
    throw new DiagnosticError({
      code: 'configuration_entry_identity_changed',
      message:
        'Keep the existing node_id and file_target_id when updating an executable',
      configuration_path: ['Executables', key],
    })
}

export type ConfigurationEdit = { path: string[] } & (
  | { action: 'add' | 'replace'; entry: JsonObject }
  | { action: 'remove' }
  | { action: 'rename'; name: string }
  | { action: 'set_value'; value: string }
)

export function editConfiguration(
  discovery: Discovery,
  edits: ConfigurationEdit[]
) {
  const original = configuration(discovery)
  let tree = structuredClone(original)
  const rules = discovery.header.configuration_section_renames as
    | ConfigurationSectionRename[]
    | undefined
  const executables =
    discovery.header.id === 'orchestrator'
      ? new Map(Object.entries((original.Executables ?? {}) as JsonObject))
      : undefined
  for (const edit of edits) {
    const path = edit.path.slice(0, -1)
    const key = edit.path.at(-1)!
    if (edit.path.includes('__extra'))
      fail(
        'invalid_configuration_entry',
        '__extra is reserved for parameter metadata'
      )
    const parent = section(tree, path)
    if (Object.hasOwn(parent, key) === (edit.action === 'add'))
      fail(
        edit.action === 'add'
          ? 'configuration_entry_exists'
          : 'configuration_entry_not_found',
        `Check the configuration entry at ${JSON.stringify(edit.path)}.`
      )
    const rule = sectionRenameRuleAt(rules ?? [], path)
    if (edit.action === 'add' || edit.action === 'replace') {
      if (
        edit.action === 'add' &&
        isParameterTree(edit.entry) &&
        (rule?.fixed_keys?.includes(key) ||
          (rule?.key_pattern && !new RegExp(rule.key_pattern).test(key)))
      )
        fail(
          'invalid_configuration_entry',
          'The backend does not permit this section name.'
        )
      setEntry(parent, key, structuredClone(edit.entry))
    } else if (edit.action === 'set_value') {
      const leaf = parent[key]
      if (!isParameterLeaf(leaf))
        fail('invalid_configuration_entry', 'Set a value on a parameter field.')
      leaf.value = edit.value
    } else if (edit.action === 'remove') {
      if (rule?.fixed_keys?.includes(key))
        fail(
          'invalid_configuration_entry',
          'The backend marks this section as fixed.'
        )
      delete parent[key]
    } else if (edit.action === 'rename') {
      if (!rule)
        fail(
          'invalid_configuration_entry',
          'The backend does not advertise renaming for this section.'
        )
      try {
        tree = renameParameterSection(
          tree as ParameterTree,
          rule,
          key,
          edit.name,
          discovery.header.configuration_schema as
            | ConfigurationSchema
            | undefined
        ) as JsonObject
      } catch (error) {
        fail(
          'invalid_configuration_entry',
          error instanceof Error ? error.message : String(error)
        )
      }
      if (
        executables &&
        path.length === 1 &&
        path[0] === 'Executables' &&
        executables.has(key)
      ) {
        const definition = executables.get(key)
        executables.delete(key)
        executables.set(edit.name, definition)
      }
    }
  }
  validateConfiguration(discovery, tree)
  const finalExecutables = tree.Executables as JsonObject | undefined
  if (executables && finalExecutables)
    for (const [key, definition] of executables) {
      if (key !== '__extra' && Object.hasOwn(finalExecutables, key))
        assertSameExecutable(
          key,
          definition as JsonObject,
          finalExecutables[key] as JsonObject
        )
    }
  return tree
}

export function configurationEditorFields(
  discovery: Discovery,
  path: string[],
  draft?: JsonObject
) {
  const schema = discovery.header.configuration_schema as
    | ConfigurationSchema
    | undefined
  if (schema === undefined) return []
  const tree = (draft ?? configuration(discovery)) as ParameterTree
  return joinConfigurationEntryRules(configurationEntryRules(schema, path)).map(
    ({ name, pattern, schema: entry }) => ({
      name,
      pattern,
      alternatives: configurationEntryAlternatives(schema, entry).map(
        (alternative) => {
          const { required, hint, value, leaf } = configurationEntryHints(
            schema,
            alternative
          )
          const types =
            alternative === true
              ? [
                  ...(Object.keys(settingTypes) as SettingType[]),
                  'section' as const,
                ]
              : ([
                  leaf
                    ? (configurationSettingType(schema, alternative) ?? 'text')
                    : 'section',
                ] as const)
          return {
            schema: alternative,
            required: [...required],
            description: hint.description,
            default: hint.default,
            value_schema: value,
            choices: configurationKeyChoices(schema, alternative, tree),
            ...configurationSchemaHelp(schema, alternative, tree),
            drafts: types.map((type) => ({
              type,
              entry: draftConfigurationEntry(
                schema,
                tree,
                { type, label: name ?? type, schema: alternative },
                false
              ),
            })),
          }
        }
      ),
    })
  )
}
