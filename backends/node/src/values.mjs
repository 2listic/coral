import {
  SELECTION,
  at,
  clean,
  editors,
  entries,
  fail,
  isLeaf,
  leaf,
  object,
  readers,
} from './core.mjs'
export const literal = (type) =>
  ['int', 'unsigned int', 'bool', 'double', 'std::string'].includes(type)
export const kind = (t) =>
  t === 'string' || t === 'selection' ? 'std::string' : t
export function scalar(text, type, qid) {
  if (kind(type) === 'std::string') return text
  if (type === 'bool' && ['true', 'false'].includes(text))
    return text === 'true'
  if (['int', 'unsigned int'].includes(type) && /^[+-]?\d{1,10}$/.test(text)) {
    const n = Number(text)
    if (
      type === 'int'
        ? n >= -2147483648 && n < 2147483648
        : n >= 0 && n < 4294967296
    )
      return n
  }
  if (
    type === 'double' &&
    /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text) &&
    Number.isFinite(+text)
  )
    return +text
  fail(
    'invalid_parameters',
    qid + ": '" + text + "' is invalid for a " + type + ' value',
    qid
  )
}

export function pointerParts(pointer, qid) {
  if (pointer === '') return []
  if (!pointer.startsWith('/') || /~(?![01])/.test(pointer))
    fail(
      'invalid_parameters',
      qid + ': expected a JSON Pointer, such as /result',
      qid
    )
  return pointer
    .slice(1)
    .split('/')
    .map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'))
}

export function jsonValue(bytes, pointer, type, choices, qid) {
  let v
  try {
    v = JSON.parse(bytes)
  } catch {
    fail('invalid_json', qid + ': cannot parse the input JSON', qid)
  }
  for (const k of pointerParts(pointer, qid)) {
    if (
      !(object(v) || (Array.isArray(v) && /^(0|[1-9]\d*)$/.test(k))) ||
      !Object.hasOwn(v, k)
    )
      fail(
        'missing_json_field',
        qid + ": JSON Pointer '" + pointer + "' does not exist",
        qid
      )
    v = v[k]
  }
  if (
    !(type === 'double'
      ? Number.isFinite(v)
      : type === 'int'
        ? Number.isInteger(v)
        : type === 'bool'
          ? typeof v === 'boolean'
          : typeof v === 'string' &&
            (type !== 'selection' || choices.includes(v)))
  )
    fail(
      'invalid_json_value',
      qid + ': JSON field ' + pointer + ' is not a valid ' + type,
      qid
    )
  return scalar(String(v), type, qid)
}

function expression(text, input, type, upstream, qid) {
  const invalid = (message) =>
    fail('invalid_parameters', qid + ': ' + message, qid)
  function operand(token) {
    if (!token.startsWith('{')) return JSON.parse(token)
    if (token === '{value}') return input
    if (!token.startsWith('{input_node1.config.'))
      invalid('Unknown expression reference ' + token)
    if (!upstream) invalid(token + ' requires a connected value input')
    const path = token.slice(20, -1).split('.')
    const arg = at(upstream, path) ?? at(upstream.parameters, path)
    if (!isLeaf(arg)) invalid('No effective configuration value for ' + token)
    const editor = editors({ arg }).arg.editor
    return scalar(
      arg.value,
      editor?.port_type ??
        { integer: 'int', number: 'double', boolean: 'bool' }[editor?.kind] ??
        'string',
      qid
    )
  }
  if (type !== 'bool') {
    if (/[{}]/.test(text.replace(/\{[^{}]+\}/g, '')))
      invalid('Malformed expression reference')
    return scalar(
      text.replace(/\{[^{}]+\}/g, (t) => String(operand(t))),
      type,
      qid
    )
  }
  const token =
    /\s*(\{[^{}]+\}|"(?:\\.|[^"\\])*"|true|false|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\s*/y
  let pos = 0,
    accepted = false
  const next = () => {
    token.lastIndex = pos
    const match = token.exec(text)
    if (!match) invalid('Use Boolean values, == comparisons and | disjunctions')
    pos = token.lastIndex
    return operand(match[1])
  }
  for (;;) {
    let term = next()
    if (text.startsWith('==', pos)) {
      pos += 2
      term = term === next()
    }
    if (typeof term !== 'boolean')
      invalid('A Boolean term must be true, false or a comparison')
    accepted ||= term
    if (pos === text.length) return accepted
    if (text[pos++] !== '|')
      invalid('Use Boolean values, == comparisons and | disjunctions')
  }
}

