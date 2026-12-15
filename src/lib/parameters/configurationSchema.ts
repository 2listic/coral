import Ajv2020, { type ErrorObject } from 'ajv/dist/2020'
import parameterTreeSchema from '../../../schemas/parameters.schema.json'
import type {
  ConfigurationSchema,
  ParameterLeaf,
  ParameterNode,
  ParameterTree,
} from '../types/parameterTypes'
import {
  isParameterLeaf,
  isParameterTree,
  parameterTreeAtPath,
} from './parameterFileFormat'

function validator() {
  return new Ajv2020({ strict: false, allErrors: true }).addSchema(
    parameterTreeSchema
  )
}

const validateTree = validator().getSchema(parameterTreeSchema.$id)!
const validators = new WeakMap<object, ReturnType<Ajv2020['compile']>>()

function schemaErrors(
  schema: ConfigurationSchema,
  tree: ParameterTree
): ErrorObject[] {
  if (typeof schema === 'boolean')
    return schema
      ? []
      : [
          {
            instancePath: '',
            schemaPath: '',
            keyword: 'false schema',
            params: {},
            message: 'is disallowed',
          },
        ]
  let validate = validators.get(schema)
  if (!validate) {
    validate = validator().compile(schema)
    validators.set(schema, validate)
  }
  return validate(tree) ? [] : (validate.errors ?? [])
}

function errorPath(error: ErrorObject): string[] {
  const path = error.instancePath
    .split('/')
    .slice(1)
    .map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'))
  const key =
    error.params.missingProperty ??
    error.params.additionalProperty ??
    error.params.unevaluatedProperty ??
    error.params.propertyName ??
    error.propertyName
  if (typeof key === 'string') path.push(key)
  return path
}

export function assertConfiguration(
  tree: ParameterTree,
  schema?: ConfigurationSchema
) {
  const errors = !validateTree(tree)
    ? (validateTree.errors ?? [])
    : schema === undefined
      ? []
      : schemaErrors(schema, tree)
  if (errors.length)
    throw new Error(
      errors
        .map(
          (error) =>
            `${errorPath(error).join(' / ') || 'Configuration'}: ${error.message}`
        )
        .join('\n')
    )
}

/** Validate an insertion against the full schema. New sections can be filled in the draft. */
export function allowsConfigurationEntry(
  schema: ConfigurationSchema,
  tree: ParameterTree,
  parentPath: string[],
  key: string,
  entry: ParameterNode,
  draft = false
): boolean {
  const candidate = structuredClone(tree)
  const parent = parameterTreeAtPath(candidate, parentPath)
  if (!parent || key in parent) return false
  parent[key] = entry
  const path = [...parentPath, key]
  return preservesConfiguration(schema, tree, candidate, (error, field) => {
    if (!path.every((part, index) => field[index] === part)) return false
    if (isParameterTree(entry) && error.keyword === 'required') return true
    if (!draft || field.length <= path.length || field.at(-1) !== 'value')
      return false
    const owner = parameterTreeAtPath(candidate, field.slice(0, -2))
    return (
      isParameterLeaf(owner?.[field[field.length - 2]]) &&
      ['pattern', 'format', 'minLength', 'maxLength', 'enum', 'const'].includes(
        error.keyword
      )
    )
  })
}

export function preservesConfiguration(
  schema: ConfigurationSchema,
  tree: ParameterTree,
  candidate: ParameterTree,
  accepts: (error: ErrorObject, path: string[]) => boolean = () => false
): boolean {
  if (!validateTree(candidate)) return false
  const existing = new Set(
    schemaErrors(schema, tree).map((error) =>
      JSON.stringify([error.keyword, errorPath(error), error.schemaPath])
    )
  )
  return schemaErrors(schema, candidate).every((error) => {
    const field = errorPath(error)
    if (existing.has(JSON.stringify([error.keyword, field, error.schemaPath])))
      return true
    return accepts(error, field)
  })
}

type SchemaObject = Exclude<ConfigurationSchema, boolean>
const isSchema = (value: unknown): value is ConfigurationSchema =>
  typeof value === 'boolean' ||
  (typeof value === 'object' && value !== null && !Array.isArray(value))
