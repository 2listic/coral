import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { basename, delimiter, isAbsolute, resolve } from 'node:path'
import { DiagnosticError, fail } from './backend.ts'

export async function discoverExecutables(executable: string) {
  if (
    !isAbsolute(executable) &&
    (basename(executable) !== executable ||
      executable === '.' ||
      executable === '..')
  ) {
    fail(
      'invalid_executable',
      'Use a command name or an absolute executable path'
    )
  }
  const paths = isAbsolute(executable)
    ? [executable]
    : (process.env.PATH?.split(delimiter) ?? []).map((directory) =>
        resolve(directory, executable)
      )
  const candidates = await Promise.all(
    [...new Set(paths)].map(async (path) => {
      try {
        if (!(await stat(path)).isFile()) return
        await access(path, constants.X_OK)
        return path
      } catch {
        // PATH entries can be missing or inaccessible.
      }
    })
  )
  return candidates.filter((path) => path !== undefined)
}

export async function inspectExecutable(
  executable: string,
  helpFlag: '-h' | '--help'
) {
  const [path] = await discoverExecutables(executable)
  if (!path)
    fail('executable_not_found', `Cannot find an executable for ${executable}`)

  return new Promise<{
    path: string
    help_flag: string
    stdout: string
    stderr: string
    exit_code: number
  }>((done, reject) => {
    execFile(
      path,
      [helpFlag],
      {
        timeout: 5000,
        killSignal: 'SIGKILL',
        maxBuffer: 256 * 1024,
      },
      (error, stdout, stderr) => {
        // Some programs print usage to stderr and return a nonzero exit status.
        if (error && typeof error.code !== 'number') {
          reject(
            new DiagnosticError({
              code: 'executable_help_failed',
              message: `Could not read ${helpFlag} from ${path}: ${error.signal ?? error.code ?? error.message}`,
            })
          )
        } else {
          done({
            path,
            help_flag: helpFlag,
            stdout,
            stderr,
            exit_code: error && typeof error.code === 'number' ? error.code : 0,
          })
        }
      }
    )
  })
}
