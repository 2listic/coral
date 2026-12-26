import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { downloadArtifact } from './downloadArtifact'

it('downloads a remote artifact by revision and keeps the previous file on failure', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'dealiix-download-'))
  const target = join(directory, 'result.vtk')
  const chunk = (value: string, revision: string, next: number | null) => ({
    name: 'result.vtk',
    media_type: 'application/vnd.vtk',
    data: Buffer.from(value).toString('base64'),
    artifact_revision: revision,
    next_offset: next,
  })
  try {
    await writeFile(target, 'previous')
    await expect(
      downloadArtifact(target, async (offset) =>
        offset ? chunk('b', '2', null) : chunk('a', '1', 1)
      )
    ).rejects.toThrow('revision changed')
    expect(await readFile(target, 'utf8')).toBe('previous')
    expect(await readdir(directory)).toEqual(['result.vtk'])
    await downloadArtifact(
      target,
      async (offset, revision) => {
        expect(revision).toBe('1')
        return offset ? chunk('complete', '1', null) : chunk('now ', '1', 4)
      },
      '1'
    )
    expect(await readFile(target, 'utf8')).toBe('now complete')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

it.each(['rejected', 'changed'] as const)(
  'keeps the previous file when the listed revision is %s on the first read',
  async (response) => {
    const directory = await mkdtemp(join(tmpdir(), 'dealiix-download-'))
    const target = join(directory, 'result.vtk')
    try {
      await writeFile(target, 'previous')
      await expect(
        downloadArtifact(
          target,
          async (offset, revision) => {
            expect(offset).toBe(0)
            expect(revision).toBe('listed')
            if (response === 'rejected')
              throw new Error(
                'Artifact is missing or differs from the recorded result'
              )
            return {
              name: 'result.vtk',
              media_type: 'application/vnd.vtk',
              data: Buffer.from('new data').toString('base64'),
              artifact_revision: 'newer',
              next_offset: null,
            }
          },
          'listed'
        )
      ).rejects.toThrow(
        response === 'rejected'
          ? 'differs from the recorded result'
          : 'Artifact revision changed during download'
      )
      expect(await readFile(target, 'utf8')).toBe('previous')
      expect(await readdir(directory)).toEqual(['result.vtk'])
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  }
)
