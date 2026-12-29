import { join } from 'node:path'
import {
  CONTROL,
  FILE,
  TRANSFER,
  at,
  digest,
  entries,
  fail,
  files,
  readers,
  relative,
  values,
} from './core.mjs'
import { lookup } from './machine.mjs'
const local = (config) => ({
  name: 'local-files',
  directory: join(config.root, 'files'),
  scheduler: 'none',
  ssh: null,
})
export const directory = (stage, id) =>
  join(stage.target.run_directory || stage.target.directory, id, stage.qid)
export function finalPath(binding, id, target) {
  const root = binding.target?.directory ?? target.directory
  if (binding.location === 'workflowdir')
    return join(binding.workflow_directory, binding.path)
  if (binding.location === 'rundir' || binding.collection)
    return producedPath(binding, id)
  return join(root, binding.path)
}

const producedPath = (b, id) => join(b.run_root, id, b.producer_qid, b.path)
export const inputPath = (b, id, target) =>
  b.resolved_output ??
  (b.producer_qid ? producedPath(b, id) : finalPath(b, id, target))
export const internal = new Set([
  'job.sh',
  'run.log',
  'network.json',
  'status',
  '.exit-code',
  '.exit-code.tmp',
  '.stdout.json',
  '.input-failure',
])
/** Resolve the host, arguments and execution options for one placed node. */
export async function stageFor(n) {
  const { node, config, qid, choices, runtime, def } = n
  let t = structuredClone(config.targets[node.type] ?? local(config))
  const fields = values(choices),
    transfer = node.type === TRANSFER,
    reader = readers[node.type]
  const bad = (msg) => fail('invalid_configuration', qid + ': ' + msg, qid)
  if (node.node_type && node.node_type !== def.node_type)
    fail('invalid_network', qid + ': expected node_type ' + def.node_type, qid)
  if (
    !t.delegated &&
    !runtime &&
    (node.value != null || node.parameter_bindings)
  )
    fail('invalid_network', 'Unexpected stage value', qid)
  if (t.locked) {
    const template = (await import('./registry.mjs')).defaults(t, config.hosts)
    for (const [k, v] of Object.entries(t.locked))
      if (v === 'true' && template[k]) {
        choices[k] = template[k]
        fields[k] = template[k].value
      }
  }
  if (t.installations) {
    const selected = at(t.installations, [fields.host ?? t.host_name])
    if (!selected) bad('Unknown execution environment')
    Object.assign(t, selected)
    delete t.installations
    const profile = fields.slurm_profile ?? t.slurm_profile
    if (
      profile &&
      profile !== 'none' &&
      !Object.hasOwn(t.slurm_profiles, profile)
    )
      bad('Unknown Slurm profile')
    t.scheduler = profile && profile !== 'none' ? 'slurm' : 'none'
    t.slurm = t.slurm_profiles[profile] ?? {}
    if (t.binary && !t.binary.includes('/')) {
      const path = await lookup(t, t.binary)
      if (!path) bad('Executable not found on PATH')
      t.binary = path
    }
  }
  if (t.script_directory || t.instance_argv) {
    const prefix = t.argv
    try {
      t.argv = JSON.parse(fields.arguments)
    } catch {
      t.argv = null
    }
    if (
      !Array.isArray(t.argv) ||
      t.argv.some(
        (a) =>
          typeof a !== 'string' || a.includes('\0') || a === '{parameters_file}'
      )
    )
      bad('arguments must be a JSON array of strings without NUL')
    if (t.script_directory) {
      const script = t.script || fields.script
      let file
      if (t.script_source === 'Inline') {
        if (!script || script.includes('\0')) bad('Provide script text')
        file = '.coral-script'
      } else if (t.script_source === 'Input file') file = '{inputs.script}'
      else {
        if (!script || !relative(script)) bad('Choose a relative script path')
        file = t.script_path = join(t.script_directory, script)
      }
      t.argv = [...prefix, file, ...t.argv]
    }
  }
  if (fields.mpi_enabled === 'true' && !(await lookup(t, t.launcher)))
    fail('mpi_unavailable', 'MPI launcher not found: ' + t.launcher, qid)
  const stage = {
    qid,
    node,
    target: t,
    choices,
    transfer,
    reader,
    runtime,
    domain: n.domain,
    inputs: Object.create(null),
    outputs: Object.create(null),
    file_arguments: Object.create(null),
    aliases: { input: Object.create(null), output: Object.create(null) },
    scalars: Object.create(null),
    dependencies: Object.create(null),
  }
  if (t.delegated) {
    if (!node.value?.workflow)
      fail(
        'invalid_network',
        qid + ': a CORAL node requires node_type network',
        qid
      )
    if (
      node.value.backend &&
      node.value.backend.id !== def.value.registry.__backend?.id
    )
      fail('incompatible_backend', 'Child requires a different backend', qid)
    stage.registry = def.value.registry
  }
  return stage
}

