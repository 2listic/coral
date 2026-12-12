import { ipcMain } from 'electron/main'
import type { BrowserWindow } from 'electron/main'
import { randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, isAbsolute, join } from 'node:path'
import Ajv2020 from 'ajv/dist/2020.js'

const operations = new Set([
  'describe',
  'validate',
  'submit',
  'status',
  'logs',
  'outputs',
  'read_parameters',
  'cancel',
  'pause',
  'resume',
  'replay',
])
const limit = 32 * 1024 * 1024

export function serveWorkflowDesktop(
  path: string,
  appPath: string,
  window: () => BrowserWindow | null
) {
  const parent = lstatSync(dirname(path))
  if (
    !isAbsolute(path) ||
    !parent.isDirectory() ||
    (parent.mode & 0o077) !== 0 ||
    parent.uid !== process.getuid?.()
  ) {
    throw new Error(
      'The workflow session socket needs an absolute path in a private directory owned by this user'
    )
  }
  const ajv = new Ajv2020({ strictTypes: false, ownProperties: true })
  const directory = join(appPath, 'schemas')
  for (const name of readdirSync(directory).filter((name) =>
    name.endsWith('.schema.json')
  ))
    ajv.addSchema(JSON.parse(readFileSync(join(directory, name), 'utf8')))
  const workflow = ajv.compile({
    $ref: 'https://github.com/2listic/dealiiX-platform/schemas/workflow-v1.schema.json',
  })

  const pending = new Map<
    string,
    {
      sender: number
      finish: (reply: unknown) => void
    }
  >()
  const channel = 'workflow:desktop-session'
  ipcMain.on(channel + ':reply', (event, id: string, reply: unknown) => {
    const call = pending.get(id)
    if (call?.sender === event.sender.id) call.finish(reply)
  })

  const server = createServer((socket) => {
    let buffers: Buffer[] = []
    let size = 0
    socket.on('error', () => socket.destroy())
    socket.setTimeout(63_000, () => socket.destroy())
    function send(reply: unknown) {
      socket.end(JSON.stringify(reply) + '\n')
    }
    function error(code: string, message: string) {
      send({ error: { code, message } })
    }
    socket.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) return socket.destroy()
      buffers.push(chunk)
      if (!chunk.includes(10)) return
      socket.removeAllListeners('data')
      let command
      try {
        command = JSON.parse(Buffer.concat(buffers).toString('utf8'))
      } catch {
        return error(
          'invalid_request',
          'Expected a JSON desktop session request'
        )
      }
      buffers = []
      const valid =
        command?.action === 'snapshot' ||
        (command?.action === 'apply' &&
          typeof command.revision === 'string' &&
          workflow(command.document)) ||
        (command?.action === 'exchange' &&
          operations.has(command.request?.operation))
      if (!valid)
        return error('invalid_request', 'Unsupported desktop session request')
      const target = window()?.webContents
      if (!target || target.isDestroyed() || target.isLoadingMainFrame())
        return error(
          'desktop_unavailable',
          'The editor is still loading or was closed'
        )
      const id = randomUUID()
      pending.set(id, {
        sender: target.id,
        finish(reply) {
          pending.delete(id)
          send(reply)
        },
      })
      socket.once('close', () => pending.delete(id))
      target.send(channel, id, command)
    })
  })
  server.on('error', (error) =>
    console.error('Cannot open workflow MCP session:', error.message)
  )
  server.listen(path)
  return server
}
