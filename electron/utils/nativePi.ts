import { handleEditor } from './editorIpc.js'
import { app } from 'electron/main'
import type { BrowserWindow, IpcMainInvokeEvent } from 'electron'
import { accessSync, constants, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { delimiter, dirname, isAbsolute, join } from 'node:path'
import type { IPty } from 'node-pty'

const require = createRequire(import.meta.url)
const windows = process.platform === 'win32'
const channel = 'native-pi:'

function isFile(path: string) {
  try {
    accessSync(path, windows ? constants.F_OK : constants.X_OK)
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function piCommand(home: string) {
  const search = [
    ...(process.env.PATH ?? '').split(delimiter).filter(isAbsolute),
    join(home, '.local', 'bin'),
    join(home, '.bun', 'bin'),
    ...(!windows ? ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'] : []),
  ]
  const find = (name: string) =>
    search.map((directory) => join(directory, name)).find(isFile)
  const configured = process.env.CORAL_PI_EXECUTABLE
  const executable = configured || find(windows ? 'pi.exe' : 'pi')
  if (configured && (!isAbsolute(configured) || !isFile(configured)))
    throw new Error(
      'CORAL_PI_EXECUTABLE must point to the installed Pi launcher.'
    )
  if (executable && !(windows && executable.toLowerCase().endsWith('.cmd')))
    return {
      executable,
      args: [],
      path: [dirname(executable), ...search].join(delimiter),
    }

  if (windows) {
    const shim = executable ?? find('pi.cmd')
    if (shim) {
      const bin = dirname(shim)
      const node = isFile(join(bin, 'node.exe'))
        ? join(bin, 'node.exe')
        : find('node.exe')
      // The npm launcher is a batch file. Invoke its JS entry point with Node
      // so neither the path nor the arguments are interpreted by cmd.exe.
      for (const name of ['@earendil-works', '@mariozechner']) {
        const cli = join(
          bin,
          'node_modules',
          name,
          'pi-coding-agent',
          'dist',
          'bundle',
          'cli.js'
        )
        const legacy = join(
          bin,
          'node_modules',
          name,
          'pi-coding-agent',
          'dist',
          'cli.js'
        )
        const entry = [cli, legacy].find(isFile)
        if (node && entry)
          return {
            executable: node,
            args: [entry],
            path: [bin, ...search].join(delimiter),
          }
      }
    }
  }
  throw new Error(
    'Pi was not found. Install the Pi CLI on PATH or set CORAL_PI_EXECUTABLE to its absolute path.'
  )
}

function dimensions(value: unknown) {
  const { cols, rows } = (value ?? {}) as { cols?: unknown; rows?: unknown }
  if (
    typeof cols !== 'number' ||
    !Number.isInteger(cols) ||
    cols < 2 ||
    cols > 1000 ||
    typeof rows !== 'number' ||
    !Number.isInteger(rows) ||
    rows < 2 ||
    rows > 1000
  )
    throw new Error('Invalid terminal size.')
  return { cols, rows }
}

/** Bridges keyboard input and screen output for the Pi process owned by the editor. */
export function registerNativePi(
  window: () => BrowserWindow | null,
  profileOverride: () => string | undefined
) {
  let active: { terminal: IPty; stop: () => void } | undefined

  function handle(
    action: string,
    callback: (event: IpcMainInvokeEvent, input: unknown) => unknown
  ) {
    handleEditor(channel + action, (event, input) => {
      if (
        event.sender !== window()?.webContents ||
        event.senderFrame !== event.sender.mainFrame
      )
        throw new Error('Pi is available in the main editor.')
      return callback(event, input)
    })
  }

  handle('start', ({ sender }, input) => {
    if (active) throw new Error('A Pi terminal is already running.')
    const size = dimensions(input)
    const directory = (input as { directory?: unknown }).directory
    const home = app.getPath('home')
    let cwd = home
    if (directory !== undefined) {
      if (
        typeof directory !== 'string' ||
        !isAbsolute(directory) ||
        !statSync(directory, { throwIfNoEntry: false })?.isDirectory()
      )
        throw new Error('The active workflow directory is unavailable.')
      cwd = directory
    }
    const command = piCommand(home)
    const profile = profileOverride()
    const { spawn } = require('node-pty') as typeof import('node-pty')
    const terminal = spawn(command.executable, command.args, {
      ...size,
      cwd,
      name: 'xterm-256color',
      env: {
        ...process.env,
        PATH: command.path,
        TERM: 'xterm-256color',
        TERM_PROGRAM: 'Coral',
        COLORTERM: 'truecolor',
        ...(profile && { PI_CODING_AGENT_DIR: profile }),
      },
    })
    const data = terminal.onData((text) => {
      if (!sender.isDestroyed())
        sender.send(channel + 'event', { kind: 'data', text })
    })
    const exited = terminal.onExit(({ exitCode }) => {
      cleanup()
      if (!sender.isDestroyed())
        sender.send(channel + 'event', { kind: 'exit', code: exitCode })
    })
    function cleanup() {
      if (active?.terminal === terminal) active = undefined
      sender.removeListener('destroyed', stop)
      sender.removeListener('did-start-loading', stop)
      data.dispose()
      exited.dispose()
    }
    function stop() {
      cleanup()
      terminal.kill()
    }
    active = { terminal, stop }
    sender.once('destroyed', stop)
    sender.once('did-start-loading', stop)
    return { cwd }
  })

  handle('input', (_event, text) => {
    if (typeof text !== 'string') throw new Error('Invalid terminal input.')
    active?.terminal.write(text)
  })
  handle('resize', (_event, input) => {
    const { cols, rows } = dimensions(input)
    active?.terminal.resize(cols, rows)
  })
  handle('stop', () => active?.stop())
  app.once('before-quit', () => active?.stop())
}
