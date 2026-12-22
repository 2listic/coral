import Ajv2020, { type ErrorObject } from 'ajv/dist/2020.js'
import parameterTreeSchema from '../../../schemas/parameters.schema.json'
import {
  configurationKeyKeyword,
  keysOf,
  sectionKeys,
} from '../../../protocol/configurationKeys'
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

/** A validation failure with the schema's optional documentation link. */
export class ConfigurationValidationError extends Error {
  constructor(
    message: string,
    readonly documentationUrl?: string
  ) {
    super(message)
  }
}

/** One schema failure of a configuration, placed at the entry it concerns. */
export type ConfigurationProblem = {
  /** The entry's path: a leaf whose value fails, a section, or an entry still missing. */
  path: string[]
  /** What the entry must be: the failing rule's own description when it has one. */
  message: string
}

export type ConfigurationEntryRule = {
  name?: string
  pattern?: string
  schema: ConfigurationSchema
}

/** The help a configuration editor shows for one entry. */
export type ConfigurationFieldHelp = {
  /** Its display name, such as "Host" for an entry of Hosts. */
  title?: string
  /** What the entry is for. */
  description?: string
  /** The form its value takes: the `description` of its `value`. */
  form?: string
  /** Its allowed values: an `x-coral-keys-of` section's names, else the `enum` of its `value`. */
  choices?: string[]
  /** The first of its `value`'s `examples`. */
  example?: string
}

/**
 * Checks a configuration against the tree format and its schema.
 *
 * @param tree - The configuration to check.
 * @param schema - The configuration schema; without it only the tree format is checked.
 * @returns Nothing; it returns only when the configuration is valid.
 * @throws {ConfigurationValidationError} Listing every problem, each with its
 *   entry's description, and the first documentation link the rules give.
 */
export function assertConfiguration(
  tree: ParameterTree,
  schema?: ConfigurationSchema
) {
  const problems = treeProblems(tree, schema)
  if (problems.length) throw validationError(problems)
}

/**
 * Lists every failure of a configuration, each at the entry it concerns, so an
 * editor can show it beside that entry.
 *
 * @param tree - The configuration, unsaved edits included.
 * @param schema - The configuration schema; without it only the tree format is checked.
 * @returns The problems, once per entry and message; empty when the tree is valid.
 */
export function configurationProblems(
  tree: ParameterTree,
  schema?: ConfigurationSchema
): ConfigurationProblem[] {
  const seen = new Set<string>()
  return treeProblems(tree, schema).flatMap(({ path, message }) => {
    const key = JSON.stringify([path, message])
    if (seen.has(key)) return []
    seen.add(key)
    return [{ path, message }]
  })
}

/**
 * Lists the empty leaves that still need a value: the rules in force require
 * them, conditional branches included, and their empty value fails the schema.
 *
 * @param schema - The configuration schema.
 * @param tree - The configuration, unsaved edits included.
 * @returns The paths of those leaves; empty when the tree breaks the tree format.
 */
export function configurationRequiredBlanks(
  schema: ConfigurationSchema,
  tree: ParameterTree
): string[][] {
  if (!validateTree(tree)) return []
  const failingValues = new Set(
    schemaErrors(schema, tree).map((error) => JSON.stringify(errorPath(error)))
  )
  return emptyLeafPaths(tree).filter((path) => {
    if (!failingValues.has(JSON.stringify([...path, 'value']))) return false
    // Required by the rules in force: without the leaf, the tree misses it.
    const candidate = structuredClone(tree)
    delete parameterTreeAtPath(candidate, path.slice(0, -1))?.[path.at(-1)!]
    return schemaErrors(schema, candidate).some(
      (error) =>
        error.keyword === 'required' &&
        JSON.stringify(errorPath(error)) === JSON.stringify(path)
    )
  })
}

/**
 * Check whether the editor can insert an entry.
 * @param schema The configuration schema.
 * @param tree The original configuration.
 * @param parentPath The path of the containing section.
 * @param key The key to insert.
 * @param entry The proposed entry.
 * @param draft Whether to allow unfinished settings within a new section.
 * @returns Whether inserting the entry introduces no schema failures.
 */
