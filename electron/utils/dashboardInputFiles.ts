import { constants } from 'node:fs'
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  realpath,
  rm,
  stat,
} from 'node:fs/promises'
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path'
import type { DashboardInputFile } from '../../src/lib/types/executionService.js'
import type { ParameterTree } from '../../src/lib/types/parameterTypes.js'
import {
  isParameterLeaf,
  parameterTreeAtPath,
} from '../../src/lib/parameters/parameterFileFormat.js'

function inside(root: string, file: string) {
  const path = relative(root, file)
  return (
    path !== '' &&
    !isAbsolute(path) &&
    path !== '..' &&
    !path.startsWith('..' + sep)
  )
}

export async function localInputFile(
  configuration: ParameterTree | undefined,
  file: DashboardInputFile
) {
  if (
    !configuration ||
    typeof file?.path !== 'string' ||
    typeof file.target !== 'string' ||
    typeof file.location !== 'string' ||
    !['orchestrator::LocalFile', 'orchestrator::GenericFile'].includes(
      file.type
    )
  )
    return
  const prefix = /^\{(workdir|workflowdir|rundir)\}\//.exec(file.path)
  const location =
    prefix?.[1] ?? (file.location === 'auto' ? 'workdir' : file.location)
  if (location !== 'workdir' && location !== 'workflowdir') return
  const value = (tree: ParameterTree, key: string) =>
    isParameterLeaf(tree[key]) ? tree[key].value : undefined
  const hosts = parameterTreeAtPath(configuration, ['Hosts']) ?? {}
  const executables = parameterTreeAtPath(configuration, ['Executables']) ?? {}
  const generators =
    parameterTreeAtPath(configuration, [
      'Default node settings',
      'Parameters',
    ]) ?? {}
  const targets = [
    ...Object.keys(executables).flatMap((key) => {
      const target = parameterTreeAtPath(executables, [key])
      return target
        ? [
            {
              name:
                value(target, 'file_target_id') ||
                value(target, 'node_id') ||
                key,
              host: value(target, 'target'),
            },
          ]
        : []
    }),
    ...Object.keys(generators).flatMap((name) => {
      const target = parameterTreeAtPath(generators, [name])
      return target ? [{ name, host: value(target, 'target') }] : []
    }),
  ]
  const runs = value(
    parameterTreeAtPath(configuration, ['General']) ?? {},
    'runs_directory'
  )
  const localFiles =
    location === 'workdir' && runs && isAbsolute(runs)
      ? join(runs, 'files')
      : undefined
  const candidateTargets = (
    file.target === 'auto'
      ? targets
      : targets.filter(({ name }) => name === file.target)
  ).map(({ host }) => (host ? parameterTreeAtPath(hosts, [host]) : null))
  const local = candidateTargets.filter(
    (host) => !host || !value(host, 'address')
  )
  if (
    file.type === 'orchestrator::GenericFile' &&
    candidateTargets.length !== local.length
  )
    return
  const roots = new Set(
    local.map((host) => {
      if (!host) return localFiles
      const base = value(host, 'root')
      return (
        value(parameterTreeAtPath(host, ['directories']) ?? {}, location) ??
        (base
          ? join(base, location === 'workdir' ? 'work' : 'workflows')
          : undefined)
      )
    })
  )
  if (!roots.size && file.target === 'auto') roots.add(localFiles)
  const directory = roots.size === 1 ? [...roots][0] : undefined
  if (!directory || !isAbsolute(directory)) return
  const resolved = await realpath(directory).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined
      throw error
    }
  )
  if (resolved && !(await stat(resolved)).isDirectory()) return
  const create = !resolved && directory === localFiles
  const root = resolved ?? (create ? directory : undefined)
  if (!root) return
  const name = file.path.slice(prefix?.[0].length ?? 0)
  if (
    name &&
    (isAbsolute(name) || name.includes('\\') || name.split('/').includes('..'))
  )
    return
  const candidate = name ? resolve(root, name) : undefined
  const actual =
    candidate && inside(root, candidate)
      ? await realpath(candidate).catch(() => undefined)
      : undefined
  const existing =
    actual &&
    inside(root, actual) &&
    (await stat(actual).catch(() => undefined))?.isFile()
      ? actual
      : undefined
  return { root, candidate, existing, create, prefix: prefix?.[0] ?? '' }
}

export async function stageLocalInput(
  location: NonNullable<Awaited<ReturnType<typeof localInputFile>>>,
  selected: string
) {
  if (!isAbsolute(selected)) throw new Error('Choose a local file first.')
  const source = await realpath(selected)
  if (!(await stat(source)).isFile()) throw new Error('Choose a regular file.')
  const { prefix } = location
  let { root, candidate } = location
  if (location.create) await mkdir(root, { recursive: true })
  // The native picker may have been open while the input directory changed.
  if (
    !(await lstat(root)).isDirectory() ||
    (!location.create && (await realpath(root)) !== root)
  )
    throw new Error('The input directory changed. Select the input again.')
  if (location.create) {
    const relativePath = candidate && relative(root, candidate)
    root = await realpath(root)
    candidate = relativePath ? resolve(root, relativePath) : undefined
  }
  const parent =
    candidate && (await realpath(dirname(candidate)).catch(() => undefined))
  if (candidate && parent && (parent === root || inside(root, parent))) {
    try {
      await copyFile(
        source,
        join(parent, basename(candidate)),
        constants.COPYFILE_EXCL
      )
      return prefix + relative(root, candidate).split(sep).join('/')
    } catch (error) {
      if (
        !['EEXIST', 'ENOENT'].includes(
          (error as NodeJS.ErrnoException).code ?? ''
        )
      )
        throw error
    }
  }
  if (inside(root, source))
    return prefix + relative(root, source).split(sep).join('/')
  const directory = await mkdtemp(join(root, 'dashboard-input-'))
  const destination = join(directory, basename(source))
  try {
    await copyFile(source, destination, constants.COPYFILE_EXCL)
  } catch (error) {
    await rm(directory, { recursive: true, force: true })
    throw error
  }
  return prefix + relative(root, destination).split(sep).join('/')
}
