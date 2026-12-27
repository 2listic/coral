import {
  closeSync,
  constants,
  existsSync,
  openSync,
  readSync,
  statSync,
} from 'node:fs'
import { basename, extname, join, relative } from 'node:path'
import { hash } from './artifacts.mjs'
import { internal } from './bindings.mjs'
import {
  inside,
  localFiles,
  regular,
  digest,
  entries,
  fail,
  pick,
  sha,
} from './core.mjs'
import { call, hostScript, mediated } from './machine.mjs'

const chunk = 1024 * 1024
function slice(path, offset, size) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    const bytes = Buffer.alloc(size)
    return bytes.subarray(0, readSync(fd, bytes, 0, size, offset))
  } finally {
    closeSync(fd)
  }
}

function logs(run, nodes, keys, request) {
  let budget = request.limit ?? 65536
  if (!Number.isInteger(budget) || budget < 4 || budget > 65536)
    fail('invalid_request', 'Log byte limit must be between 4 and 65536')
  let index = 0,
    offset = 0
  if (request.cursor) {
    if (!/^\d{1,9}\.\d{1,16}$/.test(request.cursor))
      fail('invalid_cursor', 'Invalid log cursor')
    ;[index, offset] = request.cursor.split('.').map(Number)
    if (index >= keys.length || !Number.isSafeInteger(offset))
      fail('invalid_cursor', 'Log cursor is outside this run')
  }
  const result = {}
  for (
    let count = 0;
    count < 64 && index < keys.length && budget >= 4;
    count++
  ) {
    const key = keys[index],
      node = nodes[key]
    const path = join(run, key, 'run.log')
    const bytes =
      existsSync(path) && statSync(path).size
        ? slice(path, offset, budget + 4)
        : node.directory || node.error
          ? Buffer.from(node.error?.message || 'No log output.').subarray(
              offset
            )
          : null
    if (bytes) {
      let i = 0,
        text = ''
      while (i < bytes.length) {
        const byte = bytes[i]
        const n =
          byte < 128
            ? 1
            : byte >= 194 && byte <= 223
              ? 2
              : byte >= 224 && byte <= 239
                ? 3
                : byte >= 240 && byte <= 244
                  ? 4
                  : 1
        let word = bytes.toString('utf8', i, i + n),
          width = n
        if (!Buffer.from(word).equals(bytes.subarray(i, i + n))) {
          word = '�'
          width = 1
        }
        if (Buffer.byteLength(word) > budget) break
        text += word
        budget -= Buffer.byteLength(word)
        i += width
      }
      result[key] = text
      if (i < bytes.length) {
        offset += i
        break
      }
    }
    index++
    offset = 0
  }
  return {
    run_id: basename(run),
    logs: result,
    next_cursor: index < keys.length ? index + '.' + offset : null,
  }
}

function media(name) {
  const ext = extname(name).toLowerCase().slice(1)
  if (['vtk', 'pvd', 'vtu', 'pvtu'].includes(ext)) return 'application/vnd.vtk'
  return (
    {
      txt: 'text/plain',
      json: 'application/json',
      csv: 'text/csv',
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      pdf: 'application/pdf',
      pvsm: 'application/vnd.paraview.state+xml',
      svg: 'image/svg+xml',
      html: 'text/html',
      xml: 'application/xml',
    }[ext] ?? 'application/octet-stream'
  )
}

