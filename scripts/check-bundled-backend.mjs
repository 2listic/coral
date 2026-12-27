import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const { platform, arch } = process
const root = resolve(
  'out',
  `Coral-${platform}-${arch}`,
  platform === 'darwin' ? 'Coral.app/Contents/Resources' : 'resources',
  'node-backend'
)
const directory = mkdtempSync(join(tmpdir(), 'coral discovery '))
try {
  const reply = execFileSync(
    join(root, 'bin', platform === 'win32' ? 'node.exe' : 'node'),
    [join(root, 'src/main.mjs'), 'exchange'],
    {
      cwd: directory,
      env: {
        ...process.env,
        PATH: '',
        XDG_CONFIG_HOME: directory,
        XDG_STATE_HOME: directory,
      },
      input: JSON.stringify({ version: 1, operation: 'describe' }),
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    }
  )
  const { result, error } = JSON.parse(reply)
  assert.ifError(error)
  assert.equal(result.__backend.id, 'orchestrator')
} finally {
  rmSync(directory, { recursive: true, force: true })
}
