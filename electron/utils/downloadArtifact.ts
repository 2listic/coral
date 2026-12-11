import { mkdtemp, open, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { ExecutionResults } from '../../src/lib/types/executionService.js'

/** Commit the selected file only after every chunk belongs to the same revision. */
export async function downloadArtifact(
  destination: string,
  read: (
    offset: number,
    revision?: string
  ) => Promise<ExecutionResults['artifact']>,
  expected?: string
) {
  const temp = await mkdtemp(join(dirname(destination), '.artifact-'))
  const staged = join(temp, 'content')
  try {
    const file = await open(staged, 'wx', 0o600)
    try {
      let offset = 0
      let revision = expected
      for (;;) {
        const chunk = await read(offset, revision)
        if (revision !== undefined && chunk.artifact_revision !== revision)
          throw new Error('Artifact revision changed during download')
        revision = chunk.artifact_revision
        const bytes = Buffer.from(chunk.data, 'base64')
        if (bytes.toString('base64') !== chunk.data)
          throw new Error('Invalid artifact encoding')
        await file.writeFile(bytes)
        if (chunk.next_offset === null) break
        if (!bytes.length || chunk.next_offset !== offset + bytes.length)
          throw new Error('Invalid artifact offset')
        offset = chunk.next_offset
      }
    } finally {
      await file.close()
    }
    await rename(staged, destination)
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}