function selectTarget(n, options, producer, consumers) {
  const { config, node, qid } = n
  const bad = (msg) => fail('invalid_file', qid + ': ' + msg, qid)
  if (node.type === files[0]) {
    if (producer && !producer.transfer) return producer.target
    if (producer || consumers.some((s) => s.transfer))
      bad('use LocalFile or RemoteFile at a Transfer boundary')
    return null
  }
  const remote = node.type === files[2],
    matches = (t) => Boolean(t.ssh) === remote
  const requested = options.target
  if (producer && !producer.transfer) {
    if (
      !matches(producer.target) ||
      !['auto', producer.target.name].includes(requested)
    )
      bad("file target must match the producer's working directory")
    return producer.target
  }
  const available = Object.values(config.targets).filter(matches)
  if (requested !== 'auto')
    return (
      available.find((t) => t.name === requested) ??
      bad('unknown or incompatible file target ' + requested)
    )
  const near = consumers
    .filter((s) => !s.transfer && !s.reader)
    .map((s) => s.target)
    .filter(matches)
  const candidates = near.length ? near : available
  const locations = new Set(
    candidates.map((t) =>
      digest([
        t.ssh,
        options.location === 'rundir'
          ? t.run_directory || t.directory
          : t.directory,
      ])
    )
  )
  if (locations.size === 1) return candidates[0]
  if (!remote && !near.length) return local(config)
  bad("choose a target to identify the file's working directory")
}

