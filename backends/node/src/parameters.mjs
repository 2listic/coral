import { inputPath } from './bindings.mjs'
import {
  at,
  clean,
  compile,
  editors,
  encode,
  entries,
  fail,
  isLeaf,
  jsonText,
  leaf,
  map,
  object,
  pick,
  validator,
} from './core.mjs'
import { get } from './machine.mjs'
import { checkValues } from './values.mjs'
import Ajv from 'ajv/dist/2020.js'
import YAML from 'yaml'
const invalid = (msg) => fail('invalid_parameters', msg)
export function parsePrm(text) {
  const stack = [Object.create(null)]
  for (const line of text
    .split(/\r?\n/)
    .map((s) => s.split('#')[0].trim())
    .filter(Boolean)) {
    const tree = stack.at(-1)
    if (line.startsWith('subsection '))
      stack.push((tree[line.slice(11).trim()] ??= Object.create(null)))
    else if (line === 'end' && stack.length > 1) stack.pop()
    else if (line.startsWith('set ') && line.includes('='))
      tree[line.slice(4, line.indexOf('=')).trim()] = leaf(
        line.slice(line.indexOf('=') + 1).trim()
      )
    else invalid('Unsupported PRM line ' + line)
  }
  if (stack.length !== 1) invalid('Unterminated PRM subsection')
  return stack[0]
}

