import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { basename, dirname, isAbsolute, join } from 'node:path'
import type {
  LocalWorkflowSource,
  LocalWorkflowTarget,
} from '../../src/lib/types/executionService.js'
import { workflowSearchTerms } from '../../protocol/workflowSearch.js'

const pendingSaves = new Set<string>()
const revision = (data: Buffer) =>
  'sha256:' + createHash('sha256').update(data).digest('hex')

export async function readLocalWorkflow(
  path: string
): Promise<{ content: string; source: LocalWorkflowSource }> {
  if (typeof path !== 'string' || !isAbsolute(path))
    throw new Error('Choose a local workflow file first.')
  const file = await realpath(path)
  if (!(await lstat(file)).isFile())
    throw new Error('Expected a regular workflow file.')
  const data = await readFile(file)
  return {
    content: data.toString('utf8'),
    source: {
      directory: dirname(file),
      fileName: basename(file),
      revision: revision(data),
    },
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
  expectedRevision?: string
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
    if (before && !before.isFile())
      throw new Error('Expected a regular workflow file.')
    const data = Buffer.from(content, 'utf8')
    temporary = await mkdtemp(join(root, '.workflow-'))
    const staged = join(temporary, 'contents')
    await writeFile(staged, data)
    if (before) await chmod(staged, before.mode & 0o777)
    if (expectedRevision !== undefined) {
      const current =
        before &&
        (await readFile(file).catch((error) => {
          if (error.code !== 'ENOENT') throw error
        }))
      if (
        root !== directory ||
        !current ||
        revision(current) !== expectedRevision
      )
        throw new Error('Workflow changed on disk. Reopen it or save a copy.')
    }
    await rename(staged, file)
    return { directory: root, fileName, revision: revision(data) }
  } finally {
    if (temporary)
      await rm(temporary, { recursive: true, force: true }).catch(() => {})
    pendingSaves.delete(file)
    if (locked) await rm(lock, { recursive: true, force: true })
  }
}
