#!/usr/bin/env node
// Local fixture service for the dashboard acceptance test.
const { createHash, randomUUID } = require('node:crypto')
const { spawn } = require('node:child_process')
const {
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} = require('node:fs')
const { join } = require('node:path')

const [directory, command] = process.argv.slice(2)
if (!directory || command !== 'exchange')
  throw Error('Expected RUN_DIRECTORY exchange')

const type = 'demo::PreviewWriter'
const fileTypes = new Map([
  ['preview.png', 'image/png'],
  ['pressure.csv', 'text/csv'],
  ['report.txt', 'text/plain'],
  ['playback.mp4', 'video/mp4'],
])
const registry = 'preview-demo'
const digest = 'sha256:' + '1'.repeat(64)
const capabilities = [
  'describe',
  'validate',
  'submit',
  'status',
  'outputs',
  'artifact',
]
const metadata = {
  type,
  display_name: 'Preview writer',
  class_name: 'Demo',
  node_type: 'void_function',
  inputs: {},
  outputs: { Preview: { name: 'Preview', type: 'demo::File' } },
  dynamic_ports: {
    outputs: {
      type: 'demo::File',
      label: 'Preview',
      binding: 'path',
      replace: ['Preview'],
    },
  },
}
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const stablePath = (nodes, prefix = []) =>
  Object.entries(nodes).flatMap(([key, node]) => {
    const path = [...prefix, node.id ?? key]
    if (
      node.type === type &&
      node.file_outputs?.some(
        (output) => (output.path ?? output) === 'preview.png'
      )
    )
      return [path]
    return node.workflow ? stablePath(node.workflow.nodes, path) : []
  })

function reply(request) {
  const { operation } = request
  if (operation === 'describe') {
    return {
      __backend: {
        id: registry,
        version: '1',
        configuration_digest: '',
        registry_digest: digest,
        operations: capabilities,
      },
      [type]: metadata,
    }
  }
  if (operation === 'validate' || operation === 'submit') {
    const [path] = stablePath(request.network.workflow.nodes)
    if (!path) throw Error('Declare preview.png on a Preview writer stage')
    if (operation === 'validate') return { valid: true }
    const run_id =
      'run-' +
      createHash('sha256')
        .update(request.request_key ?? randomUUID())
        .digest('hex')
        .slice(0, 32)
    mkdirSync(directory, { recursive: true })
    const dir = join(directory, run_id)
    try {
      mkdirSync(dir)
    } catch (error) {
      if (error.code === 'EEXIST')
        return status(dir, run_id, read(join(dir, 'source.json')))
      throw error
    }
    writeFileSync(join(dir, 'source.json'), JSON.stringify(path))
    writeFileSync(join(dir, 'workflow.json'), JSON.stringify(request.network))
    const worker = spawn(
      process.execPath,
      [join(__dirname, 'writer.cjs'), dir],
      { detached: true, stdio: 'ignore' }
    )
    worker.unref()
    return status(dir, run_id, path)
  }

  const { run_id } = request
  if (!/^run-[0-9a-f]{32}$/.test(run_id)) throw Error('Unknown preview run')
  const dir = join(directory, run_id)
  const path = read(join(dir, 'source.json'))
  if (operation === 'status') return status(dir, run_id, path)
  if (operation === 'outputs') {
    const files = Array.from(fileTypes, ([name, media_type]) => {
      const file = artifact(dir, name)
      return file
        ? { name, media_type, artifact_revision: file.revision }
        : undefined
    }).filter(Boolean)
    return { run_id, node_paths: { 0: path }, outputs: { 0: files } }
  }
  if (operation === 'artifact') {
    const { name, offset, node_path, artifact_revision } = request
    if (
      !fileTypes.has(name) ||
      JSON.stringify(node_path) !== JSON.stringify(path)
    )
      throw Error('Unknown preview artifact')
    const file = artifact(dir, name)
    if (!file) throw Error('Preview artifact is not ready')
    const { bytes, revision } = file
    if (artifact_revision && artifact_revision !== revision) {
      const error = Error('Preview changed during the read')
      error.code = 'artifact_changed'
      throw error
    }
    const end = Math.min(offset + 64 * 1024, bytes.length)
    return {
      name,
      media_type: fileTypes.get(name),
      artifact_revision: revision,
      data: bytes.subarray(offset, end).toString('base64'),
      next_offset: end < bytes.length ? end : null,
    }
  }
  throw Error('Unsupported preview operation')
}

function artifact(directory, name) {
  try {
    const bytes = readFileSync(join(directory, name))
    const revision = createHash('sha256').update(bytes).digest('hex')
    return { bytes, revision }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

function status(dir, run_id, node_path) {
  const record = readdirSync(dir).filter((name) =>
    /^frame-\d+$/.test(name)
  ).length
  const state = record === 4 ? 'succeeded' : 'running'
  return {
    run_id,
    revision: record + 1,
    state,
    nodes: { 0: { qualified_id: '0', node_path, state } },
  }
}

const request = JSON.parse(readFileSync(0, 'utf8'))
const envelope = { version: 1, operation: request.operation }
try {
  console.log(JSON.stringify({ ...envelope, result: reply(request) }))
} catch (error) {
  console.log(
    JSON.stringify({
      ...envelope,
      error: {
        code:
          error.code === 'artifact_changed'
            ? error.code
            : 'preview_unavailable',
        message: error.message,
      },
    })
  )
}