export function allowsConfigurationEntry(
  schema: ConfigurationSchema,
  tree: ParameterTree,
  parentPath: string[],
  key: string,
  entry: ParameterNode,
  draft = false
): boolean {
  return (
    configurationEntryErrors(schema, tree, parentPath, key, entry, draft)
      ?.errors.length === 0
  )
}

/**
 * Explain new schema failures introduced by a proposed entry.
 * @param schema The configuration schema.
 * @param tree The original configuration.
 * @param parentPath The path of the containing section.
 * @param key The key to insert.
 * @param entry The proposed entry.
 * @param draft Whether to allow unfinished settings within a new section.
 * @param entrySchema The rule selected in the editor, when known.
 * @returns A validation error with contextual field guidance, when rejected.
 */
export function configurationEntryIssue(
  schema: ConfigurationSchema,
  tree: ParameterTree,
  parentPath: string[],
  key: string,
  entry: ParameterNode,
  draft = false,
  entrySchema?: ConfigurationSchema
): ConfigurationValidationError | undefined {
  const result = configurationEntryErrors(
    schema,
    tree,
    parentPath,
    key,
    entry,
    draft
  )
  if (result?.errors.length)
    return validationError(
      describeProblems(schema, result.errors, result.candidate, entrySchema)
    )
}

/**
 * Checks that an edit adds no schema failure: failures the original already
 * had are ignored, so an edit can go on while other entries are unfinished.
 *
 * @param schema - The configuration schema.
 * @param tree - The configuration before the edit.
 * @param candidate - The configuration after the edit.
 * @param accepts - Lets a new failure through, given the failure and its entry's path.
 * @returns Whether the candidate has no new failure that `accepts` rejects.
 */
export function preservesConfiguration(
  schema: ConfigurationSchema,
  tree: ParameterTree,
  candidate: ParameterTree,
  accepts: (error: ErrorObject, path: string[]) => boolean = () => false
): boolean {
  return newConfigurationErrors(schema, tree, candidate, accepts).length === 0
}

/** Explain failures introduced by a draft edit without repeating existing issues. */
export function configurationChangeIssue(
  schema: ConfigurationSchema,
  tree: ParameterTree,
  candidate: ParameterTree
) {
  const errors = newConfigurationErrors(schema, tree, candidate, () => false)
  if (errors.length)
    return validationError(describeProblems(schema, errors, candidate))
}

/**
 * Lists the rules for the entries a section may hold, conditional and
 * alternative branches included, so an editor can offer every entry the
 * schema allows there.
 *
 * @param root - The configuration schema.
 * @param path - The section's path; each part follows the rules naming or
 *   matching it, else the rule for other keys.
 * @returns One rule per named entry, per key pattern, and one for other keys
 *   unless the schema forbids them.
 */
export function configurationEntryRules(
  root: ConfigurationSchema,
  path: string[]
) {
  let schemas = [root]
  for (const segment of path) {
    schemas = schemas.flatMap((schema) =>
      configurationKeyRules(children(root, schema), segment).map(
        (rule) => rule.schema
      )
    )
    // A conditional branch that names a section without describing it falls
    // back to `true`, which adds nothing beside the section's own schema.
    if (schemas.some((schema) => schema !== true))
      schemas = schemas.filter((schema) => schema !== true)
  }
  return schemas.flatMap((schema) => children(root, schema))
}

/**
 * Picks the rules that apply to a key among a section's rules.
 *
 * @param rules - The section's rules, from `configurationEntryRules`.
 * @param key - The entry's name.
 * @returns The rules naming the key or matching it with their pattern; when
 *   none does, the rule for other keys, if the section allows them.
 */
export function configurationKeyRules(
  rules: ConfigurationEntryRule[],
  key: string
): ConfigurationEntryRule[] {
  const matching = rules.filter(
    ({ name, pattern }) =>
      name === key || (pattern && new RegExp(pattern, 'u').test(key))
  )
  return matching.length
    ? matching
    : rules.filter(({ name, pattern }) => !name && !pattern)
}

/**
 * Joins the rules that share a name or a key pattern (a section's own and a
 * shared definition's), so an editor offers one entry with all its rules.
 *
 * @param rules - A section's rules, from `configurationEntryRules`.
 * @returns One rule per name, per key pattern and for other keys, in their
 *   first order; a rule shared by several joins their schemas with `allOf`.
 */
