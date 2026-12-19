import {
  mkdtemp,
  mkdir,
  readFile,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { localInputFile, stageLocalInput } from './dashboardInputFiles'

it('stages a missing file in the selected backend directory and preserves the original when replacing it', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'dashboard-input-test-'))
  try {
    const workdir = join(directory, 'backend')
    await mkdir(workdir)
    const selected = join(directory, 'local.json')
    await writeFile(selected, '{"result":17}')
    const leaf = (value: string) => ({
      value,
      default_value: value,
      documentation: '',
      pattern_description: '[Anything]',
    })
    const configuration = {
      Hosts: { local: { workdir: leaf(workdir) } },
      Executables: {
        solver: {
          target: leaf('local'),
          node_id: leaf('solve'),
          file_target_id: leaf('pipeline'),
        },
      },
    }
    const input = {
      label: 'Mesh settings',
      type: 'orchestrator::LocalFile',
      path: '{workdir}/settings.json',
      location: 'auto',
      target: 'pipeline',
    }
    const missing = await localInputFile(configuration, input)
    expect(missing?.root).toBe(await realpath(workdir))
    expect(missing?.existing).toBeUndefined()
    expect(await stageLocalInput(missing!, selected)).toBe(input.path)
    const available = await localInputFile(configuration, input)
    expect(available?.existing).toBe(
      await realpath(join(workdir, 'settings.json'))
    )

    await writeFile(selected, '{"result":42}')
    const replacement = await stageLocalInput(available!, selected)
    const staged = await localInputFile(configuration, {
      ...input,
      path: replacement,
    })
    expect(await readFile(staged!.existing!, 'utf8')).toBe('{"result":42}')
    expect(await readFile(available!.existing!, 'utf8')).toBe('{"result":17}')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
