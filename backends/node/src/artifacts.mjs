import { createHash, randomUUID } from 'node:crypto'
import {
  copyFileSync,
  createReadStream,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { directory, finalPath, inputPath } from './bindings.mjs'
import {
  inside,
  regular,
  canonical,
  entries,
  fail,
  jsonText,
  map,
  read,
  sha,
  values,
} from './core.mjs'
import { call, hostScript, mediated } from './machine.mjs'
import { command } from './materialize.mjs'
import { resources } from './records.mjs'

export async function hash(t, path) {
  if (mediated(t)) {
    const program =
      'import hashlib,sys\nh=hashlib.sha256()\nwith open(sys.argv[1],"rb") as f:\n for chunk in iter(lambda:f.read(1048576),b""): h.update(chunk)\nprint(h.hexdigest())'
    return (await call(t, ['python3', '-I', '-c', program, path])).stdout
      .toString()
      .trim()
  }
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

async function present(t, path, b, root) {
  if (mediated(t)) {
    const probe = await call(
      t,
      [
        'sh',
        '-c',
        '[ -e "$1" ] || [ -L "$1" ] || exit 1; [ -f "$1" ] && [ -r "$1" ] && { [ "$2" = input ] || [ ! -L "$1" ]; } || exit 2',
        'sh',
        path,
        root ? 'output' : 'input',
      ],
      { required: false }
    )
    if (probe.code === 1) return false
    if (probe.code !== 0)
      fail('invalid_file', 'Not a readable regular file: ' + path, b.qid)
    return true
  }
  if (!lstatSync(path, { throwIfNoEntry: false })) return false
  if (root ? !regular(root, path) : !statSync(path).isFile())
    fail('invalid_file', 'Not a readable regular file: ' + path, b.qid)
  return true
}

export async function inputHashes(s, id, checkOnly = false) {
  const result = Object.create(null)
  for (const [name, b] of entries(s.inputs)) {
    if (!id && b.producer_qid) continue
    const t = b.target ?? s.target,
      path = inputPath(b, id, s.target)
    const ok = await present(t, path, b)
    if (!ok && !b.optional)
      fail(
        'missing_input',
        s.qid + ': required input does not exist: ' + path,
        b.qid
      )
    result[name] = ok ? (checkOnly ? true : await hash(t, path)) : null
  }
  return result
}

/** Capture external inputs and programs for replay. A replay regenerates upstream stage outputs. */
export async function context(s, inputs, artifacts) {
  const t = s.target,
    programs = {}
  for (const file of [t.binary, t.environment?.CORAL_PLUGIN, t.script_path])
    if (file) programs[file] = await hash(t, file)
  const external = Object.fromEntries(
    entries(inputs).filter(([name]) => !s.inputs[name].producer_qid)
  )
  return {
    programs,
    inputs: external,
    effective: map(artifacts, sha),
    execution: {
      argv: command(s, 'run-preview', {}, true),
      parameters: values(s.choices),
      resources: resources(s),
      scheduler: t.scheduler,
    },
  }
}

// The Python cache predates the wire digest. It hashes sorted, ASCII-escaped
// compact JSON, including the original argv placeholders and generated files.
const ascii = (text) =>
  text.replace(
    /[\x7f-\uffff]/g,
    (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')
  )
export function fingerprint(s, replay, hashes, scalars, files) {
  const t = s.target,
    choices = { ...replay.execution.parameters }
  delete choices.run_policy
  delete choices.exclusive
  const data = {
    inputs: hashes,
    files,
    choices,
    argv: replay.execution.argv,
    programs: replay.programs,
    target: [t.directory, t.ssh ?? {}, t.scheduler],
    file_arguments: s.file_arguments,
    file_aliases: s.aliases,
    interface: t.ports ?? {},
    scalar_arguments: { ...s.scalars, ...scalars },
    outputs: map(s.outputs, (b) => [
      b.location,
      b.optional ?? false,
      b.producer_workdir ?? b.target?.directory ?? null,
      b.overwrite ?? false,
    ]),
  }
  if (t.run_directory && t.run_directory !== t.directory)
    data.run_root = t.run_directory
  if (t.workflow_directory) data.workflow_directory = t.workflow_directory
  if (t.scheduler === 'slurm') data.slurm = resources(s).slice(2)
  // An unchanged index can reference different files in another generation.
  for (const [name, b] of entries(s.inputs))
    if (b.collection && b.resolved_output) {
      data.input_collections ??= {}
      data.input_collections[name] = [b.resolved_output, b.collection_digest]
    }
  return 'sha256:' + sha(ascii(canonical(data)))
}

async function collectionHash(t, dir) {
  const sum = createHash('sha256')
  async function visit(name) {
    const path = join(dir, name)
    const children = mediated(t)
      ? (
          await call(
            t,
            ['find', '.', '-mindepth', '1', '-maxdepth', '1', '-print0'],
            { cwd: path }
          )
        ).stdout
          .toString()
          .split('\0')
          .filter(Boolean)
          .map((p) => basename(p))
      : readdirSync(path)
    const folders = []
    for (const key of children.sort()) {
      const file = join(path, key),
        label = join(name, key)
      const info = mediated(t) ? null : lstatSync(file)
      const test = async (flag) =>
        (await call(t, ['test', flag, file], { required: false })).code === 0
      let value
      if (info ? info.isSymbolicLink() : await test('-L')) {
        const link = info
          ? readlinkSync(file)
          : (await call(t, ['readlink', file])).stdout
              .toString()
              .replace(/\n$/, '')
        value = ['link', link]
      } else if (info ? info.isDirectory() : await test('-d')) {
        folders.push(label)
        continue
      } else if (info ? info.isFile() : await test('-f'))
        value = ['file', await hash(t, file)]
      else
        fail('invalid_file', 'Unsupported object in output collection: ' + file)
      sum.update(ascii(jsonText([label, value])))
    }
    for (const folder of folders) await visit(folder)
  }
  await visit('')
  return sum.digest('hex')
}

/** Verify the published bytes and any referenced collection before accepting a cache hit. */
export async function cached(s, root, fingerprint) {
  const outputs = Object.values(s.outputs)
  if (
    s.choices.run_policy?.value !== 'if_missing' ||
    !outputs.some((b) => !b.optional) ||
    outputs.some((b) => b.location === 'rundir') ||
    Object.values(s.target.ports?.outputs ?? {}).some((p) => p.from) ||
    !existsSync(root)
  )
    return
  for (const id of readdirSync(root)) {
    if (!/^run-[a-f0-9]{32}$/.test(id)) continue
    const file = join(root, id, s.qid, 'state.json')
    if (!existsSync(file)) continue
    const r = read(file)
    if (r.state !== 'succeeded' || r.fingerprint !== fingerprint) continue
    if (r.collection_digest && (r.reused || r.directory !== directory(s, id)))
      continue
    let ok = true
    for (const b of outputs) {
      const path = r.declared_outputs?.[b.path]
      if (!path && b.optional) continue
      if (
        !path ||
        path !== finalPath(b, id, s.target) ||
        !(await present(
          s.target,
          path,
          b,
          b.workflow_directory || s.target.directory
        )) ||
        (await hash(s.target, path)) !== r.output_hashes[b.path]
      ) {
        ok = false
        break
      }
    }
    if (
      ok &&
      (!r.collection_digest ||
        (await collectionHash(s.target, r.directory)) === r.collection_digest)
    )
      return r
  }
}

export async function reuse(s, r, dir) {
  if (!r.collection_digest)
    for (const [name, path] of entries(r.declared_outputs)) {
      const target = join(dir, name)
      if (mediated(s.target)) {
        await call(s.target, ['mkdir', '-p', dirname(target)])
        await call(s.target, ['cp', '--', path, target])
      } else {
        mkdirSync(dirname(target), { recursive: true })
        copyFileSync(path, target)
      }
      if ((await hash(s.target, target)) !== r.output_hashes[name])
        fail(
          'artifact_changed',
          'Cached output changed during copy',
          s.outputs[name].qid
        )
    }
  return {
    directory: r.collection_digest ? r.directory : dir,
    collection_digest: r.collection_digest,
    declared_outputs: r.declared_outputs,
    output_hashes: r.output_hashes,
    output_snapshots: Object.keys(r.declared_outputs),
    reused: true,
  }
}

// Publish only after all declared outputs were checked. Hard links claim fresh
// destinations atomically, and backups permit a multi-file rollback.
function publishLocal(pending) {
  const done = [],
    temporary = []
  try {
    for (const { src, dest, root, overwrite } of pending) {
      mkdirSync(dirname(dest), { recursive: true })
      if (!inside(realpathSync(root), realpathSync(dirname(dest))))
        throw new Error('Output escapes destination directory')
      const tmp = join(dirname(dest), '.coral-' + randomUUID())
      copyFileSync(src, tmp)
      temporary.push(tmp)
      const previous = lstatSync(dest, { throwIfNoEntry: false })
      if (previous && (!overwrite || !previous.isFile()))
        throw new Error(
          basename(dest) +
            ' already exists at ' +
            dest +
            '. Choose another File path, select rundir for a per-run file, or enable overwrite. Set the stage run_policy to if_missing to reuse a verified matching result.'
        )
      let backup
      if (previous) {
        backup = tmp + '.old'
        linkSync(dest, backup)
        temporary.push(backup)
        renameSync(tmp, dest)
      } else linkSync(tmp, dest)
      done.push({ dest, backup })
    }
  } catch (e) {
    for (const { dest, backup } of done.reverse())
      if (backup) renameSync(backup, dest)
      else unlinkSync(dest)
    fail('output_publish_failed', e.message)
  } finally {
    for (const path of temporary) if (existsSync(path)) unlinkSync(path)
  }
}

export async function publish(s, id) {
  const declared_outputs = {},
    output_hashes = {},
    pending = [],
    dir = directory(s, id)
  for (const [name, b] of entries(s.outputs)) {
    const src = join(dir, name)
    if (!(await present(s.target, src, b, dir))) {
      if (b.optional) continue
      fail(
        'missing_output',
        s.qid + ': required output was not created: ' + src,
        b.qid
      )
    }
    const dest = finalPath(b, id, s.target)
    declared_outputs[name] = dest
    output_hashes[name] = await hash(s.target, src)
    if (dest !== src)
      pending.push({
        src,
        dest,
        root: b.workflow_directory || s.target.directory,
        overwrite: b.overwrite,
      })
  }
  if (mediated(s.target)) {
    if (pending.length) {
      const input = JSON.stringify(
        pending.map(({ src, dest, root, overwrite }) => [
          src,
          dest,
          root,
          overwrite,
        ])
      )
      const response = await call(
        s.target,
        [...hostScript('publish_files'), '3'],
        { input, required: false }
      )
      if (response.code)
        fail(
          'output_publish_failed',
          response.stderr.toString().trim() +
            (response.code === 3 ? ' already exists' : ''),
          s.qid
        )
    }
  } else publishLocal(pending)
  const result = {
    declared_outputs,
    output_hashes,
    output_snapshots: Object.keys(declared_outputs),
  }
  if (Object.values(s.outputs).some((b) => b.collection))
    result.collection_digest = await collectionHash(s.target, dir)
  return result
}
