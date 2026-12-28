import { createHash, randomUUID } from 'node:crypto'
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  lstatSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import {
  dirname,
  isAbsolute,
  join,
  relative as between,
  resolve,
  sep,
} from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import schemas from '../../../schemas/validator.cjs'

export const { validator, ajv } = schemas
export const object = (x) =>
  x !== null && typeof x === 'object' && !Array.isArray(x)
export const entries = (x) => Object.entries(x ?? {})
export const map = (x, fn) =>
  Object.fromEntries(entries(x).map(([k, v]) => [k, fn(v, k)]))
export const pick = (x, keys) =>
  Object.fromEntries(
    keys.filter((k) => Object.hasOwn(x, k)).map((k) => [k, x[k]])
  )
export const at = (x, path) =>
  path.reduce(
    (v, k) => (object(v) && Object.hasOwn(v, k) ? v[k] : undefined),
    x
  )
export const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
export const encode = (x) => JSON.stringify(x, null, 2) + '\n'
export function atomic(file, data) {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = file + '.' + randomUUID()
  try {
    writeFileSync(tmp, data, { flag: 'wx', mode: 0o600 })
    renameSync(tmp, file)
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp)
  }
}

export const write = (file, data) => atomic(file, encode(data))
export function inside(root, path) {
  const rel = between(resolve(root), resolve(path))
  return rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel)
}

export function regular(root, path) {
  try {
    return (
      lstatSync(path).isFile() && inside(realpathSync(root), realpathSync(path))
    )
  } catch {
    return false
  }
}

export function localFiles(root) {
  if (!existsSync(root)) return []
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => between(root, join(e.parentPath, e.name)))
    .sort()
}

export function alive(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}

// Serialize small read/modify/write transactions across independent CLI invocations.
export async function locked(file, action) {
  const lock = file + '.node-lock'
  mkdirSync(dirname(lock), { recursive: true })
  const deadline = Date.now() + 90000
  for (;;) {
    try {
      const fd = openSync(lock, 'wx', 0o600)
      try {
        writeFileSync(fd, String(process.pid))
      } finally {
        closeSync(fd)
      }
      break
    } catch (e) {
      if (e.code !== 'EEXIST' || Date.now() > deadline) throw e
      try {
        if (
          Date.now() - statSync(lock).mtimeMs > 1000 &&
          !alive(Number(readFileSync(lock, 'utf8')))
        )
          unlinkSync(lock)
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
      await delay(20)
    }
  }
  try {
    return await action()
  } finally {
    unlinkSync(lock)
  }
}

export function order(keys, parents) {
  const done = new Set(),
    pending = new Set()
  function visit(key) {
    if (done.has(key)) return
    if (pending.has(key))
      fail('cyclic_network', 'The graph contains a cycle', key)
    pending.add(key)
    for (const p of parents[key] ?? []) visit(p)
    pending.delete(key)
    done.add(key)
  }
  keys.forEach(visit)
  return [...done]
}

export const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
// RFC 8785 sorts keys by UTF-16, including keys which JS treats as array indices.
export function canonical(x) {
  if (Array.isArray(x)) return '[' + x.map(canonical).join(',') + ']'
  if (object(x))
    return (
      '{' +
      Object.keys(x)
        .filter((k) => x[k] !== undefined)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(x[k]))
        .join(',') +
      '}'
    )
  if (
    (typeof x === 'number' && !Number.isFinite(x)) ||
    (typeof x === 'string' && !x.isWellFormed())
  )
    fail('invalid_input', 'Invalid JSON scalar')
  return JSON.stringify(x)
}

export const digest = (x) => 'sha256:' + sha(canonical(x))
export function fail(code, message, qualified_id, details) {
  throw Object.assign(new Error(message), {
    diagnostic: {
      code,
      message,
      ...(qualified_id != null ? { qualified_id } : {}),
      ...details,
    },
  })
}

export function diagnostic(error, code = 'invalid_input') {
  if (error.diagnostic) return error.diagnostic
  if (error instanceof TypeError || error instanceof ReferenceError)
    console.error(error.stack)
  return { code, message: error.message || String(error) }
}