export function parameterText(tree, name) {
  if (name.endsWith('.json')) return encode(clean(tree))
  function lines(section, indent = '') {
    return entries(section).flatMap(([k, item]) => {
      if (/[\r\n#=]/.test(k)) invalid('Invalid PRM entry name ' + k)
      if (!isLeaf(item))
        return [
          indent + 'subsection ' + k,
          ...lines(item, indent + '  '),
          indent + 'end',
        ]
      if (/[\r\n#]/.test(item.value)) invalid('Invalid PRM value for ' + k)
      return [indent + 'set ' + k + ' = ' + item.value]
    })
  }
  return lines(clean(tree)).join('\n') + '\n'
}

export function parseTemplate(name, text) {
  try {
    if (name.endsWith('.prm')) return { tree: parsePrm(text) }
    const json = name.endsWith('.json')
    if (!json && !/\.ya?ml$/.test(name))
      invalid('Expected a PRM, JSON or YAML template')
    const data = json ? JSON.parse(text) : YAML.parse(text)
    if (!object(data)) invalid('Expected a mapping at the root of the template')
    if (json && validator('parameters')(data)) return { tree: data }
    return { tree: compile(data), shape: data }
  } catch (e) {
    invalid(name + ': ' + e.message)
  }
}

const draft = 'https://json-schema.org/draft/2020-12/schema'
export function parseSchema(text) {
  try {
    const schema = JSON.parse(text)
    if (
      !object(schema) ||
      (schema.type && schema.type !== 'object') ||
      (schema.$schema && schema.$schema.replace(/#$/, '') !== draft)
    )
      invalid('Expected an object schema in JSON Schema Draft 2020-12')
    const engine = new Ajv({ strict: false, validateFormats: false })
    const validate = engine.compile(schema)
    return { schema, validate }
  } catch (e) {
    invalid(e.message)
  }
}

function project(
  root,
  preview,
  schema = root,
  defaults = {},
  ancestors = new Set()
) {
  const tree = Object.create(null),
    shape = Object.create(null)
  const supplied = { ...schema.default, ...defaults }
  for (const [key, field] of entries(schema.properties)) {
    if (field === false) continue
    if (key === '__extra') invalid('The parameter name __extra is reserved')
    let spec = field
    const seen = new Set(ancestors)
    while (spec.$ref && !seen.has(spec.$ref)) {
      seen.add(spec.$ref)
      const target = at(
        root,
        spec.$ref
          .split('/')
          .slice(1)
          .map((s) => s.replaceAll('~1', '/').replaceAll('~0', '~'))
      )
      if (!target) invalid('Unresolved JSON Schema reference ' + spec.$ref)
      const rest = { ...spec }
      delete rest.$ref
      spec = { ...target, ...rest }
    }
    if (spec.type === 'object' || spec.properties) {
      const branch = project(root, preview, spec, supplied[key], seen)
      shape[key] = branch.shape
      if (
        entries(branch.tree).length ||
        preview ||
        Object.hasOwn(supplied, key) ||
        spec.default
      )
        tree[key] = branch.tree
      continue
    }
    const value = Object.hasOwn(supplied, key) ? supplied[key] : spec.default
    if (typeof spec.type === 'string')
      shape[key] = {
        string: '',
        integer: 0,
        number: 0.1,
        boolean: false,
        array: [],
        null: null,
      }[spec.type]
    else if (value !== undefined) shape[key] = value
    if (!preview && value === undefined) continue
    const arg = leaf(
      value === undefined
        ? ''
        : typeof value === 'string'
          ? value
          : jsonText(value),
      undefined,
      spec.description ?? ''
    )
    if (spec.enum?.length && spec.enum.every((v) => v && typeof v === 'string'))
      arg.editor = { kind: 'selection', choices: spec.enum }
    else if (['number', 'integer', 'boolean'].includes(spec.type))
      arg.editor = { kind: spec.type, ...pick(spec, ['minimum', 'maximum']) }
    tree[key] = arg
  }
  for (const [key, value] of entries(supplied))
    if (!Object.hasOwn(tree, key)) {
      tree[key] = compile(value)
      shape[key] = value
    }
  return { tree, shape }
}

export function overlay(tree, changes) {
  const result = { ...tree }
  for (const [key, arg] of entries(changes)) {
    if (key === '__extra') continue
    const prev = at(tree, [key])
    const value =
      isLeaf(prev) && isLeaf(arg)
        ? { ...prev, value: arg.value }
        : isLeaf(arg) || isLeaf(prev)
          ? arg
          : overlay(prev ?? {}, arg)
    Object.defineProperty(result, key, {
      value,
      enumerable: true,
      configurable: true,
      writable: true,
    })
  }
  return result
}

function combine(template, schema, preview) {
  if (!schema) return template
  const projected = project(schema, preview)
  return {
    tree: overlay(projected.tree, template.tree),
    shape: { ...template.shape, ...projected.shape },
  }
}

function treeSchema(tree, shape = {}, open = false) {
  function section(items, samples) {
    const properties = map(clean(items), (v, k) => {
      const sample = samples?.[k]
      if (!isLeaf(v)) return section(v, sample)
      const value = { type: 'string' }
      if (v.editor?.choices) value.enum = v.editor.choices
      if (v.editor?.kind === 'boolean') value.enum = ['true', 'false']
      if (v.editor?.kind === 'integer') value.pattern = '^[+-]?[0-9]+$'
      if (v.editor?.kind === 'number')
        value.pattern =
          '^[+-]?(?:[0-9]+\\.?[0-9]*|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?$'
      if (Number.isInteger(sample)) value.pattern = '^-?(?:0|[1-9][0-9]*)$'
      if (Array.isArray(sample))
        Object.assign(value, {
          pattern: '^\\s*\\[[\\s\\S]*\\]\\s*$',
          contentMediaType: 'application/json',
          contentSchema: { type: 'array' },
        })
      if (sample === null) value.pattern = '^\\s*null\\s*$'
      return {
        type: 'object',
        properties: { value: open ? { anyOf: [value, { const: '' }] } : value },
        required: ['value'],
      }
    })
    return {
      type: 'object',
      required: open ? [] : Object.keys(properties),
      properties: { ...properties, __extra: { type: 'boolean' } },
      additionalProperties: open,
    }
  }
  return {
    $schema: draft,
    type: 'object',
    required: ['parameters'],
    properties: { parameters: section(tree, shape) },
  }
}

/** Merge the template and optional JSON Schema into an editor tree without materializing a run. */
export function preview(template, schema, constrained) {
  const merged = combine(template, schema, true),
    parameters = editors(merged.tree)
  const result = { inherited_configuration: { parameters } }
  if (constrained || schema)
    result.configuration_schema = treeSchema(
      parameters,
      merged.shape,
      Boolean(schema)
    )
  return result
}

function plain(tree, shape = {}) {
  return map(clean(tree), (arg, key) => {
    if (!isLeaf(arg)) return plain(arg, shape[key])
    const sample = Object.hasOwn(shape, key)
      ? shape[key]
      : ({ '[Bool]': false, '[Integer]': 0, '[Double]': 0.1 }[arg.pattern] ??
        '')
    if (typeof sample === 'string') return arg.value
    try {
      const v = JSON.parse(arg.value)
      if (
        typeof sample === typeof v &&
        Array.isArray(v) === Array.isArray(sample) &&
        (sample === null) === (v === null) &&
        (!Number.isInteger(sample) || Number.isInteger(v))
      )
        return v
    } catch {
      /* Report the expected type below. */
    }
    invalid(key + ': expected a ' + typeof sample + ' value')
  })
}

export function checkOutput(name) {
  if (name?.endsWith('.prm'))
    invalid('A JSON Schema requires a JSON or YAML output')
}

export async function render(s, id) {
  const t = s.target,
    name = t.parameter_file
  function source(port) {
    const b = s.inputs[s.file_arguments[port]]
    return b && inputPath(b, id, t)
  }
  const path = t.parameter_template || source('template'),
    schemaFile = t.parameter_schema || source('schema')
  const template = path
    ? parseTemplate(path, (await get(t, path)).toString())
    : { tree: {} }
  if (schemaFile) checkOutput(name)
  const schema =
    schemaFile && parseSchema((await get(t, schemaFile)).toString())
  const base = combine(template, schema?.schema, false)
  const tree = overlay(base.tree, s.choices.parameters)
  if (!schema && path) {
    const validate = new Ajv({ strict: false }).compile(
      treeSchema(editors(base.tree), base.shape)
    )
    if (!validate({ parameters: tree })) {
      const err = validate.errors[0]
      invalid(
        err.instancePath.slice(1).replaceAll('/', ' / ') +
          (err.params.additionalProperty
            ? ' / ' +
              err.params.additionalProperty +
              ': parameter is absent from the current template'
            : ': value or section is incompatible with the current template')
      )
    }
  }
  if (!schema) checkValues(editors(tree), s.qid)
  if (name.endsWith('.prm') || (name.endsWith('.json') && !base.shape))
    return { [name]: parameterText(tree, name) }
  const data = plain(tree, base.shape)
  if (schema && !schema.validate(data)) {
    const e = schema.validate.errors[0]
    invalid(e.instancePath + ': ' + e.message)
  }
  return {
    [name]: name.endsWith('.json') ? encode(data) : YAML.stringify(data),
  }
}