export function location(options, defaultLocation, qid) {
  let { path, location } = options
  if (!location || location === 'auto') location = defaultLocation
  const prefix = path?.match(/^\{(workdir|rundir|workflowdir)\}\//)
  if (prefix) {
    location = prefix[1]
    path = path.slice(prefix[0].length)
  }
  if (
    !relative(path) ||
    !['workdir', 'workflowdir', 'rundir'].includes(location)
  )
    fail(
      'invalid_file',
      qid + ': specify a relative file path and a supported location',
      qid
    )
  return { path, location }
}

function connectFile(n, edges, plan, destinations) {
  const { qid, choices } = n,
    opts = values(choices)
  const writers = edges.filter((e) => e.b === n && !e.static && e.a.stage),
    readers = edges.filter((e) => e.a === n && !e.static)
  const consumers = readers.filter((e) => e.b.stage)
  const producer = writers[0]?.a.stage
  const bad = (msg) => fail('invalid_file', qid + ': ' + msg, qid)
  const input = opts.input_file === 'true',
    output = opts.output_file === 'true'
  if (
    !input &&
    !output &&
    opts.path &&
    edges.some((e) => e.a === n && e.out.configuration_path) &&
    !readers.length &&
    !writers.length
  )
    return
  const { path, location: loc } = location(
    opts,
    producer?.target.parameter_generator ? 'rundir' : 'workdir',
    qid
  )
  if (writers.length && !output)
    bad('enable output_file in the File node settings')
  if (output && writers.length !== 1)
    bad('connect exactly one producer to Produced by.')
  if (!input && !output) bad('enable a file role in the File node settings')
  if (input !== Boolean(readers.length))
    bad(
      readers.length
        ? 'Enable input_file in the File node settings.'
        : 'Connect Read by to a consumer or turn off input_file in the File node settings.'
    )
  if (!output && loc === 'rundir') bad('a rundir file needs a producer')
  const collection = opts.workdir_collection
  if (collection && (!relative(collection) || !output || loc !== 'workdir'))
    bad(
      'a workdir collection requires a relative directory and a workdir output'
    )
  if (!producer && !consumers.length) return
  const target = selectTarget(
    n,
    { ...opts, location: loc },
    producer,
    consumers.map((e) => e.b.stage)
  )
  const b = {
    qid,
    path,
    location: loc,
    optional: opts.optional === 'true',
    overwrite: opts.overwrite === 'true' && output && loc !== 'rundir',
    collection,
    target,
  }
  if (loc === 'workflowdir') {
    b.workflow_directory = (
      target ?? consumers[0]?.b.stage.target
    )?.workflow_directory
    if (!b.workflow_directory)
      fail(
        'missing_workflow_directory',
        qid + ': select a target with a workflow location',
        qid
      )
  }
  if (producer) {
    const port = writers[0].out
    if (port.file_path && port.file_path !== path)
      bad('output port declares ' + port.file_path + ', got ' + path)
    if (producer.transfer) producer.target = { ...target, scheduler: 'none' }
    b.producer_qid = producer.qid
    b.run_root = collection
      ? join(target.directory, collection)
      : target.run_directory || target.directory
    const dest = digest([target.ssh, finalPath(b, '<run>', target)])
    if (destinations.has(dest) || producer.outputs[path])
      bad('multiple declarations write ' + path)
    destinations.add(dest)
    producer.outputs[path] = b
    const alias = producer.node.file_outputs?.find(
      (v) => v.port_id === port.port_id
    )?.id
    if (alias) {
      if (producer.aliases.output[alias])
        bad('output ' + alias + ' already has a File')
      producer.aliases.output[alias] = path
    }
  }
  for (const {
    b: { stage },
    input: port,
  } of consumers) {
    if (stage.inputs[path] && stage.inputs[path].qid !== qid)
      bad('different files use input path ' + path + ' for ' + stage.qid)
    if (
      !stage.transfer &&
      !stage.reader &&
      target &&
      digest(stage.target.ssh) !== digest(target.ssh)
    )
      bad('connect a Transfer to copy the file between execution hosts')
    if (producer) plan.parents[stage.qid].push(producer.qid)
    stage.inputs[path] = b
    stage.file_arguments[port.port_id] = path
    const alias = stage.node.file_inputs?.find(
      (v) => v.port_id === port.port_id
    )?.id
    if (alias) stage.aliases.input[alias] = path
  }
}

function complete(stage) {
  const { qid, target: t, inputs, outputs } = stage
  const bad = (msg) => fail('invalid_file', qid + ': ' + msg, qid)
  for (const port of Object.values(t.ports?.outputs ?? {})) {
    if (port.type === FILE)
      outputs[port.path] ??= {
        qid,
        path: port.path,
        location: 'rundir',
        target: t,
        producer_qid: qid,
        run_root: t.run_directory || t.directory,
      }
  }
  for (const side of ['input', 'output'])
    for (const { id } of stage.node['file_' + side + 's'] ?? [])
      if (!stage.aliases[side][id])
        fail(
          'missing_' + side,
          qid + ': connect a File to ' + side + ' ' + id,
          qid
        )
  for (const [path, b] of entries(outputs))
    if (!relative(path) || internal.has(path.split('/')[0]))
      fail(
        'invalid_file',
        qid + ': output conflicts with a workflow file: ' + path,
        b.qid
      )
  const collections = [
    ...new Set(Object.values(outputs).map((b) => b.collection)),
  ]
  if (collections.some(Boolean)) {
    if (collections.length !== 1)
      bad('all outputs must use the same workdir collection')
    t.run_directory = join(t.directory, collections[0])
  }
  if (t.parameter_generator) {
    for (const port of ['template', 'schema'])
      if (t['parameter_' + port] && Object.hasOwn(stage.file_arguments, port))
        fail('invalid_edge', port + ' is fixed by the backend', stage.qid)
    if (Object.keys(outputs).length > 1) bad('connect at most one output File')
    t.parameter_file = Object.keys(outputs)[0] ?? t.parameter_file
    if (!/\.(json|prm|ya?ml)$/.test(t.parameter_file))
      bad('unsupported parameter file format for ' + t.parameter_file)
  }
  if (stage.reader && Object.keys(inputs).length !== 1)
    bad('connect exactly one JSON file')
  if (
    stage.transfer &&
    (Object.keys(inputs).length !== 1 || Object.keys(outputs).length !== 1)
  )
    bad('Transfer requires one source file and one destination file')
}

/** Bind file nodes to producer and consumer paths, then derive the stage dependencies. All stage references use qualified IDs. */
export function bindFiles(nodes, edges, plan) {
  const destinations = new Set()
  for (const n of Object.values(nodes)) {
    if (n.unavailable || n.inactive) continue
    if (files.includes(n.node.type)) connectFile(n, edges, plan, destinations)
  }
  for (const { a, b, input, out, static: fixed } of edges) {
    if (fixed || !b.stage || files.includes(a.node.type)) continue
    const s = b.stage
    if (input.type === CONTROL || s.runtime || out.runtime_value || a.runtime) {
      plan.parents[s.qid].push(a.qid)
      if (input.type !== CONTROL)
        s.dependencies[input.port_id] = [a.qid, out.port_id]
    } else if (a.text != null) s.scalars[input.port_id] = a.text
    else
      fail('invalid_edge', 'Use the declared dependency or file ports', s.qid)
    if (
      input.choices &&
      !(a.domain ?? out.choices)?.every((v) => input.choices.includes(v))
    )
      fail('invalid_edge', 'Incompatible selection', s.qid)
  }
  for (const s of Object.values(plan.stages)) {
    complete(s)
    plan.parents[s.qid] = [...new Set(plan.parents[s.qid])]
  }
}
