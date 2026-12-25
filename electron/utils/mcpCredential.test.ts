import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { desktopMcpCredential } from './mcpCredential.js'

function profile() {
  const directory = mkdtempSync(join(tmpdir(), 'coral-token-'))
  onTestFinished(() => rmSync(directory, { recursive: true, force: true }))
  return { directory, file: join(directory, 'mcp-token') }
}

it('reuses a private token and leaves invalid credentials untouched', () => {
  const { directory, file } = profile()
  const token = desktopMcpCredential(directory)
  expect(token).toMatch(/^[a-f0-9]{64}$/)
  expect(desktopMcpCredential(directory)).toBe(token)
  writeFileSync(file, 'invalid')
  expect(() => desktopMcpCredential(directory)).toThrow('Invalid')
  expect(readFileSync(file, 'utf8')).toBe('invalid')
})

it.skipIf(process.platform === 'win32')(
  'refuses shared tokens and symbolic links',
  () => {
    const { directory, file } = profile()
    desktopMcpCredential(directory)
    chmodSync(file, 0o644)
    expect(() => desktopMcpCredential(directory)).toThrow('private')
    chmodSync(file, 0o600)
    const other = profile()
    symlinkSync(file, other.file)
    expect(() => desktopMcpCredential(other.directory)).toThrow()
  }
)
