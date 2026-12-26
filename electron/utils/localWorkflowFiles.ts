import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import {
  chmod,
  link,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readdir,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  sep,
} from 'node:path'
import type {
  LocalWorkflowSource,
  LocalWorkflowTarget,
} from '../../src/lib/types/executionService.js'
import { workflowSearchTerms } from '../../protocol/workflowSearch.js'

const pendingSaves = new Set<string>()
const revision = (data: Buffer) =>
  'sha256:' + createHash('sha256').update(data).digest('hex')

/** Read a canonical path, checking the same descriptor that supplies the data. */
export async function readRegularFile(
  file: string,
  kind: 'workflow' | 'settings'
) {
  const message = `Expected a regular ${kind} file.`
  if (!(await lstat(file)).isFile()) throw new Error(message)
  const handle = await open(
    file,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
  )
  try {
    if (!(await handle.stat()).isFile()) throw new Error(message)
    return await handle.readFile()
  } finally {
    await handle.close()
  }
}

export async function readLocalWorkflow(
  path: string
): Promise<{ content: string; source: LocalWorkflowSource }> {
  if (typeof path !== 'string' || !isAbsolute(path))
    throw new Error('Choose a local workflow file first.')
  const file = await realpath(path)
  const data = await readRegularFile(file, 'workflow')
  return {
    content: data.toString('utf8'),
    source: {
      directory: dirname(file),
      fileName: basename(file),
      revision: revision(data),
    },
  }
}

const maximumVideoSize = 32 * 1024 * 1024

async function dashboardSidecar(
  directory: string,
  path: string,
  extension: '.mp4' | '.csv'
) {
  if (
    typeof directory !== 'string' ||
    !isAbsolute(directory) ||
    typeof path !== 'string' ||
    isAbsolute(path) ||
    extname(path).toLowerCase() !== extension
  )
    throw new Error(`Choose a ${extension} file inside the workflow directory.`)
  const root = await realpath(directory)
  const sidecar = await realpath(join(root, path))
  const location = relative(root, sidecar)
  if (
    location === '..' ||
    location.startsWith('..' + sep) ||
    isAbsolute(location)
  )
    throw new Error(`Choose a ${extension} file inside the workflow directory.`)
  return sidecar
}

export async function readDashboardVideo(directory: string, path: string) {
  const video = await dashboardSidecar(directory, path, '.mp4')
  const file = await open(
    video,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
  )
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size < 12 || stat.size > maximumVideoSize)
      throw new Error('Expected a regular MP4 file up to 32 MiB.')
    const buffer = Buffer.alloc(stat.size + 1)
    const { bytesRead } = await file.read(buffer, 0, buffer.length)
    if (bytesRead !== stat.size || buffer.toString('ascii', 4, 8) !== 'ftyp')
      throw new Error('Expected a complete MP4 file.')
    return Uint8Array.from(buffer.subarray(0, bytesRead)).buffer
  } finally {
    await file.close()
  }
}

export async function readDashboardCsv(directory: string, path: string) {
  const sidecar = await dashboardSidecar(directory, path, '.csv')
  const file = await open(
    sidecar,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
  )
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024)
      throw new Error('Expected a regular CSV file up to 2 MiB.')
    const buffer = Buffer.alloc(stat.size + 1)
    const { bytesRead } = await file.read(buffer, 0, buffer.length)
    if (bytesRead !== stat.size)
      throw new Error('The CSV changed while being read.')
    return new TextDecoder('utf-8', { fatal: true }).decode(
      buffer.subarray(0, bytesRead)
    )
  } finally {
    await file.close()
  }
}

const catalogFileSize = 4 * 1024 * 1024

export async function readCatalogWorkflow(directory: string, name: string) {
  if (name !== basename(name) || !name.toLowerCase().endsWith('.json'))
    throw new Error('Choose a JSON file in the workflow directory.')
  const root = await realpath(directory)
  const file = await open(
    join(root, name),
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
  )
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > catalogFileSize)
      throw new Error('Expected a regular workflow file up to 4 MiB.')
    const buffer = Buffer.alloc(stat.size + 1)
    const { bytesRead } = await file.read(buffer, 0, buffer.length)
    if (bytesRead !== stat.size)
      throw new Error('The saved workflow changed while being read.')
    const data = buffer.subarray(0, bytesRead)
    const document = JSON.parse(data.toString('utf8'))
    if (
      !document?.registries ||
      !document.workflow?.nodes ||
      !document.workflow.edges
    )
      throw new Error('Expected a saved workflow document.')
    return {
      source: { directory: root, fileName: name, revision: revision(data) },
      document,
    }
  } finally {
    await file.close()
  }
}

export async function listCatalogWorkflows(directory: string) {
  const entries = await readdir(directory, { withFileTypes: true })
  const workflows = []
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.json')) continue
    try {
      const { source, document } = await readCatalogWorkflow(
        directory,
        entry.name
      )
      workflows.push({
        name: source.fileName,
        revision: source.revision,
        terms: workflowSearchTerms(document),
      })
    } catch {
      // The workflow directory can also contain profiles and other JSON files.
    }
  }
  return workflows
}

export async function saveLocalWorkflow(
  target: LocalWorkflowTarget,
  content: string,
  expectedRevision?: string | null
): Promise<LocalWorkflowSource> {
  const { directory, fileName } = target
  if (
    typeof directory !== 'string' ||
    !isAbsolute(directory) ||
    typeof fileName !== 'string' ||
    !fileName ||
    fileName !== basename(fileName) ||
    fileName === '.' ||
    fileName === '..' ||
    typeof content !== 'string'
  )
    throw new Error('Choose a valid local workflow destination.')
  const root = await realpath(directory)
  const file = join(root, fileName)
  if (pendingSaves.has(file))
    throw new Error('This workflow is already being saved.')
  pendingSaves.add(file)
  let temporary: string | undefined
  let locked = false
  const lock = join(root, `.${fileName}.coral-lock`)
  try {
    try {
      await mkdir(lock)
      locked = true
    } catch (error) {
      if (error.code === 'EEXIST')
        throw new Error(
          'This workflow is already being saved by another Coral instance.'
        )
      throw error
    }
    const before = await lstat(file).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    if (expectedRevision === null && before)
      throw new Error('A file already exists at that path. Choose a new name.')
    if (before && !before.isFile())
      throw new Error('Expected a regular workflow file.')
    const data = Buffer.from(content, 'utf8')
    temporary = await mkdtemp(join(root, '.workflow-'))
    const staged = join(temporary, 'contents')
    await writeFile(staged, data)
    if (before) await chmod(staged, before.mode & 0o777)
    if (typeof expectedRevision === 'string') {
      const current =
        before &&
        (await readRegularFile(file, 'workflow').catch((error) => {
          if (error.code !== 'ENOENT') throw error
        }))
      if (
        root !== directory ||
        !current ||
        revision(current) !== expectedRevision
      )
        throw new Error('Workflow changed on disk. Reopen it or save a copy.')
    }
    if (expectedRevision === null) {
      await link(staged, file).catch((error) => {
        if (error.code === 'EEXIST')
          throw new Error(
            'A file already exists at that path. Choose a new name.'
          )
        throw error
      })
    } else await rename(staged, file)
    return { directory: root, fileName, revision: revision(data) }
  } finally {
    if (temporary)
      await rm(temporary, { recursive: true, force: true }).catch(() => {})
    pendingSaves.delete(file)
    if (locked) await rm(lock, { recursive: true, force: true })
  }
}