export function check(name, value, code) {
  const [schema, fragment] = name.split('#')
  const validate = validator(schema, fragment ? '#' + fragment : '')
  if (!validate(value)) fail(code, ajv.errorsText(validate.errors))
}

export const leaf = (value, pattern = '[Anything]', documentation = '') => ({
  value,
  default_value: value,
  pattern,
  pattern_description: pattern,
  documentation,
})
export const isLeaf = (x) => typeof x?.value === 'string'
export const clean = (x) =>
  object(x)
    ? Object.fromEntries(
        entries(x)
          .filter(([k]) => k !== '__extra')
          .map(([k, v]) => [k, clean(v)])
      )
    : x
export const values = (x) =>
  isLeaf(x) ? x.value : map(clean(x), (v) => values(v))
export function jsonText(x) {
  if (Array.isArray(x)) return '[' + x.map(jsonText).join(', ') + ']'
  if (object(x))
    return (
      '{' +
      entries(x)
        .map(([k, v]) => JSON.stringify(k) + ': ' + jsonText(v))
        .join(', ') +
      '}'
    )
  return JSON.stringify(x)
}

export function compile(x, path = []) {
  if (path[0] === 'Executables' && path.length === 3 && path[2] === 'argv') {
    if (!Array.isArray(x) || x.some((a) => typeof a !== 'string' && !object(a)))
      fail(
        'invalid_configuration',
        path.join('.') +
          ' must be an array of strings or argument specifications'
      )
    return map(x, (a, i) => compile(a, [...path, i]))
  }
  if (object(x))
    return isLeaf(x) && 'documentation' in x && 'default_value' in x
      ? x
      : map(x, (v, k) => compile(v, [...path, k]))
  return leaf(
    typeof x === 'string' ? x : jsonText(x),
    typeof x === 'boolean'
      ? '[Bool]'
      : typeof x === 'number'
        ? Number.isInteger(x)
          ? '[Integer]'
          : '[Double]'
        : undefined
  )
}

export function editors(tree) {
  return map(tree, (row) => {
    if (!object(row)) return row
    if (!isLeaf(row)) return editors(row)
    if (row.editor || row.selection_options) return row
    const p = row.pattern_description || ''
    let editor = { kind: p === '[Bool]' ? 'boolean' : 'text' }
    if (p.startsWith('[Selection ')) {
      const choices = [
        ...new Set(
          p
            .slice(11)
            .replace(/\]$/, '')
            .split('|')
            .map((v) => v.trim())
            .filter(Boolean)
        ),
      ]
      if (choices.length) editor = { kind: 'selection', choices }
    } else if (/^\[(Integer|Double)/.test(p)) {
      editor.kind = p.startsWith('[Integer') ? 'integer' : 'number'
      const bounds = p.match(/range ([+-]?\d+)\.{2,3}([+-]?\d+)/)
      if (bounds) {
        editor.minimum = Number(bounds[1])
        editor.maximum = Number(bounds[2])
        if (
          editor.kind === 'integer' &&
          editor.minimum >= 0 &&
          editor.maximum > 2147483647
        )
          editor.port_type = 'unsigned int'
      }
    }
    return { ...row, editor }
  })
}

export const FILE = 'orchestrator::file',
  CONTROL = 'orchestrator::dependency',
  TRANSFER = 'orchestrator::Transfer',
  SELECTION = 'orchestrator::Selection'
export const files = [
  'orchestrator::GenericFile',
  'orchestrator::LocalFile',
  'orchestrator::RemoteFile',
]
export const readers = {
  'orchestrator::ReadJsonDouble': 'double',
  'orchestrator::ReadJsonInt': 'int',
  'orchestrator::ReadJsonBool': 'bool',
  'orchestrator::ReadJsonString': 'std::string',
  'orchestrator::ReadJsonSelection': 'selection',
}

export const reserved = [...files, ...Object.keys(readers), TRANSFER, SELECTION]
export const relative = (p) =>
  typeof p === 'string' &&
  !/[\0\n\r{}\\]/.test(p) &&
  p.split('/').every((k) => k && k !== '.' && k !== '..')
