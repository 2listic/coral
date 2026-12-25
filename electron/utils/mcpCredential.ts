import { randomBytes } from 'node:crypto'
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

/** Recheck existing credentials each time the desktop listener starts. */
export function desktopMcpCredential(directory: string) {
  const file = join(directory, 'mcp-token')
  try {
    writeFileSync(file, randomBytes(32).toString('hex') + '\n', {
      mode: 0o600,
      flag: 'wx',
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
  const windows = process.platform === 'win32'
  if (windows && lstatSync(file).isSymbolicLink())
    throw new Error('The desktop MCP credential must be a regular file')
  const fd = openSync(
    file,
    windows
      ? constants.O_RDONLY
      : constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
  )
  try {
    const stat = fstatSync(fd)
    if (!stat.isFile() || stat.size > 66)
      throw new Error('Invalid desktop MCP credential file')
    if (
      !windows &&
      (stat.uid !== process.getuid?.() || (stat.mode & 0o077) !== 0)
    )
      throw new Error(
        'The desktop mcp-token must be private to your account. Replace the exposed token and reconnect your clients.'
      )
    const token = readFileSync(fd, 'utf8').trim()
    if (!/^[a-f0-9]{64}$/.test(token))
      throw new Error('Invalid desktop MCP credential file')
    return token
  } finally {
    closeSync(fd)
  }
}