export function evaluate(type, choices, upstream, qid) {
  const input = scalar(choices.value.value, type, qid)
  checkValues(choices, qid)
  const result = expression(
    choices.output_value.value,
    input,
    type,
    upstream,
    qid
  )
  return { input_value: input, port_values: { result } }
}

export function merge(template, overrides, qid, open = false) {
  const result = structuredClone(template)
  for (const [key, arg] of entries(clean(overrides))) {
    if (!Object.hasOwn(result, key)) {
      if (!open)
        fail(
          'invalid_configuration',
          qid + ': unknown node configuration entry ' + key,
          qid
        )
      result[key] = arg
    } else if (isLeaf(result[key]) !== isLeaf(arg))
      fail(
        'invalid_configuration',
        qid + '.' + key + ': unexpected parameter shape',
        qid
      )
    else if (isLeaf(arg)) result[key].value = arg.value
    else
      result[key] = merge(result[key], arg, qid, open || key === 'parameters')
  }
  return result
}

export function checkValues(tree, qid, path = []) {
  for (const [key, arg] of entries(tree)) {
    if (!object(arg)) continue
    if (!isLeaf(arg)) {
      checkValues(arg, qid, [...path, key])
      continue
    }
    const { value, editor = {} } = arg
    const choices = arg.selection_options
      ? tree[arg.selection_options]?.value.split('|').map((s) => s.trim())
      : editor.choices
    const invalid = (msg) =>
      fail(
        'invalid_parameters',
        qid + ': ' + [...path, key].join(' / ') + ': ' + msg,
        qid
      )
    if (choices && !choices.includes(value))
      invalid('choose one of ' + choices.join(', '))
    if (editor.kind === 'boolean' && !['true', 'false'].includes(value))
      invalid('expected true or false')
    if (['integer', 'number'].includes(editor.kind)) {
      if (
        !(
          editor.kind === 'integer'
            ? /^[+-]?\d+$/
            : /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/
        ).test(value) ||
        !Number.isFinite(+value)
      )
        invalid('expected a finite ' + editor.kind)
      if (+value < editor.minimum || +value > editor.maximum)
        invalid('value is outside the declared bounds')
    }
  }
}

export function nodeChoices(node, definition, options) {
  const { type, qualified_id: qid } = node
  let template = definition.configuration ?? {}
  if (type === SELECTION)
    template = {
      options: leaf(definition.outputs['Selected value'].choices.join(' | ')),
      choice: leaf(definition.value),
    }
  if (readers[type] === 'selection' && !template.options)
    template = { ...template, options: leaf(JSON.stringify(options)) }
  const choices = merge(template, node.configuration ?? {}, qid)
  if (node.choices && type !== SELECTION)
    fail(
      'invalid_parameters',
      'Only a selection literal can specialize its choices',
      qid
    )
  if (literal(type) && node.value != null && !node.configuration?.value)
    choices.value.value = String(node.value)
  if (type === SELECTION) {
    const domain =
      node.choices ?? choices.options.value.split('|').map((s) => s.trim())
    choices.choice.value = node.value ?? choices.choice.value
    if (!domain.includes(choices.choice.value))
      fail('invalid_parameters', 'Selection value is outside its choices', qid)
  }
  return choices
}