const schemaMap = (value: unknown): Record<string, ConfigurationSchema> =>
  value && typeof value === 'object'
    ? Object.fromEntries(
        Object.entries(value).filter(([, schema]) => isSchema(schema))
      )
    : {}

function localReference(
  root: ConfigurationSchema,
  ref: string
): ConfigurationSchema | undefined {
  if (ref === '#') return root
  const [id, fragment] = ref.split('#')
  const rootId =
    typeof root === 'object' && typeof root.$id === 'string'
      ? root.$id
      : undefined
  const resolvedId =
    id && rootId && URL.canParse(id, rootId) ? new URL(id, rootId).href : id
  if (id && resolvedId !== parameterTreeSchema.$id) return
  let target: unknown = id ? parameterTreeSchema : root
  if (!fragment) return isSchema(target) ? target : undefined
  if (!fragment.startsWith('/')) return
  for (const part of fragment.slice(1).split('/')) {
    const key = decodeURIComponent(part)
      .replaceAll('~1', '/')
      .replaceAll('~0', '~')
    if (!target || typeof target !== 'object' || !Object.hasOwn(target, key))
      return
    target = (target as Record<string, unknown>)[key]
  }
  return isSchema(target) ? target : undefined
}

function rules(
  root: ConfigurationSchema,
  schema: ConfigurationSchema,
  seen = new Set<ConfigurationSchema>(),
  branches = false
): SchemaObject[] {
  if (typeof schema === 'boolean' || seen.has(schema)) return []
  seen.add(schema)
  const ref =
    typeof schema.$ref === 'string'
      ? localReference(root, schema.$ref)
      : undefined
  const nested = [
    ref,
    ...['allOf', ...(branches ? ['anyOf', 'oneOf'] : [])].flatMap((key) =>
      Array.isArray(schema[key]) ? schema[key] : []
    ),
    ...(branches ? [schema.then, schema.else] : []),
  ].filter(isSchema)
  return [
    schema,
    ...nested.flatMap((rule) => rules(root, rule, seen, branches)),
  ]
}

export type ConfigurationEntryRule = {
  name?: string
  pattern?: string
  schema: ConfigurationSchema
}

function children(
  root: ConfigurationSchema,
  schema: ConfigurationSchema
): ConfigurationEntryRule[] {
  if (schema === false) return []
  const objects = rules(root, schema, new Set(), true)
  const entries: ConfigurationEntryRule[] = objects
    .flatMap<ConfigurationEntryRule>((rule) => [
      ...Object.entries(schemaMap(rule.properties)).map(([name, schema]) => ({
        name,
        schema,
      })),
      ...Object.entries(schemaMap(rule.patternProperties)).map(
        ([pattern, schema]) => ({ pattern, schema })
      ),
    ])
    .filter(({ name, schema }) => name !== '__extra' && schema !== false)
  const extra = objects.find((rule) =>
    Object.hasOwn(rule, 'additionalProperties')
  )?.additionalProperties
  if (extra !== false) entries.push({ schema: isSchema(extra) ? extra : true })
  return entries
}

export function configurationEntryRules(
  root: ConfigurationSchema,
  path: string[]
) {
  let schemas = [root]
  for (const segment of path) {
    schemas = schemas.flatMap((schema) => {
      const entries = children(root, schema)
      const matching = entries.filter(
        (entry) =>
          entry.name === segment ||
          (entry.pattern && new RegExp(entry.pattern, 'u').test(segment))
      )
      return (
        matching.length
          ? matching
          : entries.filter((entry) => !entry.name && !entry.pattern)
      ).map(({ schema }) => schema)
    })
  }
  return schemas.flatMap((schema) => children(root, schema))
}