export function joinConfigurationEntryRules(
  rules: ConfigurationEntryRule[]
): ConfigurationEntryRule[] {
  const joined = new Map<string, ConfigurationEntryRule>()
  for (const rule of rules) {
    const id = JSON.stringify([rule.name, rule.pattern])
    const earlier = joined.get(id)
    joined.set(
      id,
      earlier
        ? { ...earlier, schema: { allOf: [earlier.schema, rule.schema] } }
        : rule
    )
  }
  return [...joined.values()]
}

/**
 * Merges an entry's rules (references and `allOf`, the most local winning)
 * into the fields an editor needs to seed it; Ajv still does the validation.
 *
 * @param root - The configuration schema.
 * @param schema - The entry's rule.
 * @returns `leaf` (whether the entry holds a `value`), `fields` (its fields'
 *   schemas by name), `hint` (the merged keywords), `value` (the `value`
 *   field's schema), `kind` (its `editor.kind`) and `required` (its required
 *   field names).
 */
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

/**
 * Lists the choices of a value that names an entry of another section
 * (`x-coral-keys-of`).
 *
 * @param root - The configuration schema.
 * @param schema - The entry's rule.
 * @param tree - The effective tree, unsaved edits included: the choices are
 *   its section's current names.
 * @returns The section's names, kept to the value's `enum` when it has one;
 *   undefined when the value names no section.
 */
export function configurationKeyChoices(
  root: ConfigurationSchema,
  schema: ConfigurationSchema,
  tree: ParameterTree
): string[] | undefined {
  const source = configurationChoiceSource(root, schema)
  if (source === undefined) return
  const { enum: choices } = configurationEntryHints(root, schema).value
  const keys = sectionKeys(tree, source)
  return Array.isArray(choices)
    ? keys.filter((key) => choices.includes(key))
    : keys
}

/**
 * Picks the editor control for an entry's value, from its choices, its
 * deal.II `pattern_description`, its `editor.kind` or its `enum`.
 *
 * @param root - The configuration schema.
 * @param schema - The entry's rule.
 * @returns `selection`, `bool`, `file`, `directory`, `integer`, `double`,
 *   `multiline` or `text`; undefined when the schema names none.
 */
