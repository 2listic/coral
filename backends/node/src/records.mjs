import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  localFiles,
  TRANSFER,
  entries,
  fail,
  map,
  pick,
  read,
  readers,
  values,
} from './core.mjs'
// The run directory is shared by the two orchestrators. Keep all private
// execution details out of plan.json so either worker can resume a queued run.

export function resources(s) {
  const t = s.target,
    fields = values(s.choices)
  const mpi = fields.mpi_enabled === 'true',
    ranks = Number(fields.mpi_processes ?? 1)
  if (t.scheduler !== 'slurm') return [mpi, ranks, 1, '', '']
  return [
    mpi,
    ranks,
    Math.min(mpi ? ranks : 1, Number(t.slurm.nodes ?? 1)),
    t.slurm.partition ?? '',
    t.slurm.time_limit ?? '00:10:00',
  ]
}

function saveTarget(t) {
  if (!t) return null
  return {
    binary: '',
    v1: Boolean(t.delegated),
    launcher: '',
    scheduler: 'none',
    run_directory: '',
    workflow_directory: '',
    ...pick(t, [
      'name',
      'binary',
      'directory',
      'launcher',
      'scheduler',
      'argv',
      'environment',
      'mpi_mode',
      'display_name',
      'workflow_directory',
      'run_directory',
      'parameter_directory',
      'slurm',
      'mpi_enabled',
      'mpi_processes',
      'allow_exclusive',
      'dependency_ports',
      'visualizer_root',
      'visualizer_url',
      'script_directory',
      'host_name',
      'script_path',
      'parameter_generator',
      'parameter_file',
      'parameter_template',
      'parameter_schema',
      'instance_file_ports',
      'instance_argv',
      'environment_limit',
      'script_source',
      'endpoint',
    ]),
    ssh: t.ssh ?? {},
    registry_labels: t.labels ?? {},
    interface: t.ports ?? {},
    configuration_defaults: t.config ?? {},
  }
}

function saveBinding(b) {
  return {
    qid: b.qid,
    path: b.path,
    location: b.location,
    optional: b.optional ?? false,
    producer_qid: b.producer_qid ?? null,
    producer_workdir: b.producer_qid ? b.target?.directory : null,
    workflow_directory: b.workflow_directory ?? null,
    target: saveTarget(b.target),
    producer_run_root: b.run_root ?? null,
    overwrite: b.overwrite ?? false,
    workdir_collection: b.collection ?? '',
  }
}

/** Serialize in the format consumed by the Python worker and replay service. */
export function savePlan(plan) {
  const stages = map(plan.stages, (s, key) => ({
    key,
    qid: s.qid,
    node: s.node,
    target: saveTarget(s.target),
    choices: s.choices,
    child_header: s.child_header ?? {},
    resources: resources(s),
    inputs: map(s.inputs, saveBinding),
    outputs: map(s.outputs, saveBinding),
    file_arguments: s.file_arguments,
    file_aliases: s.aliases,
    scalar_arguments: s.scalars,
    scalar_dependencies: s.dependencies,
    scalar_source: s.runtime?.[0] ?? null,
    scalar_source_port: s.runtime?.[1] ?? null,
    scalar_configuration: s.runtime ? plan.stages[s.runtime[0]].choices : null,
    scalar_output_port: s.reader ? 'Result' : s.runtime ? 'result' : null,
  }))
  return { ...plan, stages, touch: plan.touch ?? null }
}

function loadTarget(t) {
  if (!t) return null
  if (!Object.hasOwn(t, 'run_directory'))
    fail('replay_unavailable', 'Recorded stage is missing its run directory')
  return {
    ...t,
    ssh: entries(t.ssh).length ? t.ssh : null,
    delegated: Boolean(t.v1),
    ports: t.interface,
    config: t.configuration_defaults,
    labels: t.registry_labels,
  }
}

function loadBinding(b) {
  if (!Object.hasOwn(b, 'producer_run_root'))
    fail('replay_unavailable', 'Missing recorded run directory metadata', b.qid)
  return {
    ...b,
    target: loadTarget(b.target),
    run_root: b.producer_run_root,
    collection: b.workdir_collection,
  }
}

/** Rebuild runtime bindings from a recorded plan without rediscovering targets. */
export function loadPlan(run) {
  const plan = read(join(run, 'plan.json'))
  const stages = map(plan.stages, (s) => {
    const reader = readers[s.node.type]
    return {
      ...s,
      reader,
      transfer: s.node.type === TRANSFER,
      domain:
        reader === 'selection'
          ? JSON.parse(s.choices.options.value)
          : undefined,
      target: loadTarget(s.target),
      inputs: map(s.inputs, loadBinding),
      outputs: map(s.outputs, loadBinding),
      aliases: s.file_aliases,
      scalars: s.scalar_arguments,
      dependencies: s.scalar_dependencies,
      runtime: s.scalar_source ? [s.scalar_source, s.scalar_source_port] : null,
    }
  })
  return { ...plan, stages }
}

export function effectiveFiles(run, key) {
  const folder = join(run, 'effective', key)
  return Object.fromEntries(
    localFiles(folder).map((name) => [
      name,
      readFileSync(join(folder, name), 'utf8'),
    ])
  )
}