/** Fields useful for seeding an entry while leaving full validation to Ajv. */
export function configurationEntryHints(
  root: ConfigurationSchema,
  schema: ConfigurationSchema
) {
  // Apply local constraints after inherited hints so a generic reference
  // does not replace a field's enum or default.
  const constraints = rules(root, schema).reverse()
  const fields = Object.assign(
    {},
    ...constraints.map((rule) => schemaMap(rule.properties))
  ) as Record<string, ConfigurationSchema>
  const required = new Set(
    constraints.flatMap((rule) =>
      Array.isArray(rule.required) ? rule.required : []
    )
  )
  const leaf = Object.hasOwn(fields, 'value') || required.has('value')
  const hint = Object.assign({}, ...constraints) as SchemaObject
  const value = typeof fields.value === 'object' ? fields.value : {}
  const editor =
    typeof fields.editor === 'object' ? schemaMap(fields.editor.properties) : {}
  const kind = typeof editor.kind === 'object' ? editor.kind.const : undefined
  return { leaf, fields, hint, value, kind, required }
}

export function configurationSettingType(
  root: ConfigurationSchema,
  schema: ConfigurationSchema
) {
  const { fields, kind, value } = configurationEntryHints(root, schema)
  const pattern =
    typeof fields.pattern_description === 'object'
      ? fields.pattern_description.const
      : undefined
  if (pattern === '[Bool]' || kind === 'boolean') return 'bool'
  if (pattern === '[FileName]') return 'file'
  if (pattern === '[DirectoryName]') return 'directory'
  if (typeof pattern === 'string' && pattern.startsWith('[Integer'))
    return 'integer'
  if (typeof pattern === 'string' && pattern.startsWith('[Double'))
    return 'double'
  if (kind === 'integer') return 'integer'
  if (kind === 'number') return 'double'
  if (kind === 'multiline') return 'multiline'
  if (kind === 'text') return 'text'
  if (kind === 'selection' || Array.isArray(value.enum))
    return Array.isArray(value.enum) &&
      value.enum.length === 2 &&
      value.enum.includes('true') &&
      value.enum.includes('false') &&
      kind !== 'selection'
      ? 'bool'
      : 'selection'
}

export function configurationEntryAlternatives(
  root: ConfigurationSchema,
  schema: ConfigurationSchema
): ConfigurationSchema[] {
  if (configurationEntryHints(root, schema).leaf) return [schema]
  for (const rule of rules(root, schema)) {
    const alternatives = rule.anyOf ?? rule.oneOf
    if (Array.isArray(alternatives))
      return alternatives
        .filter((alternative) => isSchema(alternative) && alternative !== false)
        .map((alternative) => ({ allOf: [schema, alternative] }))
  }
  return [schema]
}

export function seedConfigurationSection(
  root: ConfigurationSchema,
  schema: ConfigurationSchema,
  leaf: (schema: ConfigurationSchema) => ParameterLeaf,
  seen = new Set<ConfigurationSchema>()
): ParameterTree {
  if (seen.has(schema)) return {}
  const { fields, hint, required } = configurationEntryHints(root, schema)
  const section = isParameterTree(hint.default)
    ? structuredClone(hint.default)
    : {}
  const ancestors = new Set(seen).add(schema)
  for (const key of required) {
    if (typeof key !== 'string' || Object.hasOwn(section, key)) continue
    const child = fields[key]
    if (key === '__extra' || child === false) continue
    const entry =
      child !== undefined && !configurationEntryHints(root, child).leaf
        ? seedConfigurationSection(root, child, leaf, ancestors)
        : leaf(child ?? true)
    Object.defineProperty(section, key, {
      value: entry,
      writable: true,
      configurable: true,
      enumerable: true,
    })
  }
  return section
}

export function configurationLeafDefaults(
  root: ConfigurationSchema,
  schema: ConfigurationSchema,
  leaf: ParameterLeaf
): ParameterLeaf {
  const { fields, hint } = configurationEntryHints(root, schema)
  const result = isParameterLeaf(hint.default)
    ? structuredClone(hint.default)
    : hint.additionalProperties === false
      ? (Object.fromEntries(
          Object.entries(leaf).filter(([field]) => Object.hasOwn(fields, field))
        ) as ParameterLeaf)
      : { ...leaf }
  for (const [field, constraints] of Object.entries(fields))
    if (
      typeof constraints === 'object' &&
      (Object.hasOwn(constraints, 'const') ||
        Object.hasOwn(constraints, 'default'))
    )
      Object.assign(result, {
        [field]: constraints.const ?? constraints.default,
      })
  return result
}