export function configurationSettingType(
  root: ConfigurationSchema,
  schema: ConfigurationSchema
) {
  const { fields, kind, value } = configurationEntryHints(root, schema)
  const pattern =
    typeof fields.pattern_description === 'object'
      ? fields.pattern_description.const
      : undefined
  if (configurationChoiceSource(root, schema) !== undefined) return 'selection'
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

/**
 * Splits a section's rule into the forms it may take (`anyOf` or `oneOf`),
 * so the **+** menu can offer each one.
 *
 * @param root - The configuration schema.
 * @param schema - The entry's rule.
 * @returns One rule per form, each joined with the entry's own rule; the rule
 *   alone for a leaf or a section with a single form.
 */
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

/**
 * Builds a new section from its rule: its `default` when that is a section,
 * then every required entry still missing.
 *
 * @param root - The configuration schema.
 * @param schema - The section's rule.
 * @param leaf - Builds a required leaf from its rule.
 * @param seen - The rules already being seeded above, so a rule that contains
 *   itself ends with an empty section.
 * @returns The seeded section; subsections are seeded the same way.
 */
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

/**
 * Adds to a section the entries that the rules in force require and it lacks,
 * conditional branches included, so a choice brings the fields it needs.
 *
 * @param root - The configuration schema.
 * @param tree - The configuration, unsaved edits included; completed in place.
 * @param sectionPath - The section whose entries, at any depth, are completed.
 * @param leaf - Builds a required leaf from its rule.
 * @returns The paths of the entries added, in the order they were added.
 */
export function completeConfigurationEntries(
  root: ConfigurationSchema,
  tree: ParameterTree,
  sectionPath: string[],
  leaf: (schema: ConfigurationSchema) => ParameterLeaf
): string[][] {
  const added: string[][] = []
  // An added entry can select another branch, which requires more entries;
  // the bound stops a schema whose branches never settle.
  for (let round = 0; round < 10; round++) {
    const missing = schemaErrors(root, tree)
      .filter((error) => error.keyword === 'required')
      .map(errorPath)
      .filter(
        (path) =>
          path.length > sectionPath.length &&
          sectionPath.every((part, index) => path[index] === part)
      )
    const before = added.length
    for (const path of missing) {
      const parentPath = path.slice(0, -1)
      const key = path.at(-1)!
      const parent = parameterTreeAtPath(tree, parentPath)
      if (!parent || key === '__extra' || Object.hasOwn(parent, key)) continue
      const schemas = configurationKeyRules(
        configurationEntryRules(root, parentPath),
        key
      ).map((rule) => rule.schema)
      if (!schemas.length) continue
      const schema = schemas.length === 1 ? schemas[0] : { allOf: schemas }
      Object.defineProperty(parent, key, {
        value: configurationEntryHints(root, schema).leaf
          ? leaf(schema)
          : seedConfigurationSection(root, schema, leaf),
        writable: true,
        configurable: true,
        enumerable: true,
      })
      added.push(path)
    }
    if (added.length === before) break
  }
  return added
}

/**
 * Fits a new leaf to its rule.
 *
 * @param root - The configuration schema.
 * @param schema - The leaf's rule.
 * @param leaf - The leaf the editor built.
 * @returns The rule's `default` leaf when it has one, else the leaf without
 *   the fields the rule forbids; then every field with a `const` or `default`
 *   takes that value.
 */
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

/**
 * Collects the help a backend's configuration schema gives for one entry.
 *
 * @param root - The configuration schema the backend publishes.
 * @param path - The path of the section holding the entry.
 * @param key - The entry's name in that section.
 * @param tree - The effective tree, needed for choices that name another section's keys.
 * @returns The entry's help; empty when the schema says nothing about it.
 */
export function configurationFieldHelp(
  root: ConfigurationSchema,
  path: string[],
  key: string,
  tree?: ParameterTree
): ConfigurationFieldHelp {
  const rules = joinConfigurationEntryRules(
    configurationKeyRules(configurationEntryRules(root, path), key)
  )
  // A rule naming the key wins over a pattern that also matches it.
  const entry = rules.find(({ name }) => name === key) ?? rules[0]
  return entry === undefined
    ? {}
    : configurationSchemaHelp(root, entry.schema, tree)
}

/**
 * Collects the help a backend's configuration schema gives for the entries
 * one of its rules describes, such as a choice of the **+** menu.
 *
 * @param root - The configuration schema the backend publishes.
 * @param schema - The rule's schema, from `configurationEntryRules`.
 * @param tree - The effective tree, needed for choices that name another section's keys.
 * @returns The rule's help; empty when the schema says nothing about it.
 */
export function configurationSchemaHelp(
  root: ConfigurationSchema,
  schema: ConfigurationSchema,
  tree?: ParameterTree
): ConfigurationFieldHelp {
  const own = backendRules(root, schema)
  const values = own.flatMap((rule) => {
    const value = schemaMap(rule.properties).value
    return value === undefined ? [] : backendRules(root, value)
  })
  const enumChoices = values
    .map((rule) => rule.enum)
    .find(
      (options): options is string[] =>
        Array.isArray(options) &&
        options.every((option) => typeof option === 'string')
    )
  const keyChoices =
    tree === undefined ? undefined : configurationKeyChoices(root, schema, tree)
  const examples = values.map((rule) => rule.examples).find(Array.isArray)
  return {
    title: firstString(own, 'title'),
    description: firstString(own, 'description'),
    form: firstString(values, 'description'),
    choices: keyChoices ?? enumChoices,
    example: examples?.find((example) => typeof example === 'string'),
  }
}

// ── Private helpers ──

const validateTree = validator().getSchema(parameterTreeSchema.$id)!
const validators = new WeakMap<object, ReturnType<Ajv2020['compile']>>()

// Every schema object of the shared ParameterTree schema: its descriptions
// explain the tree format ("Current string value sent to the backend."), not
// the backend's entries, so help never quotes them.
const parameterTreeSchemas = new WeakSet<object>()
collectSchemaObjects(parameterTreeSchema, parameterTreeSchemas)

// Failures of a value: the failing rule describes the value's form.
const valueKeywords = new Set([
  'pattern',
  'format',
  'minLength',
  'maxLength',
  'enum',
  'const',
  'type',
])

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

type DescribedProblem = ConfigurationProblem & {
  /** Where the failure lies, as the joined message names it, e.g. `binary / value`. */
  location: string
  /** What the entry is for, added to the joined message, which has no field help beside it. */
  description?: string
  documentationUrl?: string
}

function validator() {
  // verbose: each failure carries its rule (`parentSchema`), whose description words the problem.
  return new Ajv2020({ strict: false, allErrors: true, verbose: true })
    .addKeyword(configurationKeyKeyword)
    .addSchema(parameterTreeSchema)
}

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

/** The tree format is checked first: the schema's rules assume it. */
function treeProblems(
  tree: ParameterTree,
  schema?: ConfigurationSchema
): DescribedProblem[] {
  if (!validateTree(tree))
    return describeProblems(
      parameterTreeSchema,
      validateTree.errors ?? [],
      tree
    )
  if (schema === undefined) return []
  return describeProblems(schema, schemaErrors(schema, tree), tree)
}

function describeProblems(
  root: ConfigurationSchema,
  errors: ErrorObject[],
  tree: ParameterTree,
  entrySchema?: ConfigurationSchema
): DescribedProblem[] {
  // Ajv reports both the failing rule and its conditional or property-name wrapper.
  return errors
    .filter(({ keyword }) => keyword !== 'if' && keyword !== 'propertyNames')
    .map((error) => {
      const path = errorPath(error)
      // The rule that failed (Ajv's verbose mode); the shared tree format's
      // rules describe the file format, not the backend's entries.
      const rule =
        isSchema(error.parentSchema) &&
        typeof error.parentSchema === 'object' &&
        !parameterTreeSchemas.has(error.parentSchema)
          ? error.parentSchema
          : undefined
      const owner =
        path.length < 2
          ? undefined
          : parameterTreeAtPath(tree, path.slice(0, -2))?.[
              path[path.length - 2]
            ]
      const fieldPath = isParameterLeaf(owner) ? path.slice(0, -1) : path
      const key = fieldPath.at(-1)
      const fields =
        key === undefined
          ? []
          : configurationKeyRules(
              configurationEntryRules(root, fieldPath.slice(0, -1)),
              key
            )
      const entryRules = [entrySchema, ...fields.map(({ schema }) => schema)]
        .filter(isSchema)
        .flatMap((schema) => backendRules(root, schema))
      const details = [...(rule ? [rule] : []), ...entryRules]
      const node =
        key === undefined
          ? undefined
          : parameterTreeAtPath(tree, fieldPath.slice(0, -1))?.[key]
      const description =
        firstString(entryRules, 'description') ??
        (isParameterLeaf(node) && node.documentation
          ? node.documentation
          : undefined)
      const form = valueKeywords.has(error.keyword)
        ? firstString(rule ? [rule] : [], 'description')
        : undefined
      return {
        path: fieldPath,
        location: path.join(' / ') || 'Configuration',
        message: form ?? plainMessage(error),
        description,
        documentationUrl: details.map(documentationUrl).find(Boolean),
      }
    })
}

function validationError(
  problems: DescribedProblem[]
): ConfigurationValidationError {
  return new ConfigurationValidationError(
    [
      ...new Set(
        problems.map(
          ({ location, message, description }) =>
            `${location}: ${sentences([message, description === message ? undefined : description])}`
        )
      ),
    ].join('\n'),
    problems.find(({ documentationUrl }) => documentationUrl)?.documentationUrl
  )
}

/** A failure in plain words, for a rule without a description of its own. */
function plainMessage(error: ErrorObject): string {
  if (error.keyword === 'enum')
    return `choose one of ${error.params.allowedValues
      .map((value: unknown) => JSON.stringify(value))
      .join(', ')}`
  if (error.keyword === 'const')
    return `enter ${JSON.stringify(error.params.allowedValue)}`
  if (error.keyword === 'required')
    return `${error.params.missingProperty} is required`
  if (error.keyword === 'additionalProperties') {
    // When section keys are defined solely by patterns, show the permitted forms.
    const parent = error.parentSchema
    if (
      parent &&
      typeof parent === 'object' &&
      !parent.propertyNames &&
      !Object.keys(parent.properties ?? {}).length
    ) {
      const patterns = Object.keys(parent.patternProperties ?? {})
      if (patterns.length) return 'the name must match ' + patterns.join(' or ')
    }
    return 'not allowed here'
  }
  return error.message ?? 'invalid'
}

/** Joins texts as sentences, each ending with its own full stop. */
function sentences(texts: (string | undefined)[]) {
  return texts
    .filter((text): text is string => !!text?.trim())
    .map((text) => (/[.!?]$/.test(text) ? text : `${text}.`))
    .join(' ')
}

function documentationUrl(schema: SchemaObject): string | undefined {
  const externalDocs = schema.externalDocs
  const urls = [
    schema.documentation_url,
    externalDocs && typeof externalDocs === 'object' && 'url' in externalDocs
      ? externalDocs.url
      : undefined,
  ]
  return urls.find(
    (url): url is string =>
      typeof url === 'string' && /^https?:\/\//i.test(url) && URL.canParse(url)
  )
}

/** Validate an insertion against the full schema. New sections can be filled in the draft. */
function configurationEntryErrors(
  schema: ConfigurationSchema,
  tree: ParameterTree,
  parentPath: string[],
  key: string,
  entry: ParameterNode,
  draft = false
) {
  const candidate = structuredClone(tree)
  const parent = parameterTreeAtPath(candidate, parentPath)
  if (!parent || key in parent) return
  parent[key] = entry
  const path = [...parentPath, key]
  const errors = newConfigurationErrors(
    schema,
    tree,
    candidate,
    (error, field) => {
      if (!path.every((part, index) => field[index] === part)) return false
      // An `if` failure only repeats its branch's failures, judged on their own.
      if (
        isParameterTree(entry) &&
        (error.keyword === 'required' || error.keyword === 'if')
      )
        return true
      if (!draft || field.length <= path.length || field.at(-1) !== 'value')
        return false
      const owner = parameterTreeAtPath(candidate, field.slice(0, -2))
      return (
        isParameterLeaf(owner?.[field[field.length - 2]]) &&
        [
          'pattern',
          'format',
          'minLength',
          'maxLength',
          'enum',
          'const',
        ].includes(error.keyword)
      )
    }
  )
  return { errors, candidate }
}

function newConfigurationErrors(
  schema: ConfigurationSchema,
  tree: ParameterTree,
  candidate: ParameterTree,
  accepts: (error: ErrorObject, path: string[]) => boolean
): ErrorObject[] {
  if (!validateTree(candidate)) return validateTree.errors ?? []
  const existing = new Set(
    schemaErrors(schema, tree).map((error) =>
      JSON.stringify([error.keyword, errorPath(error), error.schemaPath])
    )
  )
  return schemaErrors(schema, candidate).filter((error) => {
    const field = errorPath(error)
    if (existing.has(JSON.stringify([error.keyword, field, error.schemaPath])))
      return false
    return !accepts(error, field)
  })
}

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

/** The rules of a schema, most local first, without the shared tree schema's. */
function backendRules(root: ConfigurationSchema, schema: ConfigurationSchema) {
  return rules(root, schema).filter((rule) => !parameterTreeSchemas.has(rule))
}

function configurationChoiceSource(
  root: ConfigurationSchema,
  schema: ConfigurationSchema
): string[] | undefined {
  const { value } = configurationEntryHints(root, schema)
  const path = rules(root, value)
    .map((rule) => rule[keysOf])
    .find(
      (candidate) =>
        Array.isArray(candidate) &&
        candidate.every((key) => typeof key === 'string')
    )
  return Array.isArray(path) ? path : undefined
}

function emptyLeafPaths(tree: ParameterTree, path: string[] = []): string[][] {
  return Object.entries(tree).flatMap(([key, node]) =>
    key === '__extra'
      ? []
      : isParameterLeaf(node)
        ? node.value === ''
          ? [[...path, key]]
          : []
        : isParameterTree(node)
          ? emptyLeafPaths(node, [...path, key])
          : []
  )
}

function collectSchemaObjects(value: unknown, into: WeakSet<object>) {
  if (!value || typeof value !== 'object' || into.has(value)) return
  into.add(value)
  for (const child of Object.values(value)) collectSchemaObjects(child, into)
}

function firstString(schemas: SchemaObject[], keyword: string) {
  return schemas
    .map((schema) => schema[keyword])
    .find((value): value is string => typeof value === 'string')
}
