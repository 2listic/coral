import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { readSettingsDocument } from './settingsFiles'

vi.mock('electron/main', () => ({}))

it('reads selected settings including links to regular files, never directories or implicit relative paths', async () => {
  const root = await mkdtemp(join(tmpdir(), 'coral-settings-'))
  try {
    const file = join(root, 'backend.json')
    const alias = join(root, 'selected.json')
    const document = { backend: { id: 'test' }, configuration: {} }
    await writeFile(file, JSON.stringify(document))
    await symlink(file, alias)
    await expect(readSettingsDocument(alias)).resolves.toEqual(document)
    const folder = join(root, 'folder.json')
    await mkdir(folder)
    await expect(readSettingsDocument(folder)).rejects.toThrow(
      'regular settings file'
    )
    await expect(readSettingsDocument('backend.json')).rejects.toThrow(
      'Choose a local settings file'
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
