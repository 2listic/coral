import { realpathSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { directory, inputPath } from './bindings.mjs'
import { expandArguments } from './configuration.mjs'
import {
  inside,
  FILE,
  encode,
  entries,
  fail,
  map,
  object,
  values,
} from './core.mjs'
import { accessible, call, environment, mediated } from './machine.mjs'

/** Return a resolver scoped to one stage and run, including aliases for file ports. */
export function references(s, id) {
  const dir = directory(s, id)
  const input = map(s.inputs, (b) => inputPath(b, id, s.target))
  const output = map(s.outputs, (_, name) => join(dir, name))
  for (const [alias, path] of entries(s.aliases.input))
    input[alias] = input[path]
  for (const [alias, path] of entries(s.aliases.output))
    output[alias] = output[path]
  const paths = { input, output, input_dir: map(input, (p) => dirname(p)) }
  const directories = {
    workdir: s.target.directory,
    rundir: dir,
    workflowdir: s.target.workflow_directory,
  }
  return (text) =>
    text.replace(
      /\{(?:(input|input_dir|output):([^{}]+)|(workdir|rundir|workflowdir))\}/g,
      (token, side, name, variable) => {
        if (variable)
          return (
            directories[variable] ||
            fail(
              'missing_workflow_directory',
              s.qid + ': {workflowdir} requires a workflow location',
              s.qid
            )
          )
        if (!Object.hasOwn(paths[side], name))
          fail(
            'unbound_file',
            s.qid + ': ' + token + ' needs a connected file',
            s.qid
          )
        return paths[side][name]
      }
    )
}

export function command(s, id, scalars = {}, raw = false) {
  const t = s.target,
    options = values(s.choices),
    dir = directory(s, id)
  if (s.transfer || s.reader || s.runtime || t.parameter_generator) return []
  const mpi = options.mpi_enabled === 'true',
    ranks = options.mpi_processes
  const expand = references(s, id)
  const args = raw
    ? (t.argv ?? [])
    : expandArguments(
        (t.argv ?? []).map((a) => (a === '{run_directory}' ? dir : expand(a))),
        t.ports,
        s.choices,
        (side, name, type) => {
          if (type !== FILE)
            return (
              s.scalars[name] ??
              scalars[name] ??
              (s.dependencies[name] ? '{inputs.' + name + '}' : undefined)
            )
          if (side === 'outputs') return join(dir, t.ports.outputs[name].path)
          const b = s.inputs[s.file_arguments[name]]
          return b && inputPath(b, id, t)
        },
        s.qid
      )
  let argv = t.delegated
    ? [
        t.binary,
        '-p',
        t.python_plugins || t.plugin,
        'run',
        'network.json',
        '--touch-dir',
        'status',
      ]
    : [t.binary, ...args]
  if (t.mpi_mode === 'application')
    return environment(t, argv, {
      DEALIIX_MPI_LAUNCHER: t.launcher,
      DEALIIX_MPI_PROCESSES: mpi ? ranks : '1',
      DEALIIX_MPI_ENABLED: String(mpi),
    })
  if (mpi)
    argv = [
      t.launcher,
      basename(t.launcher) === 'srun' ? '--ntasks' : '-np',
      ranks,
      ...argv,
    ]
  return environment(t, argv)
}

/** Prepare immutable inputs. Templates produced by earlier stages are rendered at execution time. */
export async function materialize(s, id) {
  const t = s.target
  if (t.script_path) {
    if (!(await accessible(t, t.script_path, '-r')))
      fail(
        'target_error',
        'Expected a regular Python script at ' +
          t.script_path +
          " on execution host '" +
          t.host_name +
          "'",
        s.qid
      )
    const real = async (path) =>
      mediated(t)
        ? (await call(t, ['realpath', path])).stdout.toString().trim()
        : realpathSync(path)
    if (!inside(await real(t.script_directory), await real(t.script_path)))
      fail(
        'invalid_configuration',
        'The script is outside its configured directory',
        s.qid
      )
  }
  if (t.parameter_generator) {
    if (
      !id &&
      ['template', 'schema'].some(
        (k) => s.inputs[s.file_arguments[k]]?.producer_qid
      )
    )
      return {}
    return (await import('./parameters.mjs')).render(s, id)
  }
  if (t.delegated) return (await import('./delegated.mjs')).materializeChild(s)
  return {}
}

export function resolved(s, id, artifacts) {
  const expand = references(s, id)
  const walk = (x) =>
    object(x)
      ? map(x, walk)
      : Array.isArray(x)
        ? x.map(walk)
        : typeof x === 'string'
          ? expand(x)
          : x
  return map(artifacts, (text, name) =>
    name.endsWith('.json') ? encode(walk(JSON.parse(text))) : expand(text)
  )
}
