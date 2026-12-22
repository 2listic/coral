import { createHash } from 'node:crypto'
import {
  chmod,
  link,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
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