function revision(path) {
  const s = statSync(path, { bigint: true })
  return sha(
    '(' + [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join(', ') + ')'
  )
}

async function listing(t, r) {
  const names = mediated(t)
    ? (
        await call(t, ['find', '.', '-type', 'f', '-print0'], {
          cwd: r.directory,
        })
      ).stdout
        .toString()
        .split('\0')
        .filter(Boolean)
        .map((s) => s.slice(2))
    : localFiles(r.directory)
  const list = new Map()
  for (const name of names)
    if (!internal.has(name.split('/')[0]) && name !== t.parameter_file)
      list.set(name, name)
  for (const [name, path] of entries(r.declared_outputs)) {
    list.delete(name)
    const b = t.outputs?.[name]
    list.set(
      b && b.location !== 'rundir' && !b.overwrite && !b.collection
        ? path
        : name,
      name
    )
  }
  if (t.parameter_generator && r.state === 'succeeded')
    list.set(t.parameter_file, t.parameter_file)
  return list
}

async function metadata(target, r, name, logical, offset) {
  const path = join(r.directory, logical),
    expected = r.output_hashes?.[logical]
  const entry = { name, media_type: media(name) }
  let bytes
  try {
    if (mediated(target)) {
      const reply = await call(target, [
        ...hostScript('artifact_access'),
        path,
        r.directory,
        String(offset ?? 0),
        String(offset == null ? 0 : chunk + 1),
        '',
        expected ?? '',
      ])
      const split = reply.stdout.indexOf(10)
      if (split > 0) {
        entry.artifact_revision = reply.stdout.subarray(0, split).toString()
        if (offset != null) bytes = reply.stdout.subarray(split + 1)
      }
    } else if (regular(r.directory, path)) {
      const rev = revision(path)
      if (!expected || (await hash(target, path)) === expected) {
        if (offset != null) bytes = slice(path, offset, chunk + 1)
        if (revision(path) === rev) entry.artifact_revision = rev
      }
    }
  } catch (e) {
    if (!['ENOENT', 'ELOOP'].includes(e.code)) throw e
  }
  if (
    entry.artifact_revision &&
    target.visualizer_root &&
    inside(target.visualizer_root, path)
  ) {
    entry.view_path = relative(target.visualizer_root, path)
    if (
      target.visualizer_url &&
      ['application/vnd.vtk', 'application/vnd.paraview.state+xml'].includes(
        entry.media_type
      )
    )
      entry.viewer_url =
        target.visualizer_url.replace(/\/+$/, '') +
        '/api/open?' +
        new URLSearchParams({ file: entry.view_path })
  }
  return { entry, bytes }
}

export async function results(run, plan, state, paths, r, wire) {
  let key = r.qualified_id
  if (r.node_path)
    key = entries(paths).find(([, v]) => digest(v) === digest(r.node_path))?.[0]
  if (
    (r.operation === 'artifact' || key != null) &&
    !Object.hasOwn(plan.stages, key)
  )
    fail('unknown_node', 'Unknown artifact producer')
  const keys = key != null ? [key] : Object.keys(plan.stages).sort()
  if (r.operation === 'logs') {
    const page = logs(run, state.nodes, keys, r)
    if (wire && entries(paths).length)
      page.node_paths = pick(paths, Object.keys(page.logs))
    return page
  }
  const result = { run_id: basename(run), outputs: {} }
  if (wire && entries(paths).length) result.node_paths = paths
  for (const id of keys) {
    const record = state.nodes[id],
      stage = plan.stages[id]
    if (!record.directory) continue
    const list = await listing(
      { ...stage.target, outputs: stage.outputs },
      record
    )
    if (r.operation === 'artifact') {
      if (!list.has(r.name))
        fail(
          r.artifact_revision ? 'artifact_changed' : 'unknown_output',
          'Select an output listed for this stage',
          id
        )
      const { entry, bytes } = await metadata(
        stage.target,
        record,
        r.name,
        list.get(r.name),
        r.offset
      )
      if (
        !entry.artifact_revision ||
        (r.artifact_revision && entry.artifact_revision !== r.artifact_revision)
      )
        fail(
          'artifact_changed',
          'Artifact is missing or differs from the recorded result',
          id,
          paths[id] ? { node_path: paths[id] } : {}
        )
      return {
        ...pick(entry, ['name', 'media_type', 'artifact_revision']),
        data: bytes.subarray(0, chunk).toString('base64'),
        next_offset: bytes.length > chunk ? r.offset + chunk : null,
      }
    }
    result.outputs[id] = []
    for (const name of [...list.keys()].sort()) {
      if (!wire) result.outputs[id].push(name)
      else {
        const { entry } = await metadata(
          stage.target,
          record,
          name,
          list.get(name)
        )
        if (entry.artifact_revision || record.output_hashes?.[list.get(name)])
          result.outputs[id].push(entry)
      }
    }
  }
  if (r.operation === 'artifact')
    fail('unknown_output', 'No outputs available', key)
  return result
}
