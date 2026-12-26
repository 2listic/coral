import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import {
  readDashboardCsv,
  readDashboardVideo,
  readLocalWorkflow,
  saveLocalWorkflow,
} from './localWorkflowFiles'

let directory: string
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'dealiix-local-workflow-'))
})
afterEach(async () => {
  await rm(directory, { recursive: true, force: true })
})

it('saves the opened file and returns the revision for the next save', async () => {
  const file = join(directory, 'named workflow.json')
  const link = join(directory, 'open-workflow.json')
  await writeFile(file, 'original')
  await symlink(file, link)
  const opened = await readLocalWorkflow(link)
  expect(opened.content).toBe('original')
  const updated = await saveLocalWorkflow(
    opened.source,
    'edited',
    opened.source.revision
  )
  expect(updated.revision).not.toBe(opened.source.revision)
  await saveLocalWorkflow(updated, 'second edit', updated.revision)
  expect(await readFile(file, 'utf8')).toBe('second edit')
  expect(await readFile(link, 'utf8')).toBe('second edit')
})

it('preserves a file edited elsewhere and refuses to recreate a deleted source', async () => {
  const file = join(directory, 'workflow.json')
  await writeFile(file, 'original')
  const { source } = await readLocalWorkflow(file)
  await writeFile(file, 'changed elsewhere')
  await expect(
    saveLocalWorkflow(source, 'edited', source.revision)
  ).rejects.toThrow('changed on disk')
  expect(await readFile(file, 'utf8')).toBe('changed elsewhere')
  await rm(file)
  await expect(
    saveLocalWorkflow(source, 'edited', source.revision)
  ).rejects.toThrow('changed on disk')
  await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' })
})

it('rejects directories when opening a local workflow', async () => {
  await expect(readLocalWorkflow(directory)).rejects.toThrow(
    'regular workflow file'
  )
})

it('limits dashboard sidecars to regular files in the workflow directory', async () => {
  const root = join(directory, 'workflow')
  await mkdir(root)
  await writeFile(join(root, 'data.csv'), 'time,value')
  await expect(readDashboardCsv(root, 'data.csv')).resolves.toBe('time,value')
  for (const [extension, read] of [
    ['.csv', readDashboardCsv],
    ['.mp4', readDashboardVideo],
  ] as const) {
    const name = 'result' + extension
    await writeFile(join(directory, name), 'other workflow')
    await symlink(join(directory, name), join(root, name))
    await expect(read(root, name)).rejects.toThrow(
      'inside the workflow directory'
    )
  }
})
